'use strict';
// Local LAN Plex Media Server adapter (optional Plan C enhancement).
// Credentials stay strictly in /var/lib/lg-c5-home/plex.json (mode 0600), never logged or sent to frontend.
var fs = require('fs');
var path = require('path');
var http = require('http');
var https = require('https');
var crypto = require('crypto');

function isPrivateLanHost(hostname) {
  if (typeof hostname !== 'string' || !hostname) return false;
  var host = hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) return true;
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  var a = Number(m[1]), b = Number(m[2]), c = Number(m[3]), d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function parseServerUrl(raw) {
  if (typeof raw !== 'string') return '';
  var trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  var parsed;
  try { parsed = new URL(trimmed); } catch (e) { return ''; }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  if (parsed.username || parsed.password) return '';
  if (!isPrivateLanHost(parsed.hostname)) return '';
  return parsed.origin;
}

function validToken(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 && !/\s/.test(value);
}

function validImageBuffer(data) {
  if (!Buffer.isBuffer(data) || data.length < 16) return false;
  if (data[0] === 255 && data[1] === 216 && data[data.length - 2] === 255 && data[data.length - 1] === 217) return true;
  if (data.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && data.slice(-16).includes(Buffer.from('IEND'))) return true;
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' && data.readUInt32LE(4) + 8 === data.length) return true;
  return false;
}

function lanRequest(url, limit, headers, timeoutMs) {
  return new Promise(function (resolve, reject) {
    var parsed;
    try { parsed = new URL(url); } catch (e) { return reject(new Error('Invalid Plex URL')); }
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password || !isPrivateLanHost(parsed.hostname)) {
      return reject(new Error('Plex host must be on private LAN'));
    }
    var client = parsed.protocol === 'https:' ? https : http;
    var finished = false, req;
    var deadline = setTimeout(function () { done(new Error('Plex timeout')); if (req) req.destroy(); }, timeoutMs || 5000);
    function done(err, data) {
      if (finished) return;
      finished = true;
      clearTimeout(deadline);
      if (err) reject(err);
      else resolve(data);
    }
    var opts = {
      headers: Object.assign({ 'Accept': 'application/json', 'User-Agent': 'clean-webos-launcher/1.7' }, headers || {})
    };
    if (parsed.protocol === 'https:') opts.rejectUnauthorized = false;
    req = client.get(url, opts, function (res) {
      if (res.statusCode === 401 || res.statusCode === 403) {
        res.resume();
        var authErr = new Error('Plex auth failed');
        authErr.code = 'PLEX_AUTH_FAILED';
        return done(authErr);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return done(new Error('Plex HTTP ' + res.statusCode));
      }
      var size = 0, chunks = [];
      res.on('data', function (chunk) {
        size += chunk.length;
        if (size > limit) { done(new Error('Plex payload too large')); res.destroy(); }
        else chunks.push(chunk);
      });
      res.on('end', function () { done(null, Buffer.concat(chunks)); });
      res.on('error', done);
      res.on('aborted', function () { done(new Error('Plex response truncated')); });
    });
    req.on('error', done);
  });
}

function create(options) {
  var configPath = (options && options.configPath) || '/var/lib/lg-c5-home/plex.json';
  var cacheDir = (options && options.cacheDir) || '/media/developer/apps/usr/palm/applications/com.gathin.tvhome/content-cache';
  var requester = (options && options.request) || lanRequest;
  var cfgCache = { sig: '', value: null };
  var inFlight = null;

  function readConfig() {
    var sig = 'missing';
    try {
      var st = fs.statSync(configPath);
      sig = st.mtimeMs + ':' + st.size;
    } catch (e) {}
    if (cfgCache.sig === sig && cfgCache.value) return cfgCache.value;
    var parsed = {};
    try { parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')); } catch (e) {}
    var url = parseServerUrl(parsed && parsed.url);
    var token = validToken(parsed && parsed.token) ? parsed.token : '';
    var value = { configured: !!(url && token), url: url, token: token };
    cfgCache = { sig: sig, value: value };
    return value;
  }

  async function downloadArt(baseUrl, token, artPath) {
    if (typeof artPath !== 'string' || artPath.charAt(0) !== '/') throw new Error('Invalid Plex art path');
    var target = baseUrl + '/photo/:/transcode?width=1920&height=1080&minSize=1&upscale=1&url=' + encodeURIComponent(artPath);
    var key = crypto.createHash('sha256').update('plex:' + baseUrl + ':' + artPath).digest('hex') + '.jpg';
    var file = path.join(cacheDir, key);
    if (!fs.existsSync(file)) {
      var data;
      try {
        data = await requester(target, 3000000, { 'X-Plex-Token': token }, 6000);
      } catch (e) {
        data = await requester(baseUrl + artPath, 3000000, { 'X-Plex-Token': token }, 6000);
      }
      if (!validImageBuffer(data)) throw new Error('Invalid Plex artwork');
      fs.mkdirSync(cacheDir, { recursive: true });
      fs.writeFileSync(file + '.tmp', data);
      fs.renameSync(file + '.tmp', file);
    }
    return 'content-cache/' + key;
  }

  function cleanText(value, limit) {
    if (typeof value !== 'string') return '';
    return value.replace(/\s+/g, ' ').trim().slice(0, limit || 180);
  }

  function formatMeta(entry, bucket) {
    var title = entry.type === 'episode' && entry.grandparentTitle
      ? (entry.grandparentTitle + ' · ' + (entry.title || ''))
      : (entry.title || '');
    var subtitle = '';
    if (bucket === 'continue' && entry.viewOffset && entry.duration && entry.duration > 0) {
      var pct = Math.max(1, Math.min(99, Math.round((entry.viewOffset / entry.duration) * 100)));
      subtitle = '继续观看 · 已看 ' + pct + '%';
    } else if (bucket === 'continue') {
      subtitle = '继续观看 · Plex 片库';
    } else {
      subtitle = '最近添加' + (entry.year ? ' · ' + entry.year : ' · Plex 片库');
    }
    var media = Array.isArray(entry.Media) && entry.Media[0] ? entry.Media[0] : null;
    var badges = [];
    if (media && media.videoResolution) {
      var res = String(media.videoResolution).toUpperCase();
      badges.push(res === '4K' ? '4K' : (/^\d+$/.test(res) ? res + 'P' : res));
    }
    if (media && media.audioChannels) {
      badges.push(media.audioChannels >= 8 ? '7.1' : (media.audioChannels >= 6 ? '5.1' : media.audioChannels + 'ch'));
    }
    var descParts = [];
    if (badges.length) descParts.push(badges.join(' · '));
    var summary = cleanText(entry.tagline || entry.summary || '', 140);
    if (summary) descParts.push(summary);
    return {
      id: String(entry.ratingKey || title),
      title: cleanText(title, 200),
      subtitle: subtitle,
      description: descParts.join(' · ').slice(0, 180),
      art: entry.art || entry.grandparentArt || entry.thumb || ''
    };
  }

  async function fetchLibrary() {
    var cfg = readConfig();
    if (!cfg.configured) {
      var err = new Error('Plex not configured');
      err.code = 'PLEX_NOT_CONFIGURED';
      throw err;
    }
    var headers = { 'X-Plex-Token': cfg.token };
    var candidates = [];
    var seen = Object.create(null);

    function collectEntries(rawJson, bucket) {
      var mc = rawJson && rawJson.MediaContainer;
      if (!mc) return;
      var list = [];
      if (Array.isArray(mc.Metadata)) list = mc.Metadata;
      else if (Array.isArray(mc.Hub)) {
        for (var h = 0; h < mc.Hub.length; h++) {
          if (Array.isArray(mc.Hub[h].Metadata)) list = list.concat(mc.Hub[h].Metadata);
        }
      }
      for (var i = 0; i < list.length; i++) {
        var entry = list[i];
        if (!entry || (entry.type !== 'movie' && entry.type !== 'episode' && entry.type !== 'show')) continue;
        var key = String(entry.ratingKey || entry.title || '');
        if (!key || seen[key]) continue;
        var info = formatMeta(entry, bucket);
        if (!info.title || !info.art) continue;
        seen[key] = true;
        candidates.push(info);
      }
    }

    var results = await Promise.allSettled([
      requester(cfg.url + '/hubs/continueWatching?X-Plex-Container-Start=0&X-Plex-Container-Size=6', 2000000, headers, 5000),
      requester(cfg.url + '/library/recentlyAdded?X-Plex-Container-Start=0&X-Plex-Container-Size=10', 2000000, headers, 5000)
    ]);
    var anyOk = false;
    var authErr = null;
    if (results[0].status === 'fulfilled') {
      anyOk = true;
      try { collectEntries(JSON.parse(results[0].value.toString('utf8')), 'continue'); } catch (e) {}
    } else if (results[0].reason && results[0].reason.code === 'PLEX_AUTH_FAILED') {
      authErr = results[0].reason;
    }
    if (results[1].status === 'fulfilled') {
      anyOk = true;
      try { collectEntries(JSON.parse(results[1].value.toString('utf8')), 'recent'); } catch (e) {}
    } else if (results[1].reason && results[1].reason.code === 'PLEX_AUTH_FAILED') {
      authErr = results[1].reason;
    }
    if (!anyOk) throw authErr || (results[1].reason || results[0].reason || new Error('Plex unavailable'));

    var items = [];
    for (var idx = 0; idx < candidates.length && items.length < 6; idx++) {
      var c = candidates[idx];
      try {
        var img = await downloadArt(cfg.url, cfg.token, c.art);
        items.push({
          id: 'plex-' + c.id,
          title: c.title,
          image: img,
          subtitle: c.subtitle,
          description: c.description,
          sourceUrl: 'https://app.plex.tv/'
        });
      } catch (e) {}
    }
    return { items: items, credits: [{ name: 'Plex', url: 'https://www.plex.tv/' }] };
  }

  return {
    config: function () {
      var c = readConfig();
      return { configured: c.configured, url: c.url };
    },
    fetch: function () {
      if (inFlight) return inFlight;
      inFlight = fetchLibrary().finally(function () { inFlight = null; });
      return inFlight;
    }
  };
}

exports.create = create;
exports.isPrivateLanHost = isPrivateLanHost;
exports.parseServerUrl = parseServerUrl;
