const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const appCatalog = require('../service/app-catalog');

test('app-catalog listApps filters out VPN apps and reports vpnInstalled', () => {
  const methods = {};
  const mockService = {
    register: (name, handler) => { methods[name] = handler; },
    call: (uri, payload, callback) => {
      if (uri === 'luna://com.webos.applicationManager/listLaunchPoints') {
        callback({
          payload: {
            returnValue: true,
            launchPoints: [
              { id: 'com.biliwebos.app', title: '哔哩哔哩' },
              { id: 'com.alcyone.vpn.singbox', title: 'Alcyone' },
              { id: 'com.webos.app.hdmi1', title: 'HDMI 1' },
              { id: 'com.gathin.tvhome', title: 'TV Home' },
              { id: 'youtube.leanback.v4', title: 'YouTube' }
            ]
          }
        });
      } else if (uri === 'luna://com.webos.applicationManager/listApps') {
        callback({
          payload: {
            returnValue: true,
            apps: [
              { id: 'com.biliwebos.app', title: '哔哩哔哩', visible: true },
              { id: 'com.alcyone.vpn.singbox', title: 'Alcyone', visible: true },
              { id: 'youtube.leanback.v4', title: 'YouTube', visible: true }
            ]
          }
        });
      }
    }
  };

  appCatalog.register(mockService);
  assert.ok(methods.listApps, 'listApps should be registered');

  let responseData = null;
  methods.listApps({
    respond: res => { responseData = res; }
  });

  assert.ok(responseData, 'should respond to listApps');
  assert.equal(responseData.returnValue, true);
  assert.equal(responseData.vpnInstalled, true);
  const appIds = responseData.apps.map(a => a.id);
  assert.ok(!appIds.includes('com.alcyone.vpn.singbox'), 'Alcyone should be excluded from app list');
  assert.ok(!appIds.includes('com.webos.app.hdmi1'), 'HDMI inputs should be excluded');
  assert.ok(!appIds.includes('com.gathin.tvhome'), 'launcher self should be excluded');
  assert.ok(appIds.includes('com.biliwebos.app'), 'Bilibili should be included');
  assert.ok(appIds.includes('youtube.leanback.v4'), 'YouTube should be included');
  assert.ok(appIds.includes('com.webos.app.home'), 'System home should be included');
});

test('app-catalog listApps drops uninstalled launchPoint stubs and includes all installed user apps', () => {
  const methods = {};
  const mockService = {
    register: (name, handler) => { methods[name] = handler; },
    call: (uri, payload, callback) => {
      if (uri === 'luna://com.webos.applicationManager/listLaunchPoints') {
        callback({
          payload: {
            returnValue: true,
            launchPoints: [
              { id: 'com.biliwebos.app', title: '哔哩哔哩' },
              { id: 'netflix', title: 'Netflix' },
              { id: 'com.apple.appletv', title: 'Apple TV' },
              { id: 'amazon', title: 'Prime Video' },
              { id: 'amazon.alexa.view', title: 'Amazon Alexa', hidden: true }
            ]
          }
        });
      } else if (uri === 'luna://com.webos.applicationManager/listApps') {
        callback({
          payload: {
            returnValue: true,
            apps: [
              { id: 'com.biliwebos.app', title: '哔哩哔哩', visible: true },
              { id: 'amazon', title: 'Prime Video', visible: true, type: 'stub' },
              { id: 'org.xbmc.kodi', title: 'Kodi', visible: true, userInstalled: true },
              { id: 'com.webos.app.notification', title: 'Notification', visible: false },
              { id: 'com.webos.app.volume', title: 'Volume', visible: true, removable: false },
              { id: 'amazon.alexa.view', title: 'Amazon Alexa', visible: true, removable: false, systemApp: true }
            ]
          }
        });
      }
    }
  };

  appCatalog.register(mockService);
  let responseData = null;
  methods.listApps({ payload: {}, respond: res => { responseData = res; } });

  assert.equal(responseData.returnValue, true);
  const appIds = responseData.apps.map(a => a.id);
  assert.ok(appIds.includes('com.biliwebos.app'), 'installed app should be kept');
  assert.ok(appIds.includes('org.xbmc.kodi'), 'installed user app missing from launchPoints should be included');
  assert.ok(!appIds.includes('netflix'), 'uninstalled Netflix launchPoint must be dropped');
  assert.ok(!appIds.includes('com.apple.appletv'), 'uninstalled Apple TV launchPoint must be dropped');
  assert.ok(!appIds.includes('amazon'), 'stub Prime Video must be dropped');
  assert.ok(!appIds.includes('com.webos.app.notification'), 'hidden system app must be excluded');
  assert.ok(!appIds.includes('com.webos.app.volume'), 'non-removable internal system app not in launchPoints must be excluded');
  assert.ok(!appIds.includes('amazon.alexa.view'), 'hidden system launchPoint like Alexa must not leak back in');
});

test('frontend manage dialog scrolls panel container, refreshes apps, and excludes uninstalled entries', () => {
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'app', 'app.js'), 'utf8');
  assert.match(appJs, /panel\.scrollTop\s*\+=/, 'keepPanelFocusVisible must scroll .dialog panel container');
  assert.doesNotMatch(appJs, /（暂不可用）/, 'manage dialog must not re-inject uninstalled apps');
  assert.match(appJs, /function pruneRemovedApps\(/, 'refreshApps must prune uninstalled apps from saved state');
  assert.match(appJs, /openDialog\('manage'\);\s*refreshApps\(false\)/, 'opening manage dialog must trigger app refresh');
});
