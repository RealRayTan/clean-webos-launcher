const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');

test('frontend poster.css eliminates 1080p real-time blur and suppresses dialog overdraw', () => {
  const css = fs.readFileSync(path.join(rootDir, 'app', 'poster.css'), 'utf8');

  // No full-screen blur filters on cover layers
  assert.doesNotMatch(css, /filter:\s*blur\(/, 'cover layers must not use expensive real-time filter: blur()');

  // No backdrop-filter blur in light theme
  assert.doesNotMatch(css, /backdrop-filter:\s*blur\(/, 'theme elements must not use GPU backdrop-filter blur');

  // Must suppress cover visibility when dialog is open to avoid alpha overdraw
  assert.match(
    css,
    /\.scene\[data-dialog-open="true"\]\s+\.cover\s*\{\s*visibility:\s*hidden;\s*\}/,
    'must hide .cover when dialog is open'
  );

  // Must disable legacy style.css .scene:before hidden 1080p wallpaper overdraw
  assert.match(css, /\.scene:before[\s\S]*?content:\s*none;/, 'must suppress legacy .scene:before overdraw');

  // Must hide home layers when cinema view is open
  assert.match(css, /\.scene\[data-cinema-open="true"\]\s+\.cover/, 'must hide home cover when cinema is open');

  // .row must not promote every list row with will-change
  assert.doesNotMatch(css, /\.row\s*\{[^}]*will-change:/, '.row must not set permanent will-change layers');
});

test('frontend trending.css eliminates full-screen filter pass and has valid syntax', () => {
  const trendingCss = fs.readFileSync(path.join(rootDir, 'app', 'trending.css'), 'utf8');
  assert.doesNotMatch(trendingCss, /\.cinema-bg\s*\{[^}]*filter:/, '.cinema-bg must not apply full-screen CSS filter');
  assert.doesNotMatch(trendingCss, /\.cinema-bg\s*\{[^}]*scale\(/, '.cinema-bg must not apply full-screen scale transform');
  const opens = (trendingCss.match(/\{/g) || []).length;
  const closes = (trendingCss.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'trending.css braces must be balanced');
});

test('app-catalog supports ETag unchanged fast path and vpnStatus request coalescing', () => {
  const appCatalog = require(path.join(rootDir, 'service', 'app-catalog.js'));
  const methods = {};
  appCatalog.register({
    register: (name, fn) => { methods[name] = fn; },
    call: (uri, payload, cb) => cb({
      payload: {
        returnValue: true,
        launchPoints: [
          { id: 'com.biliwebos.app', title: '哔哩哔哩' },
          { id: 'youtube.leanback.v4', title: 'YouTube' }
        ]
      }
    })
  });

  let first = null;
  methods.listApps({ payload: {}, respond: res => { first = res; } });
  assert.equal(first.returnValue, true);
  assert.ok(typeof first.hash === 'string' && first.hash.length > 0, 'listApps must return catalog hash');
  assert.ok(Array.isArray(first.apps) && first.apps.length >= 2);

  let second = null;
  methods.listApps({ payload: { ifNoneMatch: first.hash }, respond: res => { second = res; } });
  assert.equal(second.returnValue, true);
  assert.equal(second.unchanged, true, 'matching ifNoneMatch must return unchanged fast path');
  assert.equal(second.apps, undefined, 'unchanged response must omit full apps payload');
});

test('publicContent supports ifRevision unchanged fast path and content.js suppresses redundant subscriber notifications', () => {
  const contentSrc = fs.readFileSync(path.join(rootDir, 'app', 'content.js'), 'utf8');
  const requests = [];
  const ctx = {
    window: {},
    document: { hidden: false, getElementById: () => null, addEventListener() {} },
    TVDevice: {
      publicContent(refresh, apps, cb, ifRevision) {
        requests.push({ refresh, apps, cb, ifRevision });
      }
    },
    setTimeout() { return 1; },
    clearTimeout() {},
    Date
  };
  vm.runInNewContext(contentSrc, ctx);
  const content = ctx.window.PublicContent;
  let notifications = 0;
  content.setApps([{ id: 'amazon', title: 'Prime Video' }]);
  content.subscribe(() => { notifications++; });
  content.start();

  assert.equal(notifications, 0, 'starting load must not fire subscriber notifications before data changes');
  const art = 'content-cache/' + 'b'.repeat(64) + '.jpg';
  const feed = {
    returnValue: true, version: 2, revision: 7, refreshing: false,
    providers: {
      amazon: {
        label: 'Prime Video', status: 'live', credits: [],
        items: [{ id: 'm1', title: 'Movie', image: art, sourceUrl: 'https://www.themoviedb.org/movie/1' }]
      }
    }
  };
  requests[0].cb(feed);
  assert.equal(notifications, 1, 'initial data change must notify subscribers once');

  // Trigger another load via visibilitychange or identical payload -> unchanged fast path
  content.start();
  assert.equal(requests[1].ifRevision, 7, 'subsequent poll must send last revision');
  requests[1].cb({ returnValue: true, version: 2, unchanged: true, revision: 7, refreshing: false });
  assert.equal(notifications, 1, 'unchanged poll must not trigger subscriber re-renders');
});

test('weather.js respects 15-minute TTL cache and bypasses on force refresh', async () => {
  const Weather = require(path.join(rootDir, 'app', 'weather.js'));
  let fetchCalls = 0;
  const origFetch = global.fetch;
  global.fetch = async () => {
    fetchCalls++;
    return {
      json: async () => ({
        utc_offset_seconds: 28800,
        current: { temperature_2m: 24, weather_code: 0, is_day: 1 },
        daily: { sunrise: ['2026-12-13T07:00'], sunset: ['2026-12-13T17:30'] }
      })
    };
  };
  try {
    Weather.setCache({
      temp: 20, code: 0, text: '晴朗', icon: '☀️', isDay: true,
      city: '北京', queryCity: '', lat: 39.9, lon: 116.4,
      updatedAt: Date.now()
    });
    const res1 = await new Promise(resolve => Weather.fetchWeather({ force: false }, (err, data) => resolve(data)));
    assert.equal(res1.temp, 20);
    assert.equal(fetchCalls, 0, 'fresh weather cache must skip network requests');

    const res2 = await new Promise(resolve => Weather.fetchWeather({ force: true }, (err, data) => resolve(data)));
    assert.equal(res2.temp, 24);
    assert.equal(fetchCalls, 1, 'force refresh with cached coords must issue only 1 forecast request');
  } finally {
    global.fetch = origFetch;
  }
});

test('ImagePool.decode coalesces duplicate decodes and caches decoded state', async () => {
  let decodeCalls = 0;
  class TrackingImage {
    constructor() { this._src = ''; this.naturalWidth = 1920; this.naturalHeight = 1080; }
    get src() { return this._src; }
    set src(v) { this._src = v; }
    decode() {
      decodeCalls++;
      return Promise.resolve();
    }
  }
  const ctx = { window: {}, Image: TrackingImage, setTimeout, clearTimeout, Date, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(rootDir, 'app', 'pool.js'), 'utf8'), ctx);

  const pool = ctx.ImagePool.create(4);
  const [img1, img2] = await Promise.all([pool.decode('a.jpg'), pool.decode('a.jpg')]);
  assert.equal(img1, img2);
  assert.equal(decodeCalls, 1, 'concurrent decode calls for same url must coalesce into 1 decode');
  assert.equal(pool.isDecoded('a.jpg'), true);

  await pool.decode('a.jpg');
  assert.equal(decodeCalls, 1, 'subsequent decode for already-decoded url must be a 0-cost cache hit');
});

test('frontend sources.css optimizes infinite animations and shadow rasterization', () => {
  const css = fs.readFileSync(path.join(rootDir, 'app', 'sources.css'), 'utf8');

  // source-pulse keyframes must not trigger composite transforms
  assert.doesNotMatch(css, /@keyframes\s+source-pulse\s*\{[^}]*transform:\s*scale/, 'source-pulse must not scale');

  // Dots should avoid expensive box-shadow blurs
  assert.doesNotMatch(css, /\.source-dot\s*\{[^}]*box-shadow:/, 'source-dot must not use dynamic box-shadow blur');

  // trending.css cinema-card must not use backdrop-filter blur or scaling/floating transforms
  const trendingCss = fs.readFileSync(path.join(rootDir, 'app', 'trending.css'), 'utf8');
  assert.doesNotMatch(trendingCss, /\.cinema-card\s*\{[^}]*backdrop-filter:\s*blur/, 'cinema-card must not use backdrop-filter blur');
  assert.doesNotMatch(trendingCss, /\.cinema-card\.focus[^{]*\{[^}]*scale\(/, 'cinema-card.focus must not scale');
  assert.doesNotMatch(trendingCss, /\.cinema-card\.focus[^{]*\{[^}]*translateY\(/, 'cinema-card.focus must not float translateY');

  // app.js must not inject inline scale transforms onto cinema cards or depend on gsap
  const appJs = fs.readFileSync(path.join(rootDir, 'app', 'app.js'), 'utf8');
  assert.doesNotMatch(appJs, /cinemaCardNodes\[[^\]]*\][^{]*scale:/, 'app.js must not animate scale on cinemaCardNodes');
  assert.doesNotMatch(appJs, /\bgsap\b/, 'app.js must not depend on GSAP');
});

test('frontend benchmark.js and pool.js load without gsap.min.js', () => {
  const html = fs.readFileSync(path.join(rootDir, 'app', 'index.html'), 'utf8');
  assert.match(html, /<script src="benchmark\.js"><\/script>/, 'index.html must load benchmark.js');
  assert.match(html, /<script src="pool\.js"><\/script>/, 'index.html must load pool.js');
  assert.doesNotMatch(html, /gsap\.min\.js/, 'index.html must not load gsap.min.js');

  const benchmarkCode = fs.readFileSync(path.join(rootDir, 'app', 'benchmark.js'), 'utf8');
  const context = { window: {}, console, location: { search: '' } };
  vm.createContext(context);
  vm.runInContext(benchmarkCode, context);
  assert.equal(typeof context.window.runScrollBenchmark, 'function', 'runScrollBenchmark must be a function on window');
});

test('tools/profile.py and tools/debloat.py CLI argument and syntax validation', () => {
  const profileHelp = execFileSync('python3', [path.join(rootDir, 'tools', 'profile.py'), '--help'], { encoding: 'utf8' });
  assert.match(profileHelp, /--json/, 'profile.py must support --json');

  const debloatHelp = execFileSync('python3', [path.join(rootDir, 'tools', 'debloat.py'), '--help'], { encoding: 'utf8' });
  assert.match(debloatHelp, /\{status,plan,apply,restore\}/, 'debloat.py must support status, plan, apply, restore');

  // debloat.py plan works without connecting to TV
  const debloatPlan = execFileSync('python3', [path.join(rootDir, 'tools', 'debloat.py'), 'plan'], { encoding: 'utf8' });
  assert.match(debloatPlan, /LG webOS 优化瘦身计划/, 'plan action must describe debloat plan');
  assert.match(debloatPlan, /com\.webos\.app\.lgchannels/, 'plan must target lgchannels');
  assert.match(debloatPlan, /livePlus/, 'plan must target livePlus ACR');
});
