'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

function makeRng(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    pick(arr) {
      return arr[this.int(0, arr.length - 1)];
    },
    bool(p = 0.5) {
      return this.next() < p;
    }
  };
}

function forall(name, runs, fn) {
  test(name, async () => {
    for (let i = 0; i < runs; i++) {
      const seed = 0x9e3779b9 ^ (i * 0x85ebca6b);
      try {
        await fn(makeRng(seed), i);
      } catch (err) {
        err.message = `[property failure at run=${i}, seed=${seed}] ` + err.message;
        throw err;
      }
    }
  });
}

const root = path.resolve(__dirname, '..');

forall('Property: resume-state preserves HDMI unidirectional protection, sleep safety, and disk status', 300, (rng) => {
  const desktop = 'com.gathin.tvhome';
  const hdmis = ['com.webos.app.hdmi1', 'com.webos.app.hdmi2', 'com.webos.app.hdmi3', 'com.webos.app.hdmi4'];
  const initialSaved = rng.pick([...hdmis, desktop]);
  let disk = initialSaved;
  let tmp = null;
  let failNextRename = false;
  let powerState = { returnValue: true, state: rng.pick(['Active', 'Active Standby', 'Suspend']), processing: '' };
  let fgApp = hdmis.includes(initialSaved)
    ? rng.pick([...hdmis, 'com.webos.app.home', 'com.webos.app.screensaver', ''])
    : rng.pick([...hdmis, 'com.webos.app.home', 'com.biliwebos.app', desktop]);
  let tick = null;
  let fgSub = null;
  let timerId = 0;
  const timers = new Map();
  const launches = [];
  let isEnabled = true;

  const storage = {
    readFileSync: () => JSON.stringify({ appId: disk }),
    writeFileSync: (_, data) => { tmp = JSON.parse(data).appId; },
    renameSync: () => {
      if (failNextRename) { failNextRename = false; throw new Error('disk busy'); }
      if (tmp !== null) { disk = tmp; tmp = null; }
    }
  };
  let explicitDesktopOrActiveNonHome = (initialSaved === desktop);
  const service = {
    subscribe() {
      return { on(_, cb) { fgSub = cb; } };
    },
    call(uri, args, cb) {
      if (uri.includes('getPowerState')) cb({ payload: powerState });
      else {
        if (fgApp === desktop) explicitDesktopOrActiveNonHome = true;
        cb({ payload: { returnValue: true, appId: fgApp } });
      }
    }
  };
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'service/resume-state.js'), 'utf8'), {
    exports: mod.exports,
    setInterval: fn => { tick = fn; },
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); }
  });

  const status = mod.exports.start(
    service,
    storage,
    (reason, done) => {
      launches.push({ reason, sleeping: /suspend|standby|power off/i.test(powerState.state) });
      fgApp = desktop;
      done(true);
    },
    () => {},
    () => isEnabled
  );
  for (let step = 0; step < 25; step++) {
    const op = rng.int(0, 6);
    if (op === 0) {
      powerState = {
        returnValue: true,
        state: rng.pick(['Active', 'Active Standby', 'Suspend']),
        processing: rng.pick(['', 'Request Power Off Logo'])
      };
      if (tick) tick();
    } else if (op === 1) {
      const nextFg = rng.pick([...hdmis, 'com.webos.app.home', 'com.webos.app.screensaver', 'com.biliwebos.app', desktop, '']);
      fgApp = nextFg;
      const stBefore = status();
      if ((stBefore.phase === 'active' || stBefore.phase === 'failed') &&
          nextFg && nextFg !== 'com.webos.app.screensaver' &&
          !( /^com\.webos\.app\.hdmi[1-4]$/.test(stBefore.lastScreen) && nextFg === 'com.webos.app.home')) {
        if (nextFg === desktop) explicitDesktopOrActiveNonHome = true;
      }
      if (fgSub) fgSub({ payload: { returnValue: true, appId: nextFg } });
    } else if (op === 2) {
      explicitDesktopOrActiveNonHome = true;
      status.setDesktop();
    } else if (op === 3) {
      failNextRename = true;
    } else if (op === 4) {
      if (tick) tick();
    } else if (op === 5) {
      for (const [id, t] of [...timers]) {
        timers.delete(id);
        t.fn();
      }
    } else {
      isEnabled = rng.bool(0.8);
    }

    const st = status();
    assert.equal(st.persistedScreen, disk);
    assert.equal(st.persistencePending, st.lastScreen !== st.persistedScreen);
    if (!explicitDesktopOrActiveNonHome && hdmis.includes(initialSaved)) {
      assert.notEqual(disk, desktop, 'transient home/screensaver must never overwrite HDMI with desktop');
    }
  }
  for (const l of launches) {
    assert.equal(l.sleeping, false, 'must never launch while TV is sleeping');
  }
});

forall('Property: return-origin never hijacks settings/screensaver or non-desktop sessions', 300, (rng) => {
  const desktop = 'com.gathin.tvhome';
  const nativeHome = 'com.webos.app.home';
  const contentApps = ['com.biliwebos.app', 'youtube.leanback.v4', 'netflix'];
  const nonLaunchTargets = ['com.webos.app.screensaver', 'com.palm.app.settings', 'com.webos.app.settings', 'com.webos.app.hdmi4', ''];

  let sub = null;
  let pendingPower = null;
  let pendingTimer = null;
  let isActive = true;
  let isEnabled = true;
  let lastShownApp = null;
  const launches = [];
  const mod = {};

  vm.runInNewContext(fs.readFileSync(path.join(root, 'service/return-origin.js'), 'utf8'), {
    exports: mod,
    setTimeout(fn) { pendingTimer = fn; return 1; },
    clearTimeout() { pendingTimer = null; }
  });

  const service = {
    subscribe() { return { on(_, fn) { sub = fn; } }; },
    call(uri, args, cb) { pendingPower = cb; }
  };
  const control = mod.start(service, reason => launches.push({ reason, lastShownApp }), () => isEnabled, () => isActive, () => {});

  for (let step = 0; step < 25; step++) {
    const op = rng.int(0, 5);
    if (op <= 1) {
      const app = rng.pick([desktop, nativeHome, ...contentApps, ...nonLaunchTargets]);
      lastShownApp = app;
      sub({ payload: { returnValue: true, appId: app } });
      if (app === 'com.webos.app.screensaver' || app === 'com.palm.app.settings' || app === 'com.webos.app.settings') {
        assert.equal(pendingPower, null, `entering ${app} must not query power to hijack`);
      }
    } else if (op === 2 && pendingPower) {
      const cb = pendingPower;
      pendingPower = null;
      const st = rng.pick(['Active', 'Suspend', 'Active Standby']);
      const beforeCount = launches.length;
      cb({ payload: { returnValue: true, state: st } });
      if (launches.length > beforeCount) {
        assert.equal(lastShownApp, nativeHome, 'return-from-app may only launch when exiting to nativeHome');
        assert.equal(st, 'Active');
        assert.equal(isActive, true);
        assert.equal(isEnabled, true);
      }
    } else if (op === 3) {
      control.cancel();
      pendingPower = null;
    } else if (op === 4 && pendingTimer) {
      pendingTimer();
      pendingPower = null;
    } else {
      isActive = rng.bool(0.75);
      isEnabled = rng.bool(0.85);
    }
  }
});

forall('Property: service key machine isolates native/evdev Home and never launches on nav keys', 300, (rng) => {
  let now = 100000;
  let nativeHandler = null;
  let evdevPoll = null;
  let foreground = 'com.biliwebos.app';
  const evdevQueue = [];
  const pendingTimeouts = [];
  const launched = [];

  class FakeDate extends Date {
    constructor() { super(now); }
    static now() { return now; }
  }
  const storage = {
    constants: { O_RDONLY: 0, O_NONBLOCK: 2048 },
    appendFileSync() {},
    existsSync: () => false,
    readdirSync: () => ['event0'],
    openSync: () => 3,
    readSync(fd, buffer) {
      if (!evdevQueue.length) throw Object.assign(new Error(), { code: 'EAGAIN' });
      const [code, value] = evdevQueue.shift();
      buffer.fill(0);
      buffer.writeUInt16LE(1, 8);
      buffer.writeUInt16LE(code, 10);
      buffer.writeInt32LE(value, 12);
      return 16;
    }
  };
  function Service() {
    this.register = () => {};
    this.call = (uri, payload, cb) => {
      if (uri.endsWith('/getForegroundAppInfo')) cb({ payload: { returnValue: true, appId: foreground } });
      else if (uri.endsWith('/launch')) { launched.push({ id: payload.id, at: now, fg: foreground }); cb({ payload: { returnValue: true } }); }
    };
  }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'service/service.js'), 'utf8'), {
    require: name => name === 'fs' ? storage :
      (name === './app-catalog' || name === './public-content' || name === './app-state') ? { register() {} } :
      name === './ram-manager' ? { start: () => ({ recordInput() {}, readMemAvailable: () => 0 }) } :
      name === './return-origin' ? { start: () => ({ cancel() {}, status: () => ({}) }) } :
      name === './resume-state' ? { start: () => () => ({}) } :
      name === './native-home' ? { start: h => { nativeHandler = h; } } : Service,
    process: { argv: ['node', 'service.js', '--boot'], arch: 'arm', pid: 42, getuid: () => 0 },
    Buffer, Date: FakeDate,
    setInterval(fn, ms) { if (ms === 50) evdevPoll = fn; },
    setTimeout(fn, ms) { const t = { fn, at: now + ms }; pendingTimeouts.push(t); return t; },
    clearTimeout(t) { const idx = pendingTimeouts.indexOf(t); if (idx >= 0) pendingTimeouts.splice(idx, 1); }
  });

  // Invariant 1: random directional / unrelated key codes never launch
  for (let i = 0; i < 10; i++) {
    now += rng.int(10, 500);
    const code = rng.pick([103, 105, 106, 108, 28]);
    evdevQueue.push([code, rng.pick([1, 0])]);
    evdevPoll();
  }
  while (pendingTimeouts.length) pendingTimeouts.shift().fn();
  assert.equal(launched.length, 0);

  // Invariant 2: interleaved evdev 773 cannot break native long-press Home (>=650ms, <=6000ms)
  now += 1000;
  nativeHandler(773, 1, 'native');
  now += rng.int(10, 100);
  evdevQueue.push([773, 1]);
  evdevPoll();
  const holdMs = rng.int(700, 3000);
  now += holdMs - 100;
  evdevQueue.push([773, 0]); // evdev releases before native
  evdevPoll();
  now += 100;
  nativeHandler(773, 0, 'native');
  while (pendingTimeouts.length) pendingTimeouts.shift().fn();
  assert.deepEqual(launched.map(x => x.id), ['com.webos.app.home']);

  // Invariant 3: Back hold on desktop never relaunches desktop
  launched.length = 0;
  foreground = 'com.gathin.tvhome';
  now += 1000;
  evdevQueue.push([158, 1]);
  evdevPoll();
  now += 700;
  while (pendingTimeouts.length) pendingTimeouts.shift().fn();
  assert.equal(launched.length, 0);
});

forall('Property: ImagePool stays bounded and PreloadQueue stays strictly <=1 concurrent decode', 300, async (rng) => {
  const cap = rng.int(1, 6);
  const allImgs = [];
  let activeDecodes = 0;
  let maxConcurrentDecodes = 0;
  const pendingDecodes = [];

  class MockImage {
    constructor() {
      this._src = '';
      allImgs.push(this);
    }
    get src() { return this._src; }
    set src(v) { this._src = v; }
    decode() {
      activeDecodes++;
      maxConcurrentDecodes = Math.max(maxConcurrentDecodes, activeDecodes);
      return new Promise(resolve => {
        pendingDecodes.push(() => {
          activeDecodes--;
          resolve();
        });
      });
    }
  }

  const ctx = {
    window: {}, Image: MockImage,
    setTimeout: global.setTimeout, clearTimeout: global.clearTimeout,
    Date: global.Date, console: { log: () => {}, error: () => {} }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'app/pool.js'), 'utf8'), ctx);

  const pool = ctx.ImagePool.create(cap);
  const queue = ctx.PreloadQueue.create();
  const urls = Array.from({ length: 10 }, (_, i) => `img_${i}.jpg`);

  for (let step = 0; step < 30; step++) {
    const op = rng.int(0, 6);
    if (op === 0) {
      const u = rng.pick(urls);
      pool.acquire(u);
    } else if (op === 1) {
      const keep = urls.filter(() => rng.bool(0.3));
      pool.pruneNonVisible(keep);
      for (const ku of pool.urls()) assert.ok(keep.includes(ku));
    } else if (op === 2) {
      queue.enqueue(rng.pick(urls), pool);
    } else if (op === 3) {
      queue.pause();
    } else if (op === 4) {
      queue.resume();
    } else if (op === 5) {
      queue.clear();
    } else if (pendingDecodes.length) {
      const idx = rng.int(0, pendingDecodes.length - 1);
      const done = pendingDecodes.splice(idx, 1)[0];
      done();
      await Promise.resolve();
    }
    assert.ok(pool.size() <= cap, `pool size ${pool.size()} exceeded capacity ${cap}`);
    const activeSet = new Set(pool.urls());
    for (const img of allImgs) {
      if (img.src && !activeSet.has(img.src)) {
        // Note: images created by PreloadQueue without pool aren't in pool, here all use pool
        assert.fail(`leaked unreferenced image src=${img.src}`);
      }
    }
  }
  while (pendingDecodes.length) {
    pendingDecodes.shift()();
    await Promise.resolve();
  }
  assert.ok(maxConcurrentDecodes <= 1, `concurrent decodes reached ${maxConcurrentDecodes}`);
});

forall('Property: tmdb & app-state reject malformed configs, future/adult rows, and never leak tokens', 200, async (rng) => {
  const { create } = require(path.join(root, 'service/tmdb.js'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prop-tmdb-'));
  try {
    const cfgPath = path.join(tmpDir, 'tmdb.json');
    const secret = 'SECRET_' + rng.int(10000, 99999);
    const badWhitespace = rng.pick(['\r\n', ' ', '\t']);
    fs.writeFileSync(cfgPath, JSON.stringify({ token: secret + badWhitespace + 'x', region: 'US', language: 'zh-CN' }));
    const badAdapter = create({ configPath: cfgPath, request: async () => { throw new Error('must not call'); }, image: async () => '' });
    await assert.rejects(badAdapter.fetch('prime'), { code: 'TMDB_CONFIG_INVALID' });

    fs.writeFileSync(cfgPath, JSON.stringify({ token: secret, region: 'US', language: 'zh-CN' }));
    const authFailAdapter = create({
      configPath: cfgPath,
      request: async () => { throw new Error('HTTP 401 failed with ' + secret); },
      image: async () => ''
    });
    await assert.rejects(authFailAdapter.trending('movie'), err => err.code === 'TMDB_AUTH_FAILED' && !err.message.includes(secret));

    const futureYear = rng.int(2099, 2999);
    const filterAdapter = create({
      configPath: cfgPath,
      request: async () => Buffer.from(JSON.stringify({
        results: [
          { id: 1, title: 'Future', release_date: `${futureYear}-01-01`, backdrop_path: '/a.jpg', poster_path: '/b.jpg' },
          { id: 2, title: 'Adult', release_date: '2020-01-01', adult: true, backdrop_path: '/a.jpg', poster_path: '/b.jpg' },
          { id: 3, title: 'BadPath', release_date: '2020-01-01', backdrop_path: 'https://evil.com/x.jpg', poster_path: '/b.jpg' }
        ]
      })),
      image: async () => 'content-cache/' + 'a'.repeat(64) + '.jpg'
    });
    await assert.rejects(filterAdapter.trending('movie'), { code: 'TMDB_NO_CONTENT' });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Fuzz app-state valid() boundary
  const handlers = {};
  let writes = 0;
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'service/app-state.js'), 'utf8'), {
    exports: mod.exports,
    require: name => name === 'fs' ? {
      mkdirSync() {},
      readFileSync() { throw new Error('ENOENT'); },
      writeFileSync() { writes++; },
      renameSync() {}
    } : path
  });
  mod.exports.register({ register(name, fn) { handlers[name] = fn; } });

  const invalidPayload = rng.pick([
    null,
    { theme: 'neon', wallpaper: 'valley', apps: [], lastFocus: 'computer' },
    { theme: 'dark', wallpaper: 'space', apps: [], lastFocus: 'computer' },
    { theme: 'dark', wallpaper: 'valley', apps: ['dup', 'dup'], lastFocus: 'computer' },
    { theme: 'dark', wallpaper: 'valley', apps: Array(61).fill('a').map((x, i) => x + i), lastFocus: 'computer' },
    { theme: 'dark', wallpaper: 'valley', apps: ['valid.app'], devices: { 'com.webos.app.livetv': 'pc' }, lastFocus: 'computer' },
    { theme: 'dark', wallpaper: 'valley', apps: ['valid.app'], lastFocus: 'bad/focus' }
  ]);
  let resp;
  handlers.saveState({
    sender: 'com.gathin.tvhome',
    payload: { state: invalidPayload },
    respond(r) { resp = r; }
  });
  assert.equal(resp.returnValue, false);
  assert.equal(writes, 0);
});
