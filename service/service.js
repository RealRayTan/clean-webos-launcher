'use strict';
var fs = require('fs');
var Service = require('webos-service');
if (process.argv.indexOf('--disable-timeouts') < 0) process.argv.push('--disable-timeouts');
var service = new Service('com.gathin.tvhome.service');
var APP = 'com.gathin.tvhome';
var LOG = '/tmp/lg-c5-home.log';
var disabled = '/var/lib/lg-c5-home/disabled';
var lastLaunch = 0;
var keyDown = { native: 0, evdev: 0 }, lastNative = 0, backDown = 0, backTimer = 0;
var inputFiles = [];
function target() { return APP; }

function handleHome(code, value, source) {
  if (code !== 773 && code !== 102) return;
  log('home event ' + source + ' code=' + code + ' value=' + value);
  var slot = source === 'native' ? 'native' : 'evdev';
  if (slot === 'native') lastNative = Date.now();
  else if (keyDown.native || Date.now() - lastNative < 10000) return;
  if (keyDown[slot] && Date.now() - keyDown[slot] > 6000) keyDown[slot] = 0;
  if (value === 1 && !keyDown[slot]) keyDown[slot] = Date.now();
  if (value === 0 && keyDown[slot]) {
    var duration = Date.now() - keyDown[slot];
    keyDown[slot] = 0;
    if (duration < 650) {
      setTimeout(function () {
        if (slot === 'evdev' && (keyDown.native || Date.now() - lastNative < 10000)) return;
        launch('home-tap-' + source);
      }, source === 'native' ? 0 : 40);
    } else if (source === 'native') {
      if (returnOrigin) returnOrigin.cancel();
      service.call('luna://com.webos.applicationManager/launch', { id: 'com.webos.app.home' }, function (result) {
        log('home-hold native: ' + JSON.stringify(result && result.payload));
      });
    } else {
      log('home-hold: leave native Home');
    }
  }
}

function handleBack(value) {
  if (value === 1 && !backDown) {
    backDown = Date.now();
    clearTimeout(backTimer);
    backTimer = setTimeout(function () {
      if (!backDown || Date.now() - backDown < 650) return;
      backDown = 0;
      service.call('luna://com.webos.applicationManager/getForegroundAppInfo', {}, function (response) {
        var payload = response && response.payload;
        if (!enabled()) return;
        var id = payload && payload.returnValue === true ? payload.appId : '';
        if (id === target()) return;
        log('back-hold escape: ' + (id || 'empty'));
        launch('back-hold');
      });
    }, 650);
  } else if (value === 0 && backDown) {
    clearTimeout(backTimer);
    backTimer = 0;
    backDown = 0;
  }
}

function handleKey(code, value, source) {
  if (ramManager && ramManager.recordInput) ramManager.recordInput();
  if (code === 158) { handleBack(value); return; }
  handleHome(code, value, source);
}

var logQueue = [], logFlushing = false, logBytes = 0, LOG_MAX_BYTES = 256 * 1024;
function flushLogs() {
  if (logFlushing || !logQueue.length) return;
  var chunk = logQueue.join('');
  logQueue.length = 0;
  logFlushing = true;
  var finish = function () {
    logFlushing = false;
    if (logQueue.length) flushLogs();
  };
  if (logBytes + chunk.length > LOG_MAX_BYTES && typeof fs.writeFile === 'function') {
    logBytes = chunk.length;
    fs.writeFile(LOG, chunk, finish);
  } else {
    logBytes += chunk.length;
    fs.appendFile(LOG, chunk, finish);
  }
}
function log(message) {
  var line = new Date().toISOString() + ' ' + message + '\n';
  if (typeof fs.appendFile !== 'function') {
    try { fs.appendFileSync(LOG, line); } catch (error) {}
    return;
  }
  logQueue.push(line);
  if (logQueue.length > 200) logQueue.shift();
  flushLogs();
}
function enabled() { return !fs.existsSync(disabled); }

function launch(reason, done) {
  if (resumeStatus && typeof resumeStatus.setDesktop === 'function') {
    if (reason.indexOf('home-tap') === 0 || reason.indexOf('back-') === 0 || reason === 'requested') {
      resumeStatus.setDesktop();
    }
  }
  if (!enabled() || (reason !== 'return-from-app' && Date.now() - lastLaunch < 800)) { if (done) done(false); return; }
  lastLaunch = Date.now();
  var finished = false;
  var timeout = setTimeout(function () { if (!finished) { finished = true; log(reason + ': timeout'); if (done) done(false); } }, 4000);
  service.call('luna://com.webos.applicationManager/launch', { id: target() }, function (response) {
    if (finished) return;
    finished = true; clearTimeout(timeout);
    var result = response && response.payload;
    log(reason + ': ' + JSON.stringify(result));
    if (done) done(!!result && result.returnValue === true);
  });
}

var vpnManager = null;
try { vpnManager = require('./vpn-manager').createManager({ log: log }); } catch (error) { log('vpn-manager unavailable: ' + error.message); }

service.register('status', function (message) {
  message.respond({
    returnValue: true,
    pid: process.pid,
    root: process.getuid() === 0,
    enabled: enabled(),
    mode: 'helper-home',
    target: target(),
    inputDevices: inputFiles.length,
    startupMode: 'remember-desktop-or-input',
    resume: resumeStatus(),
    returnOrigin: returnOrigin.status(),
    vpn: vpnManager ? vpnManager.status() : null
  });
});
service.register('open', function (message) { launch('requested'); message.respond({ returnValue: true }); });
service.register('closeApp', function (message) {
  var allowed = ['com.webos.app.screensaver', 'com.gathin.tvhome', 'com.webos.app.home'];
  if (message.sender && allowed.indexOf(message.sender) < 0) return message.respond({ returnValue: false, errorText: 'Caller not allowed' });
  var id = message.payload && message.payload.id;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(id)) return message.respond({ returnValue: false, errorText: 'Invalid app id' });
  service.call('luna://com.webos.applicationManager/closeByAppId', { id: id }, function (response) {
    var payload = response && response.payload;
    if (payload && payload.returnValue) return message.respond({ returnValue: true, response: payload });
    service.call('luna://com.webos.applicationManager/close', { id: id }, function (resp2) {
      var p2 = resp2 && resp2.payload;
      message.respond({ returnValue: !!(p2 && p2.returnValue), response: p2 });
    });
  });
});

require('./app-catalog').register(service, vpnManager);
if (vpnManager) vpnManager.register(service);
require('./app-state').register(service);
try { require('./public-content').register(service); } catch (error) { log('content unavailable: ' + error.message); }

// Read events without grabbing them: Back escape and evdev fallback when native hook is absent.
// In native mode, lginputhook intercepts HOME (773) in lginput2 and forwards via socket.
function supportsKeyEvents(name) {
  if (typeof fs.readFileSync !== 'function') return true;
  try {
    var caps = fs.readFileSync('/sys/class/input/' + name + '/device/capabilities/ev', 'utf8').trim();
    if (!caps) return true;
    var parts = caps.split(/\s+/);
    var low = parseInt(parts[parts.length - 1], 16);
    if (isNaN(low)) return true;
    return (low & 2) !== 0; // EV_KEY bit (1 << 1)
  } catch (error) {
    return true;
  }
}

function readInputs() {
  fs.readdirSync('/dev/input').filter(function (name) { return /^event\d+$/.test(name) && supportsKeyEvents(name); }).forEach(function (name) {
    try { inputFiles.push({ name: name, fd: fs.openSync('/dev/input/' + name, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK) }); }
    catch (error) { log('skip ' + name + ': ' + error.code); }
  });
  var eventSize = process.arch === 'arm64' || process.arch === 'x64' ? 24 : 16;
  var typeOffset = eventSize - 8;
  var buffer = Buffer.alloc(eventSize * 64);
  setInterval(function () {
    for (var d = 0; d < inputFiles.length; d++) {
      var device = inputFiles[d];
      var length;
      try { length = fs.readSync(device.fd, buffer, 0, buffer.length, null); }
      catch (error) { continue; }
      for (var offset = 0; offset + eventSize <= length; offset += eventSize) {
        if (buffer.readUInt16LE(offset + typeOffset) !== 1) continue;
        var code = buffer.readUInt16LE(offset + typeOffset + 2);
        var value = buffer.readInt32LE(offset + typeOffset + 4);
        handleKey(code, value, device.name);
      }
    }
  }, 50);
}

log('start pid=' + process.pid + ' root=' + (process.getuid() === 0) + ' mode=helper-home');
readInputs();
try { require('./native-home').start(handleHome, log); } catch (error) { log('native fallback: ' + error.message); }

var resumeStatus = require('./resume-state').start(service, fs, launch, log, enabled, function () {
  if (vpnManager) vpnManager.onWake();
});

var returnOrigin = require('./return-origin').start(service, launch, enabled, function () { return resumeStatus().phase === 'active'; }, log);

var ramManager;
try { ramManager = require('./ram-manager').start(service, log, null); } catch (error) { log('ram-manager unavailable: ' + error.message); }

if (vpnManager) {
  try { vpnManager.start(); } catch (error) { log('vpn-manager start failed: ' + error.message); }
  function handleSignal(sig) {
    log('signal ' + sig + ': shutting down vpn');
    try { vpnManager.shutdown(); } catch (e) {}
    process.exit(0);
  }
  process.on('SIGTERM', function () { handleSignal('SIGTERM'); });
  process.on('SIGINT', function () { handleSignal('SIGINT'); });
}
