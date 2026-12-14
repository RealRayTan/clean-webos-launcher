const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const plexMod = require('../service/plex');

const JPEG_OK = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32, 0x11), Buffer.from([0xff, 0xd9])]);

test('plex LAN URL validator accepts private IPs and rejects public/credential URLs', () => {
  assert.equal(plexMod.parseServerUrl('http://192.168.5.100:32400/'), 'http://192.168.5.100:32400');
  assert.equal(plexMod.parseServerUrl('http://10.0.0.12:32400'), 'http://10.0.0.12:32400');
  assert.equal(plexMod.parseServerUrl('http://172.16.1.5:32400'), 'http://172.16.1.5:32400');
  assert.equal(plexMod.parseServerUrl('http://nas.local:32400'), 'http://nas.local:32400');
  assert.equal(plexMod.parseServerUrl('https://evil.example.com:32400'), '');
  assert.equal(plexMod.parseServerUrl('http://user:pass@192.168.5.100:32400'), '');
  assert.equal(plexMod.parseServerUrl('ftp://192.168.5.100:32400'), '');
});

test('plex adapter fetches continueWatching + recentlyAdded and caches artwork without leaking token', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plex-test-'));
  const cfgFile = path.join(dir, 'plex.json');
  const cacheDir = path.join(dir, 'cache');
  fs.writeFileSync(cfgFile, JSON.stringify({ url: 'http://192.168.5.100:32400', token: 'secret-plex-token-xyz' }));

  const seenHeaders = [];
  const adapter = plexMod.create({
    configPath: cfgFile,
    cacheDir,
    request: async (url, limit, headers) => {
      seenHeaders.push({ url, token: headers && headers['X-Plex-Token'] });
      if (url.includes('/hubs/continueWatching')) {
        return Buffer.from(JSON.stringify({
          MediaContainer: {
            Metadata: [{
              ratingKey: '101',
              type: 'movie',
              title: '极限返航',
              year: 2026,
              viewOffset: 420000,
              duration: 1000000,
              art: '/library/metadata/101/art/1',
              Media: [{ videoResolution: '4k', audioChannels: 8 }],
              summary: '宇航员执行星际拯救任务。'
            }]
          }
        }));
      }
      if (url.includes('/library/recentlyAdded')) {
        return Buffer.from(JSON.stringify({
          MediaContainer: {
            Metadata: [{
              ratingKey: '202',
              type: 'movie',
              title: '疾速追杀 4',
              year: 2023,
              art: '/library/metadata/202/art/2',
              Media: [{ videoResolution: '4k', audioChannels: 8 }],
              tagline: 'No way back.'
            }]
          }
        }));
      }
      return JPEG_OK;
    }
  });

  assert.equal(adapter.config().configured, true);
  assert.equal(adapter.config().token, undefined, 'config() must not expose raw token');

  const res = await adapter.fetch();
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].title, '极限返航');
  assert.match(res.items[0].subtitle, /继续观看 · 已看 42%/);
  assert.match(res.items[0].description, /4K · 7\.1/);
  assert.match(res.items[0].image, /^content-cache\/[a-f0-9]{64}\.jpg$/);
  assert.equal(res.items[1].title, '疾速追杀 4');
  assert.equal(res.items[1].subtitle, '最近添加 · 2023');

  const serialized = JSON.stringify(res);
  assert.ok(!serialized.includes('secret-plex-token-xyz'), 'token must never leak into output items');
  assert.ok(seenHeaders.every(h => h.token === 'secret-plex-token-xyz'), 'X-Plex-Token header must be sent');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('frontend ambient stage & Plan B TMDB cinema fallback obey zero-blur GPU rules', () => {
  const posterCss = fs.readFileSync(path.join(__dirname, '..', 'app', 'poster.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app', 'app.js'), 'utf8');
  const stateJs = fs.readFileSync(path.join(__dirname, '..', 'service', 'app-state.js'), 'utf8');
  const ambientSection = posterCss.slice(posterCss.indexOf('.ambient-stage'));
  assert.doesNotMatch(ambientSection, /filter:\s*blur|backdrop-filter:\s*blur/i, 'ambient stage must not use blur filters');
  assert.match(appJs, /cinemaFallbackIds\s*=/, 'app.js must define cinema fallback apps for Plan B TMDB backdrops');
  assert.match(appJs, /scene\.dataset\.stage\s*=\s*'ambient'/, 'app.js must activate Plan A ambient stage for empty items');
  assert.match(stateJs, /'ambient'/, 'app-state.js must allow ambient wallpaper value');
});

test('Spotify 3x2 album wall obeys zero-blur rules and multi-channel YouTube replaces NASA-only feed', () => {
  const posterCss = fs.readFileSync(path.join(__dirname, '..', 'app', 'poster.css'), 'utf8');
  const pubContent = fs.readFileSync(path.join(__dirname, '..', 'service', 'public-content.js'), 'utf8');
  const wallSection = posterCss.slice(posterCss.indexOf('.album-wall'));
  assert.doesNotMatch(wallSection, /filter:\s*blur|backdrop-filter:\s*blur/i, 'album-wall must not use blur filters');
  assert.match(pubContent, /'spotify-beehive':\s*\['Spotify/, 'public-content must register spotify-beehive source');
  assert.match(pubContent, /api\.deezer\.com\/chart\/0\/albums/, 'spotify source must use Deezer public chart');
  assert.doesNotMatch(pubContent, /UCLA_DiR1FfKNvjuUpBHmylQ/, 'YouTube source must no longer be pinned only to NASA');
});
