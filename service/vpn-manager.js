'use strict';
var fs = require('fs');
var path = require('path');
var http = require('http');
var dns = require('dns');
var child_process = require('child_process');

var DEFAULT_BIN = '/media/developer/tvhome-vpn/bin/mihomo';
var DEFAULT_CACHE_DIR = '/media/developer/tvhome-vpn/cache';
var DEFAULT_STATE_DIR = '/var/lib/lg-c5-home/vpn';
var DEFAULT_RUN_DIR = '/tmp/tv-vpn';
var DEFAULT_RESOLV_LINK = '/etc/resolv.conf';
var DEFAULT_RESOLV_FALLBACK = '/var/lib/misc/resolv.conf';
var DEFAULT_TUN_DEV = 'tvvpn0';
var DEFAULT_TUN_CIDR = '198.18.0.1/30';
var DEFAULT_TUN_DNS = '198.18.0.2';
var DEFAULT_TUN_MTU = 1280;
var DEFAULT_GROUP = 'TV-PROXY';
var DEFAULT_SOCKS_PORT = 10801;
var DNS_BYPASS_IPS = ['223.5.5.5', '119.29.29.29'];
var LAN_BYPASS_CIDRS = [
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '169.254.0.0/16',
  '224.0.0.0/4'
];
var SPLIT_ROUTES = ['0.0.0.0/1', '128.0.0.0/1'];
var RESOLV_MARKER = '# tvhome-vpn';
var RESOLV_CONTENT = RESOLV_MARKER + '\nnameserver ' + DEFAULT_TUN_DNS + '\noptions timeout:2 attempts:2\n';
var ALLOWED_CALLERS = ['com.gathin.tvhome', 'com.webos.app.home'];
var DELAY_TEST_URL = 'https://www.youtube.com/generate_204';
var LOG_MAX_BYTES = 128 * 1024;

function isIpv4(value) {
  if (typeof value !== 'string') return false;
  var parts = value.trim().split('.');
  if (parts.length !== 4) return false;
  for (var i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(parts[i])) return false;
    var n = parseInt(parts[i], 10);
    if (n < 0 || n > 255) return false;
  }
  return true;
}

function parseDefaultRoute(output, ignoredDevs) {
  var ignore = ignoredDevs || ['tvvpn0', 'als0', 'alx0', 'tun0', 'mihomo0'];
  var lines = String(output || '').split('\n');
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.indexOf('default') !== 0) continue;
    var devMatch = /\bdev\s+(\S+)/.exec(line);
    var gwMatch = /\bvia\s+(\S+)/.exec(line);
    if (!devMatch) continue;
    var dev = devMatch[1];
    if (ignore.indexOf(dev) >= 0) continue;
    return { device: dev, gateway: gwMatch ? gwMatch[1] : '' };
  }
  return null;
}

function stripYamlValue(raw) {
  var s = String(raw || '').trim();
  if (!s) return '';
  if ((s[0] === '"' && s[s.length - 1] === '"') || (s[0] === "'" && s[s.length - 1] === "'")) {
    return s.slice(1, -1).trim();
  }
  var hash = s.indexOf(' #');
  if (hash >= 0) s = s.slice(0, hash).trim();
  return s;
}

function extractProxyServers(yamlText) {
  var lines = String(yamlText || '').split(/\r?\n/);
  var inProxies = false;
  var seen = Object.create(null);
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (/^\S/.test(line) && !/^\s*#/.test(line)) {
      inProxies = /^proxies\s*:/.test(line);
      continue;
    }
    if (!inProxies) continue;
    var m = /^\s+(?:-\s+)?server\s*:\s*(.+)$/.exec(line);
    if (!m) continue;
    var host = stripYamlValue(m[1]);
    if (host && !seen[host]) {
      seen[host] = true;
      out.push(host);
    }
  }
  return out;
}

function extractSocksPort(yamlText) {
  var m = /^socks-port\s*:\s*(\d+)/m.exec(String(yamlText || ''));
  if (!m) return DEFAULT_SOCKS_PORT;
  var port = parseInt(m[1], 10);
  return port > 0 && port <= 65535 ? port : DEFAULT_SOCKS_PORT;
}

function extractTunMtu(yamlText) {
  var lines = String(yamlText || '').split(/\r?\n/);
  var inTun = false;
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (/^\S/.test(line) && !/^\s*#/.test(line)) {
      inTun = /^tun\s*:/.test(line);
      continue;
    }
    if (!inTun) continue;
    var m = /^\s+mtu\s*:\s*(\d+)/.exec(line);
    if (m) {
      var val = parseInt(m[1], 10);
      if (val >= 1280 && val <= 1500) return val;
    }
  }
  return DEFAULT_TUN_MTU;
}

function prepareRuntimeConfig(yamlText, opts) {
  opts = opts || {};
  var device = opts.device || 'wlan0';
  var ctrlSock = opts.ctrlSock || (DEFAULT_RUN_DIR + '/ctrl.sock');
  var tunDev = opts.tunDev || DEFAULT_TUN_DEV;
  var text = String(yamlText || '');
  if (/^interface-name\s*:/m.test(text)) {
    text = text.replace(/^interface-name\s*:.*$/m, 'interface-name: ' + device);
  } else {
    text = 'interface-name: ' + device + '\n' + text;
  }
  if (/^external-controller-unix\s*:/m.test(text)) {
    text = text.replace(/^external-controller-unix\s*:.*$/m, 'external-controller-unix: ' + ctrlSock);
  } else {
    text = 'external-controller-unix: ' + ctrlSock + '\n' + text;
  }
  var lines = text.split(/\r?\n/);
  var inTun = false;
  var replacedDev = false;
  for (var i = 0; i < lines.length; i++) {
    if (/^\S/.test(lines[i]) && !/^\s*#/.test(lines[i])) {
      inTun = /^tun\s*:/.test(lines[i]);
      continue;
    }
    if (inTun && /^\s+device\s*:/.test(lines[i])) {
      lines[i] = lines[i].replace(/^(\s+device\s*:).*$/, '$1 ' + tunDev);
      replacedDev = true;
    }
  }
  if (!replacedDev) return text;
  return lines.join('\n');
}

function createManager(options) {
  options = options || {};
  var fsMod = options.fs || fs;
  var cpMod = options.child_process || child_process;
  var httpMod = options.http || http;
  var log = typeof options.log === 'function' ? options.log : function () {};

  var binPath = options.binPath || DEFAULT_BIN;
  var cacheDir = options.cacheDir || DEFAULT_CACHE_DIR;
  var stateDir = options.stateDir || DEFAULT_STATE_DIR;
  var runDir = options.runDir || DEFAULT_RUN_DIR;
  var launcherPath = options.launcherPath || path.join(__dirname, 'vpn-launch.py');
  var ipBin = options.ipBin || '/usr/sbin/ip';
  var pythonBin = options.pythonBin || '/usr/bin/python3';
  var resolvLink = options.resolvLink || DEFAULT_RESOLV_LINK;
  var resolvFallback = options.resolvFallback || DEFAULT_RESOLV_FALLBACK;
  var tunDev = options.tunDev || DEFAULT_TUN_DEV;
  var tunCidr = options.tunCidr || DEFAULT_TUN_CIDR;
  var groupName = options.groupName || DEFAULT_GROUP;

  var configPath = path.join(stateDir, 'config.yaml');
  var settingsPath = path.join(stateDir, 'settings.json');
  var routeStatePath = path.join(stateDir, 'route-state.json');
  var runtimeConfigPath = path.join(runDir, 'runtime.yaml');
  var ctrlSock = path.join(runDir, 'ctrl.sock');
  var logPath = path.join(runDir, 'mihomo.log');

  var state = 'idle'; // idle | connecting | connected | disconnecting
  var child = null;
  var childPid = 0;
  var connectedAt = 0;
  var activeNode = '';
  var availableNodes = [];
  var activeSocksPort = DEFAULT_SOCKS_PORT;
  var lastError = '';
  var desiredConnected = false;
  var resolvWatcher = null;
  var resolvDebounce = null;
  var bootRetryTimer = null;
  var pendingOp = null;
  var shuttingDown = false;
  var settings = { autostart: false, selectedNode: '' };

  function ensureDir(dir, mode) {
    try { fsMod.mkdirSync(dir, { recursive: true, mode: mode || 0o700 }); } catch (e) {}
  }

  function writeJsonAtomic(filePath, obj) {
    ensureDir(path.dirname(filePath), 0o700);
    var tmp = filePath + '.tmp';
    fsMod.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
    fsMod.renameSync(tmp, filePath);
  }

  function readJsonQuiet(filePath, fallback) {
    try { return JSON.parse(fsMod.readFileSync(filePath, 'utf8')); } catch (e) { return fallback; }
  }

  function loadSettings() {
    var data = readJsonQuiet(settingsPath, null);
    if (data && typeof data === 'object') {
      settings.autostart = data.autostart === true;
      settings.selectedNode = typeof data.selectedNode === 'string' ? data.selectedNode : '';
    }
    return settings;
  }

  function saveSettings() {
    try { writeJsonAtomic(settingsPath, settings); }
    catch (e) { log('vpn: save settings failed: ' + e.message); }
  }

  function isInstalled() {
    try {
      return fsMod.existsSync(binPath) && fsMod.existsSync(configPath);
    } catch (e) {
      return false;
    }
  }

  function isBinaryPresent() {
    try { return fsMod.existsSync(binPath); } catch (e) { return false; }
  }

  function runIp(args) {
    var res = cpMod.spawnSync(ipBin, args, {
      encoding: 'utf8',
      timeout: 5000,
      env: { PATH: '/usr/sbin:/usr/bin:/sbin:/bin' }
    });
    return {
      code: typeof res.status === 'number' ? res.status : -1,
      stdout: String(res.stdout || ''),
      stderr: String(res.stderr || '')
    };
  }

  function getPhysicalRoute() {
    var res = runIp(['route', 'show', 'default']);
    if (res.code !== 0) return null;
    return parseDefaultRoute(res.stdout, [tunDev, 'als0', 'alx0', 'tun0', 'mihomo0']);
  }

  function resolveResolvTarget() {
    try { return fsMod.realpathSync(resolvLink); }
    catch (e) { return resolvFallback; }
  }

  function readRssMb(pid) {
    if (!pid) return 0;
    try {
      var text = fsMod.readFileSync('/proc/' + pid + '/status', 'utf8');
      var m = /^VmRSS:\s+(\d+)\s+kB/m.exec(text);
      if (!m) return 0;
      return Math.round((parseInt(m[1], 10) / 1024) * 10) / 10;
    } catch (e) {
      return 0;
    }
  }

  function pidAlive(pid) {
    if (!pid) return false;
    try { process.kill(pid, 0); return true; } catch (e) { return false; }
  }

  function resolveHostViaDirectDns(host, callback) {
    if (isIpv4(host)) return callback(null, [host]);
    if (typeof options.resolveHost === 'function') {
      return options.resolveHost(host, callback);
    }
    var finished = false;
    var timer = setTimeout(function () {
      if (!finished) { finished = true; callback(new Error('DNS resolve timeout: ' + host), []); }
    }, 3500);
    try {
      var resolver = new dns.Resolver();
      resolver.setServers(DNS_BYPASS_IPS);
      resolver.resolve4(host, function (err, addresses) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (err || !Array.isArray(addresses) || !addresses.length) return callback(err || new Error('No A record'), []);
        callback(null, addresses.filter(isIpv4));
      });
    } catch (err) {
      if (!finished) { finished = true; clearTimeout(timer); callback(err, []); }
    }
  }

  function resolveAllServers(servers, callback) {
    var ips = [];
    var seen = Object.create(null);
    function add(ip) {
      if (isIpv4(ip) && !seen[ip]) { seen[ip] = true; ips.push(ip); }
    }
    for (var d = 0; d < DNS_BYPASS_IPS.length; d++) add(DNS_BYPASS_IPS[d]);
    if (!servers.length) return callback(ips);
    var pending = servers.length;
    servers.forEach(function (host) {
      resolveHostViaDirectDns(host, function (err, list) {
        if (!err && Array.isArray(list)) list.forEach(add);
        else log('vpn: resolve proxy host skipped (' + host + '): ' + (err ? err.message : 'empty'));
        pending--;
        if (pending === 0) callback(ips);
      });
    });
  }

  function requestController(method, apiPath, bodyObj, timeoutMs, callback) {
    var doneCalled = false;
    function done(err, statusCode, data) {
      if (doneCalled) return;
      doneCalled = true;
      callback(err, statusCode, data);
    }
    var payload = bodyObj !== undefined && bodyObj !== null ? JSON.stringify(bodyObj) : null;
    var headers = {};
    if (payload !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    var req;
    try {
      req = httpMod.request({
        socketPath: ctrlSock,
        path: apiPath,
        method: method,
        headers: headers
      }, function (res) {
        var chunks = '';
        res.setEncoding('utf8');
        res.on('data', function (chunk) { chunks += chunk; });
        res.on('end', function () {
          var parsed = null;
          if (chunks) {
            try { parsed = JSON.parse(chunks); } catch (e) { parsed = chunks; }
          }
          done(null, res.statusCode || 0, parsed);
        });
      });
    } catch (err) {
      return done(err, 0, null);
    }
    req.setTimeout(timeoutMs || 3500, function () {
      req.destroy(new Error('Controller timeout'));
    });
    req.on('error', function (err) { done(err, 0, null); });
    if (payload !== null) req.write(payload);
    req.end();
  }

  function stopResolvWatcher() {
    if (resolvDebounce) { clearTimeout(resolvDebounce); resolvDebounce = null; }
    if (resolvWatcher) {
      try { resolvWatcher.close(); } catch (e) {}
      resolvWatcher = null;
    }
  }

  function startResolvWatcher(targetPath) {
    stopResolvWatcher();
    var dir = path.dirname(targetPath);
    var base = path.basename(targetPath);
    try {
      resolvWatcher = fsMod.watch(dir, function (eventType, filename) {
        if (filename && String(filename) !== base) return;
        if (state !== 'connected') return;
        if (resolvDebounce) clearTimeout(resolvDebounce);
        resolvDebounce = setTimeout(function () {
          resolvDebounce = null;
          if (state !== 'connected') return;
          reconcileResolv(targetPath);
        }, 250);
      });
      if (resolvWatcher && resolvWatcher.unref) resolvWatcher.unref();
    } catch (e) {
      log('vpn: resolv watcher unavailable: ' + e.message);
    }
  }

  function reconcileResolv(targetPath) {
    try {
      var current = fsMod.readFileSync(targetPath, 'utf8');
      if (current === RESOLV_CONTENT) return;
      // Preserve updated original from connman before re-applying our TUN DNS
      var rs = readJsonQuiet(routeStatePath, null);
      if (rs && current.indexOf(RESOLV_MARKER) < 0) {
        rs.resolvOriginal = current;
        writeJsonAtomic(routeStatePath, rs);
      }
      fsMod.writeFileSync(targetPath, RESOLV_CONTENT);
      log('vpn: re-applied resolv.conf after system change');
    } catch (e) {
      log('vpn: reconcile resolv failed: ' + e.message);
    }
  }

  function applyRoutes(routeState) {
    var gw = routeState.gateway;
    var dev = routeState.device;
    var bypassIps = routeState.bypassIps || [];
    for (var i = 0; i < bypassIps.length; i++) {
      var args = ['route', 'replace', bypassIps[i] + '/32'];
      if (gw) args.push('via', gw);
      args.push('dev', dev);
      var r1 = runIp(args);
      if (r1.code !== 0) throw new Error('Bypass route failed for ' + bypassIps[i] + ': ' + r1.stderr);
    }
    for (var j = 0; j < LAN_BYPASS_CIDRS.length; j++) {
      var cidr = LAN_BYPASS_CIDRS[j];
      var lArgs = ['route', 'replace', cidr];
      if (gw && cidr !== '169.254.0.0/16' && cidr !== '224.0.0.0/4') lArgs.push('via', gw);
      lArgs.push('dev', dev);
      var r2 = runIp(lArgs);
      if (r2.code !== 0) throw new Error('LAN route failed for ' + cidr + ': ' + r2.stderr);
    }
    for (var k = 0; k < SPLIT_ROUTES.length; k++) {
      var r3 = runIp(['route', 'replace', SPLIT_ROUTES[k], 'dev', tunDev]);
      if (r3.code !== 0) throw new Error('TUN split route failed: ' + r3.stderr);
    }
    runIp(['route', 'flush', 'cache']);
  }

  function rollbackRoutesAndDns(overrideState) {
    stopResolvWatcher();
    var rs = overrideState || readJsonQuiet(routeStatePath, null);
    if (rs && rs.resolvTarget && typeof rs.resolvOriginal === 'string') {
      try {
        var cur = fsMod.readFileSync(rs.resolvTarget, 'utf8');
        if (cur.indexOf(RESOLV_MARKER) === 0) {
          fsMod.writeFileSync(rs.resolvTarget, rs.resolvOriginal);
        }
      } catch (e) {}
    } else {
      // Defensive fallback if route-state is missing but resolv still carries our marker
      try {
        var t = resolveResolvTarget();
        var cur2 = fsMod.readFileSync(t, 'utf8');
        if (cur2.indexOf(RESOLV_MARKER) === 0) {
          fsMod.writeFileSync(t, '# Generated by Connection Manager\nnameserver ::1\nnameserver 127.0.0.1\n');
        }
      } catch (e) {}
    }
    for (var k = 0; k < SPLIT_ROUTES.length; k++) {
      runIp(['route', 'del', SPLIT_ROUTES[k], 'dev', tunDev]);
      runIp(['route', 'del', SPLIT_ROUTES[k]]);
    }
    if (rs) {
      var bypassIps = rs.bypassIps || [];
      for (var i = 0; i < bypassIps.length; i++) {
        runIp(['route', 'del', bypassIps[i] + '/32']);
      }
      var gw = rs.gateway;
      var dev = rs.device;
      for (var j = 0; j < LAN_BYPASS_CIDRS.length; j++) {
        var cidr = LAN_BYPASS_CIDRS[j];
        var dArgs = ['route', 'del', cidr];
        if (gw && cidr !== '169.254.0.0/16' && cidr !== '224.0.0.0/4') dArgs.push('via', gw);
        if (dev) dArgs.push('dev', dev);
        runIp(dArgs);
      }
    }
    runIp(['route', 'flush', 'cache']);
    try { fsMod.unlinkSync(routeStatePath); } catch (e) {}
  }

  function stopProcess(done) {
    var proc = child;
    var pid = childPid;
    child = null;
    childPid = 0;
    try { fsMod.unlinkSync(ctrlSock); } catch (e) {}
    try { fsMod.unlinkSync(runtimeConfigPath); } catch (e) {}
    if (!proc && !pid) return done();
    var finished = false;
    var killTimer = null;
    function finish() {
      if (finished) return;
      finished = true;
      if (killTimer) clearTimeout(killTimer);
      done();
    }
    if (proc && typeof proc.once === 'function') {
      proc.once('exit', finish);
    }
    try {
      if (proc) proc.kill('SIGTERM');
      else if (pid) process.kill(pid, 'SIGTERM');
    } catch (e) {
      return finish();
    }
    killTimer = setTimeout(function () {
      try {
        if (proc) proc.kill('SIGKILL');
        else if (pid) process.kill(pid, 'SIGKILL');
      } catch (e) {}
      finish();
    }, 1500);
    if (killTimer.unref) killTimer.unref();
  }

  function recoverStale() {
    var rs = readJsonQuiet(routeStatePath, null);
    var hasStale = !!rs;
    if (!hasStale) {
      try { hasStale = fsMod.existsSync('/sys/class/net/' + tunDev) || fsMod.existsSync(ctrlSock); } catch (e) {}
    }
    if (!hasStale) return false;
    log('vpn: recovering stale route/process state');
    if (rs && rs.pid && pidAlive(rs.pid)) {
      try { process.kill(rs.pid, 'SIGTERM'); } catch (e) {}
    }
    // Also check pkill for exact binary path if orphan exists
    try { cpMod.spawnSync('/usr/bin/pkill', ['-f', binPath], { timeout: 2000 }); } catch (e) {}
    rollbackRoutesAndDns(rs);
    try { fsMod.unlinkSync(ctrlSock); } catch (e) {}
    try { fsMod.unlinkSync(runtimeConfigPath); } catch (e) {}
    return true;
  }

  function capLogFile() {
    try {
      var st = fsMod.statSync(logPath);
      if (st.size > LOG_MAX_BYTES) fsMod.writeFileSync(logPath, '');
    } catch (e) {}
  }

  function waitForControllerReady(proc, deadlineMs, callback) {
    var start = Date.now();
    var exited = false;
    function onExit(code, signal) {
      exited = true;
      callback(new Error('mihomo exited early (code=' + code + ', signal=' + (signal || 'none') + ')'));
    }
    if (proc && typeof proc.once === 'function') proc.once('exit', onExit);

    function poll() {
      if (exited) return;
      if (Date.now() - start > deadlineMs) {
        if (proc && typeof proc.removeListener === 'function') proc.removeListener('exit', onExit);
        return callback(new Error('mihomo controller startup timeout'));
      }
      if (!fsMod.existsSync(ctrlSock)) {
        setTimeout(poll, 150);
        return;
      }
      requestController('GET', '/proxies/' + encodeURIComponent(groupName), null, 1500, function (err, statusCode, data) {
        if (exited) return;
        if (!err && statusCode === 200 && data && typeof data === 'object') {
          if (proc && typeof proc.removeListener === 'function') proc.removeListener('exit', onExit);
          return callback(null, data);
        }
        setTimeout(poll, 150);
      });
    }
    setTimeout(poll, 150);
  }

  function connect(callback) {
    callback = callback || function () {};
    if (state === 'connected') {
      return callback(null, buildStatus());
    }
    if (state === 'connecting' || state === 'disconnecting' || pendingOp) {
      return callback(new Error('VPN 正在切换状态，请稍候'));
    }
    if (!isBinaryPresent()) {
      lastError = '未部署 Mihomo 二进制';
      return callback(new Error(lastError));
    }
    if (!fsMod.existsSync(configPath)) {
      lastError = '未推送 TV 配置文件';
      return callback(new Error(lastError));
    }
    try {
      if (fsMod.existsSync('/sys/class/net/als0')) {
        lastError = '请先断开 Alcyone VPN';
        return callback(new Error(lastError));
      }
    } catch (e) {}

    var phys = getPhysicalRoute();
    if (!phys || !phys.device) {
      lastError = '未检测到可用物理网络';
      return callback(new Error(lastError));
    }

    var rawYaml;
    try { rawYaml = fsMod.readFileSync(configPath, 'utf8'); }
    catch (e) {
      lastError = '无法读取配置文件';
      return callback(new Error(lastError));
    }

    state = 'connecting';
    pendingOp = 'connect';
    desiredConnected = true;
    lastError = '';

    var servers = extractProxyServers(rawYaml);
    activeSocksPort = extractSocksPort(rawYaml);
    var mtu = extractTunMtu(rawYaml);
    var runtimeYaml = prepareRuntimeConfig(rawYaml, {
      device: phys.device,
      ctrlSock: ctrlSock,
      tunDev: tunDev
    });

    resolveAllServers(servers, function (bypassIps) {
      ensureDir(cacheDir, 0o700);
      ensureDir(stateDir, 0o700);
      ensureDir(runDir, 0o700);
      capLogFile();

      try {
        try { fsMod.unlinkSync(ctrlSock); } catch (e) {}
        fsMod.writeFileSync(runtimeConfigPath, runtimeYaml, { mode: 0o600 });
      } catch (e) {
        state = 'idle'; pendingOp = null; lastError = '写入运行配置失败';
        return callback(new Error(lastError));
      }

      var resolvTarget = resolveResolvTarget();
      var resolvOriginal = '';
      try {
        resolvOriginal = fsMod.readFileSync(resolvTarget, 'utf8');
        if (resolvOriginal.indexOf(RESOLV_MARKER) === 0) {
          resolvOriginal = '# Generated by Connection Manager\nnameserver ::1\nnameserver 127.0.0.1\n';
        }
      } catch (e) {
        resolvOriginal = '# Generated by Connection Manager\nnameserver ::1\nnameserver 127.0.0.1\n';
      }

      var logFd = 'ignore';
      try { logFd = fsMod.openSync(logPath, 'a', 0o600); } catch (e) { logFd = 'ignore'; }

      var proc;
      try {
        proc = cpMod.spawn(pythonBin, [
          launcherPath, binPath, cacheDir, runtimeConfigPath, tunDev, tunCidr, String(mtu)
        ], {
          stdio: ['ignore', logFd, logFd],
          env: {
            PATH: '/usr/sbin:/usr/bin:/sbin:/bin',
            GOMEMLIMIT: '28MiB',
            GOGC: '50'
          }
        });
      } catch (e) {
        if (typeof logFd === 'number') try { fsMod.closeSync(logFd); } catch (err) {}
        state = 'idle'; pendingOp = null; lastError = '启动核心失败: ' + e.message;
        return callback(new Error(lastError));
      }
      if (typeof logFd === 'number') try { fsMod.closeSync(logFd); } catch (err) {}

      child = proc;
      childPid = proc.pid || 0;

      var routeState = {
        pid: childPid,
        device: phys.device,
        gateway: phys.gateway,
        bypassIps: bypassIps,
        tunDev: tunDev,
        socksPort: activeSocksPort,
        resolvTarget: resolvTarget,
        resolvOriginal: resolvOriginal,
        startedAt: Date.now()
      };
      try { writeJsonAtomic(routeStatePath, routeState); } catch (e) {}

      function failConnect(err) {
        lastError = err && err.message ? err.message : '连接失败';
        log('vpn: connect failed: ' + lastError);
        rollbackRoutesAndDns(routeState);
        stopProcess(function () {
          state = 'idle';
          pendingOp = null;
          activeNode = '';
          connectedAt = 0;
          callback(new Error(lastError));
        });
      }

      waitForControllerReady(proc, 7000, function (err, groupData) {
        if (err) return failConnect(err);

        try {
          applyRoutes(routeState);
          fsMod.writeFileSync(resolvTarget, RESOLV_CONTENT);
        } catch (routeErr) {
          return failConnect(routeErr);
        }

        availableNodes = Array.isArray(groupData.all) ? groupData.all.slice() : [];
        activeNode = typeof groupData.now === 'string' ? groupData.now : (availableNodes[0] || '');
        state = 'connected';
        pendingOp = null;
        connectedAt = Date.now();
        lastError = '';
        startResolvWatcher(resolvTarget);

        // Watch unexpected exits after connected
        if (proc && typeof proc.once === 'function') {
          proc.once('exit', function (code, signal) {
            if (child !== proc) return;
            log('vpn: core exited unexpectedly code=' + code + ' signal=' + (signal || 'none'));
            child = null;
            childPid = 0;
            activeNode = '';
            connectedAt = 0;
            if (!shuttingDown && state === 'connected') {
              lastError = '核心进程异常退出';
              state = 'idle';
              rollbackRoutesAndDns();
            }
          });
        }

        // Restore previously chosen node if different and valid
        if (settings.selectedNode && settings.selectedNode !== activeNode && availableNodes.indexOf(settings.selectedNode) >= 0) {
          requestController('PUT', '/proxies/' + encodeURIComponent(groupName), { name: settings.selectedNode }, 2500, function (swErr, swCode) {
            if (!swErr && (swCode === 204 || swCode === 200)) activeNode = settings.selectedNode;
            log('vpn: connected node=' + activeNode + ' dev=' + phys.device + ' pid=' + childPid);
            callback(null, buildStatus());
          });
        } else {
          log('vpn: connected node=' + activeNode + ' dev=' + phys.device + ' pid=' + childPid);
          callback(null, buildStatus());
        }
      });
    });
  }

  function disconnect(callback) {
    callback = callback || function () {};
    desiredConnected = false;
    if (bootRetryTimer) { clearTimeout(bootRetryTimer); bootRetryTimer = null; }
    if (state === 'idle' && !child) {
      rollbackRoutesAndDns();
      return callback(null, buildStatus());
    }
    if (state === 'disconnecting') {
      return callback(new Error('正在断开 VPN'));
    }
    state = 'disconnecting';
    pendingOp = 'disconnect';
    rollbackRoutesAndDns();
    stopProcess(function () {
      state = 'idle';
      pendingOp = null;
      activeNode = '';
      connectedAt = 0;
      lastError = '';
      log('vpn: disconnected');
      callback(null, buildStatus());
    });
  }

  function switchNode(node, callback) {
    callback = callback || function () {};
    if (typeof node !== 'string' || !node.trim()) {
      return callback(new Error('节点名无效'));
    }
    var target = node.trim();
    if (state !== 'connected') {
      settings.selectedNode = target;
      saveSettings();
      return callback(null, buildStatus());
    }
    if (availableNodes.length && availableNodes.indexOf(target) < 0) {
      return callback(new Error('未知节点: ' + target));
    }
    requestController('PUT', '/proxies/' + encodeURIComponent(groupName), { name: target }, 3000, function (err, code) {
      if (err || (code !== 204 && code !== 200)) {
        return callback(new Error('切换节点失败'));
      }
      activeNode = target;
      settings.selectedNode = target;
      saveSettings();
      log('vpn: switched node -> ' + target);
      callback(null, buildStatus());
    });
  }

  function measureDelays(callback) {
    callback = callback || function () {};
    if (state !== 'connected') {
      return callback(new Error('请先连接 VPN 再测速'));
    }
    var targets = availableNodes.filter(function (n) { return n && n !== 'DIRECT' && n !== 'REJECT'; });
    if (!targets.length) return callback(null, {});
    var results = {};
    var remaining = targets.length;
    targets.forEach(function (name) {
      var q = '/proxies/' + encodeURIComponent(name) + '/delay?url=' + encodeURIComponent(DELAY_TEST_URL) + '&timeout=4000';
      requestController('GET', q, null, 5000, function (err, code, data) {
        results[name] = (!err && code === 200 && data && typeof data.delay === 'number') ? data.delay : null;
        remaining--;
        if (remaining === 0) callback(null, results);
      });
    });
  }

  function reload(callback) {
    callback = callback || function () {};
    if (!isInstalled()) return callback(new Error('未部署 Mihomo 或配置文件'));
    if (state !== 'connected') {
      return callback(null, { reloaded: false, state: state });
    }
    // Clean reconnect ensures any new proxy server IP gets its /32 bypass route atomically
    disconnect(function () {
      connect(function (err, status) {
        if (err) return callback(err);
        callback(null, { reloaded: true, status: status });
      });
    });
  }

  function setAutostart(enabled, callback) {
    callback = callback || function () {};
    settings.autostart = !!enabled;
    saveSettings();
    log('vpn: autostart=' + settings.autostart);
    callback(null, { returnValue: true, autostart: settings.autostart });
  }

  function buildStatus() {
    var installed = isInstalled();
    var connected = state === 'connected' && (!childPid || pidAlive(childPid));
    return {
      returnValue: true,
      provider: 'builtin',
      installed: installed,
      binaryPresent: isBinaryPresent(),
      connected: connected,
      state: state,
      autostart: settings.autostart === true,
      activeNode: connected ? activeNode : (settings.selectedNode || ''),
      nodes: availableNodes.slice(),
      socksPort: connected ? activeSocksPort : 0,
      rssMb: connected ? readRssMb(childPid) : 0,
      connectedAt: connected ? connectedAt : 0,
      lastError: lastError
    };
  }

  function onWake() {
    if (!isInstalled()) return;
    if (!desiredConnected && !settings.autostart) return;
    log('vpn: wake reconcile state=' + state);
    if (state === 'connected') {
      var phys = getPhysicalRoute();
      var rs = readJsonQuiet(routeStatePath, null);
      var alive = childPid && pidAlive(childPid);
      var tunUp = false;
      try { tunUp = fsMod.existsSync('/sys/class/net/' + tunDev); } catch (e) {}
      var netChanged = !phys || !rs || phys.device !== rs.device || phys.gateway !== rs.gateway;
      var routeCheck = runIp(['route', 'get', '9.9.9.9']);
      var routeOk = routeCheck.code === 0 && routeCheck.stdout.indexOf(tunDev) >= 0;
      if (alive && tunUp && !netChanged && routeOk) {
        reconcileResolv(rs.resolvTarget || resolveResolvTarget());
        return;
      }
      log('vpn: wake detected drift (alive=' + !!alive + ' tun=' + tunUp + ' netChanged=' + netChanged + ' routeOk=' + routeOk + '), reconnecting');
      disconnect(function () {
        scheduleConnectRetry(0);
      });
    } else if (state === 'idle') {
      scheduleConnectRetry(0);
    }
  }

  function scheduleConnectRetry(attempt) {
    if (shuttingDown || !isInstalled()) return;
    if (!settings.autostart && !desiredConnected) return;
    if (state !== 'idle') return;
    var phys = getPhysicalRoute();
    if (!phys || !phys.device) {
      if (attempt < 15) {
        bootRetryTimer = setTimeout(function () {
          bootRetryTimer = null;
          scheduleConnectRetry(attempt + 1);
        }, 2000);
        if (bootRetryTimer.unref) bootRetryTimer.unref();
      } else {
        log('vpn: autostart gave up waiting for physical network');
      }
      return;
    }
    connect(function (err) {
      if (err) log('vpn: autostart connect error: ' + err.message);
    });
  }

  function start() {
    loadSettings();
    recoverStale();
    if (isInstalled() && settings.autostart) {
      desiredConnected = true;
      scheduleConnectRetry(0);
    }
  }

  function shutdown() {
    shuttingDown = true;
    if (bootRetryTimer) { clearTimeout(bootRetryTimer); bootRetryTimer = null; }
    stopResolvWatcher();
    if (state === 'connected' || state === 'connecting') {
      rollbackRoutesAndDns();
      if (childPid) {
        try { process.kill(childPid, 'SIGTERM'); } catch (e) {}
      }
      child = null;
      childPid = 0;
      state = 'idle';
    }
  }

  function checkCaller(message) {
    if (!message || !message.sender) return true;
    return ALLOWED_CALLERS.indexOf(message.sender) >= 0;
  }

  function register(service) {
    service.register('vpnToggle', function (message) {
      if (!checkCaller(message)) return message.respond({ returnValue: false, errorText: 'Caller not allowed' });
      var enabled = !!(message.payload && message.payload.enabled);
      var fn = enabled ? connect : disconnect;
      fn(function (err, status) {
        if (err) return message.respond({ returnValue: false, errorText: err.message, status: buildStatus() });
        message.respond(status);
      });
    });

    service.register('vpnSwitchNode', function (message) {
      if (!checkCaller(message)) return message.respond({ returnValue: false, errorText: 'Caller not allowed' });
      var node = message.payload && message.payload.node;
      switchNode(node, function (err, status) {
        if (err) return message.respond({ returnValue: false, errorText: err.message });
        message.respond(status);
      });
    });

    service.register('vpnDelay', function (message) {
      if (!checkCaller(message)) return message.respond({ returnValue: false, errorText: 'Caller not allowed' });
      measureDelays(function (err, delays) {
        if (err) return message.respond({ returnValue: false, errorText: err.message });
        message.respond({ returnValue: true, delays: delays });
      });
    });

    service.register('vpnReload', function (message) {
      if (!checkCaller(message)) return message.respond({ returnValue: false, errorText: 'Caller not allowed' });
      reload(function (err, res) {
        if (err) return message.respond({ returnValue: false, errorText: err.message });
        message.respond({ returnValue: true, reloaded: res.reloaded, status: res.status || buildStatus() });
      });
    });
  }

  return {
    start: start,
    shutdown: shutdown,
    register: register,
    isInstalled: isInstalled,
    isBinaryPresent: isBinaryPresent,
    status: buildStatus,
    connect: connect,
    disconnect: disconnect,
    switchNode: switchNode,
    measureDelays: measureDelays,
    reload: reload,
    setAutostart: setAutostart,
    onWake: onWake,
    recoverStale: recoverStale
  };
}

module.exports = {
  createManager: createManager,
  isIpv4: isIpv4,
  parseDefaultRoute: parseDefaultRoute,
  extractProxyServers: extractProxyServers,
  extractSocksPort: extractSocksPort,
  extractTunMtu: extractTunMtu,
  prepareRuntimeConfig: prepareRuntimeConfig,
  RESOLV_MARKER: RESOLV_MARKER,
  RESOLV_CONTENT: RESOLV_CONTENT,
  DEFAULT_CTRL_SOCK: DEFAULT_RUN_DIR + '/ctrl.sock',
  DEFAULT_SOCKS_PORT: DEFAULT_SOCKS_PORT
};
