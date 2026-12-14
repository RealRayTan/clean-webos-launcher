'use strict';
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');

var ICON_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
var ICON_CACHE_MAX = 200;
var ICON_STAT_TTL_MS = 60000;
var iconCache = new Map();

function validIconType(file) {
  if (typeof file !== 'string' || !/^\/(usr\/palm|mnt|media\/(developer|cryptofs))\//.test(file)) return '';
  return ICON_TYPES[path.extname(file).toLowerCase()] || '';
}

function setIconCache(file, entry) {
  if (iconCache.has(file)) iconCache.delete(file);
  else if (iconCache.size >= ICON_CACHE_MAX) {
    var oldest = iconCache.keys().next().value;
    if (oldest !== undefined) iconCache.delete(oldest);
  }
  iconCache.set(file, entry);
}

function iconDataCachedSync(file, bypassStatTtl) {
  var type = validIconType(file);
  if (!type) return { hit: true, data: '', sig: '' };
  var now = Date.now();
  var cached = iconCache.get(file);
  if (!bypassStatTtl && cached && (now - cached.checkedAt) < ICON_STAT_TTL_MS) {
    return { hit: true, data: cached.data, sig: cached.sig };
  }
  var stat;
  try { stat = fs.statSync(file); } catch (error) { return { hit: true, data: '', sig: '' }; }
  if (stat.size > 512 * 1024) return { hit: true, data: '', sig: '' };
  var sig = file + ':' + stat.mtimeMs + ':' + stat.size;
  if (cached && cached.sig === sig) {
    cached.checkedAt = now;
    return { hit: true, data: cached.data, sig: sig };
  }
  return { hit: false, file: file, type: type, sig: sig };
}

function readIconSync(spec) {
  try {
    var data = 'data:' + spec.type + ';base64,' + fs.readFileSync(spec.file).toString('base64');
    setIconCache(spec.file, { sig: spec.sig, data: data, checkedAt: Date.now() });
    return { data: data, sig: spec.sig };
  } catch (error) {
    return { data: '', sig: '' };
  }
}

function readIconAsync(spec) {
  if (!fs.promises || typeof fs.promises.readFile !== 'function') {
    return Promise.resolve(readIconSync(spec));
  }
  return fs.promises.readFile(spec.file).then(function (buf) {
    var data = 'data:' + spec.type + ';base64,' + buf.toString('base64');
    setIconCache(spec.file, { sig: spec.sig, data: data, checkedAt: Date.now() });
    return { data: data, sig: spec.sig };
  }, function () {
    return { data: '', sig: '' };
  });
}

function computeCatalogHash(apps, sigs, vpnInstalled) {
  var hash = crypto.createHash('sha1');
  hash.update(vpnInstalled ? '1\n' : '0\n');
  for (var i = 0; i < apps.length; i++) {
    var a = apps[i];
    hash.update(a.id + '\0' + a.title + '\0' + a.iconColor + '\0' + (sigs[i] || '') + '\n');
  }
  return hash.digest('hex');
}

exports.register = function (service) {
  var vpnCache = { at: 0, payload: null };
  var vpnWaiters = null;
  var VPN_CACHE_TTL = 10000;

  service.register('vpnStatus', function (message) {
    if (['com.gathin.tvhome', 'com.webos.app.home'].indexOf(message.sender) < 0) {
      message.respond({ returnValue: false, errorText: 'Caller not allowed' });
      return;
    }
    var force = !!(message.payload && message.payload.force === true);
    if (!force && vpnCache.payload && Date.now() - vpnCache.at < VPN_CACHE_TTL) {
      message.respond(vpnCache.payload);
      return;
    }
    if (vpnWaiters) {
      vpnWaiters.push(message);
      return;
    }
    vpnWaiters = [message];
    require('child_process').execFile('/usr/bin/luna-send', [
      '-a', 'com.alcyone.vpn.singbox', '-n', '1', '-w', '3500',
      'luna://com.alcyone.vpn.singbox.service/getState', '{}'
    ], { timeout: 4500, maxBuffer: 65536 }, function (error, output) {
      var state;
      try { state = JSON.parse(output); } catch (invalid) {}
      var result;
      if (error || !state || !state.returnValue || !state.vpn) {
        result = { returnValue: false, errorText: 'VPN 状态暂不可用' };
      } else {
        result = { returnValue: true, connected: state.vpn.connected === true && state.vpn.state === 'connected' };
        vpnCache = { at: Date.now(), payload: result };
      }
      var waiters = vpnWaiters || [];
      vpnWaiters = null;
      for (var i = 0; i < waiters.length; i++) waiters[i].respond(result);
    });
  });

  service.register('listApps', function (message) {
    var finished = false;
    var ifNoneMatch = message.payload && typeof message.payload.ifNoneMatch === 'string' ? message.payload.ifNoneMatch : '';
    var timer = setTimeout(function () { finish({ returnValue: false, errorText: '应用列表读取超时' }); }, 7000);
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      message.respond(result);
    }
    service.call('luna://com.webos.applicationManager/listLaunchPoints', {}, function (response) {
      if (finished) return;
      var payload = response && response.payload;
      if (!payload || payload.returnValue === false || !Array.isArray(payload.launchPoints)) {
        finish({ returnValue: false, errorText: '无法读取已安装应用' });
        return;
      }
      var seen = Object.create(null);
      var vpnInstalled = false;
      var filtered = [];
      for (var i = 0; i < payload.launchPoints.length; i++) {
        var point = payload.launchPoints[i];
        if (point.id === 'com.alcyone.vpn.singbox' || point.id === 'com.alcyone.vpn') {
          vpnInstalled = true;
          continue;
        }
        if (!point.id || point.hidden || seen[point.id] || point.id === 'com.gathin.tvhome' || /^com\.webos\.app\.(hdmi\d+|livetv)$/.test(point.id)) continue;
        seen[point.id] = true;
        filtered.push(point);
      }

      var apps = new Array(filtered.length);
      var sigs = new Array(filtered.length);
      var pendingReads = [];

      var bypassStatTtl = !ifNoneMatch;
      for (var j = 0; j < filtered.length; j++) {
        var pt = filtered[j];
        var entry = {
          id: pt.id,
          title: pt.title || pt.id,
          icon: '',
          iconColor: pt.iconColor || pt.bgColor || ''
        };
        apps[j] = entry;

        var primary = iconDataCachedSync(pt.largeIcon, bypassStatTtl);
        if (primary.hit && primary.data) {
          entry.icon = primary.data;
          sigs[j] = primary.sig;
        } else if (!primary.hit) {
          pendingReads.push({ index: j, primary: primary, fallbackFile: pt.icon });
        } else {
          var fallback = iconDataCachedSync(pt.icon, bypassStatTtl);
          if (fallback.hit) {
            entry.icon = fallback.data;
            sigs[j] = fallback.sig;
          } else {
            pendingReads.push({ index: j, primary: fallback, fallbackFile: null });
          }
        }
      }

      function finalize() {
        if (finished) return;
        if (!seen['com.webos.app.home']) {
          apps.push({ id: 'com.webos.app.home', title: '桌面', icon: 'icons/lg-home.svg', iconColor: '#303038' });
          sigs.push('icons/lg-home.svg');
        }
        var hash = computeCatalogHash(apps, sigs, vpnInstalled);
        if (ifNoneMatch && ifNoneMatch === hash) {
          finish({ returnValue: true, unchanged: true, hash: hash, vpnInstalled: vpnInstalled });
          return;
        }
        finish({ returnValue: true, hash: hash, apps: apps, vpnInstalled: vpnInstalled });
      }

      if (!pendingReads.length) {
        finalize();
        return;
      }

      Promise.all(pendingReads.map(function (job) {
        return readIconAsync(job.primary).then(function (res) {
          if (res.data) {
            apps[job.index].icon = res.data;
            sigs[job.index] = res.sig;
            return;
          }
          if (!job.fallbackFile) return;
          var fb = iconDataCachedSync(job.fallbackFile);
          if (fb.hit) {
            apps[job.index].icon = fb.data;
            sigs[job.index] = fb.sig;
            return;
          }
          return readIconAsync(fb).then(function (fbRes) {
            apps[job.index].icon = fbRes.data;
            sigs[job.index] = fbRes.sig;
          });
        });
      })).then(finalize, finalize);
    });
  });
};
