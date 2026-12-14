/* Local webOS launcher. D13 poster home plus the existing settings and dialogs. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var scene = $('scene'), overlay = $('overlay'), panel = overlay.querySelector('.dialog'), body = $('dialog-body');
  var track = $('track'), menuEl = $('menu'), panelEl = $('menuPanel');
  var panelButtons = Array.prototype.slice.call(panelEl.querySelectorAll('.menu-item'));
  var layers = [$('layerA'), $('layerB')], backgrounds = [$('bgA'), $('bgB')], cards = [$('cardA'), $('cardB')];
  var clockEl = $('clock'), dateEl = $('date'), captionTitle = $('captionTitle'), captionText = $('captionText');
  var ambientStageEl = $('ambientStage'), ambientEmblemEl = $('ambientEmblem'), ambientKickerEl = $('ambientKicker');
  var ambientTitleEl = $('ambientTitle'), ambientDescEl = $('ambientDesc'), ambientPillsEl = $('ambientPills');
  var weatherIconEl = $('weatherIcon'), weatherTempEl = $('weatherTemp'), weatherDescEl = $('weatherDesc');
  var trendingBtnEl = $('trendingBtn'), weatherEl = $('weather'), themeBtnEl = $('theme');
  var toastEl = $('toast'), dialogTitleEl = $('dialog-title'), closeBtnEl = $('close'), vpnLabelEl = $('vpnLabel');
  var currentWeather = (typeof window !== 'undefined' && window.TVWeather) ? TVWeather.getCache() : null;
  var cinemaView = $('cinemaView');
  var cinemaLayers = [$('cinemaLayerA'), $('cinemaLayerB')], cinemaBgs = [$('cinemaBgA'), $('cinemaBgB')];
  var cinemaBackBtn = $('cinemaBack'), cinemaTabMovie = $('cinemaTabMovie'), cinemaTabTv = $('cinemaTabTv');
  var cinemaTitle = $('cinemaTitle'), cinemaOrigin = $('cinemaOrigin'), cinemaScore = $('cinemaScore');
  var cinemaGenre = $('cinemaGenre'), cinemaDate = $('cinemaDate'), cinemaDesc = $('cinemaDesc');
  var cinemaStatusText = $('cinemaStatusText'), cinemaTrack = $('cinemaTrack');
  var cinemaTab = 'movie', cinemaIndex = 0, prevCinemaIndex = -1, cinemaFocus = 'shelf', cinemaTopIndex = 1;
  var cinemaFrontIndex = 0, cinemaFrontImage = '', cinemaRequestId = 0, cinemaHideTimer = 0;
  var cinemaCardsData = [], cinemaCardNodes = [], lastCinemaShelfSig = '', lastCinemaTopState = '';
  var cinemaDebounceTimer = 0;
  var homeCoverPool = (typeof window !== 'undefined' && window.ImagePool) ? window.ImagePool.create(8) : { acquire: function () {}, decode: function () { return Promise.resolve(null); }, has: function () { return false; }, pruneNonVisible: function () {} };
  var cinemaMediaPool = (typeof window !== 'undefined' && window.ImagePool) ? window.ImagePool.create(10) : { acquire: function () {}, decode: function () { return Promise.resolve(null); }, has: function () { return false; }, pruneNonVisible: function () {} };
  var preloadQueue = (typeof window !== 'undefined' && window.PreloadQueue) ? window.PreloadQueue.create() : { enqueue: function () {}, pause: function () {}, resume: function () {}, clear: function () {} };
  if (cinemaBgs[0]) cinemaBgs[0].decoding = 'async';
  if (cinemaBgs[1]) cinemaBgs[1].decoding = 'async';
  var FALLBACK_TRENDING = {
    movie: [
      { id: 'm1', title: '沙丘 2', originalTitle: 'Dune: Part Two (2024)', score: '★ 8.8', votes: '12.4k人评', releaseDate: '2024-03-01', genre: '科幻 · 冒险 · 剧情', overview: '保罗·厄崔迪携手契妮和弗雷曼人，对摧毁其家族的阴谋者展开残酷复仇。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' },
      { id: 'm2', title: '奥本海默', originalTitle: 'Oppenheimer (2023)', score: '★ 8.3', votes: '16.2k人评', releaseDate: '2023-07-21', genre: '传记 · 剧情 · 历史', overview: '聚焦罗伯特·奥本海默主导曼哈顿计划研发首枚核武器的历程。', backdrop: 'assets/peaks.jpg', poster: 'assets/peaks.jpg' },
      { id: 'm3', title: '蜘蛛侠：纵横宇宙', originalTitle: 'Spider-Man: Across the Spider-Verse (2023)', score: '★ 8.6', votes: '14.1k人评', releaseDate: '2023-06-02', genre: '动画 · 动作 · 奇幻', overview: '迈尔斯穿越多元宇宙，与蜘蛛格温和蜘蛛联盟共同面对前所未有的宿敌。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' },
      { id: 'm4', title: '异形：夺命舰', originalTitle: 'Alien: Romulus (2024)', score: '★ 7.9', votes: '8.5k人评', releaseDate: '2024-08-16', genre: '科幻 · 惊悚 · 恐怖', overview: '太空殖民者在探索废弃空间站时，意外唤醒了宇宙中最可怕的外星生命体。', backdrop: 'assets/peaks.jpg', poster: 'assets/peaks.jpg' },
      { id: 'm5', title: '周处除三害', originalTitle: 'The Pig, the Snake and the Pigeon (2023)', score: '★ 8.1', votes: '9.8k人评', releaseDate: '2023-10-06', genre: '动作 · 犯罪 · 剧情', overview: '通缉重犯陈桂林得知自己身患绝症后，决心查明并铲除排名前两位的罪犯。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' }
    ],
    tv: [
      { id: 't1', title: '人生切割术', originalTitle: 'Severance (2022)', score: '★ 8.7', votes: '11.2k人评', releaseDate: '2022-02-18', genre: '悬疑 · 科幻 · 惊悚', overview: '卢蒙公司员工通过手术将工作与非工作记忆彻底分割。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' },
      { id: 't2', title: '最后生还者', originalTitle: 'The Last of Us (2023)', score: '★ 8.8', votes: '18.6k人评', releaseDate: '2023-01-15', genre: '末日 · 剧情 · 动作', overview: '乔尔护送拥有免疫抗体的少女艾莉横跨沦陷残酷的美国废土。', backdrop: 'assets/peaks.jpg', poster: 'assets/peaks.jpg' },
      { id: 't3', title: '鬼灭之刃：柱训练篇', originalTitle: 'Demon Slayer: Hashira Training Arc (2024)', score: '★ 8.9', votes: '15.0k人评', releaseDate: '2024-05-12', genre: '动画 · 动作 · 热血', overview: '为迎战鬼舞辻无惨与即将爆发的终极决战，灶门炭治郎与九柱开启终极特训。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' },
      { id: 't4', title: '辐射', originalTitle: 'Fallout (2024)', score: '★ 8.4', votes: '13.7k人评', releaseDate: '2024-04-10', genre: '科幻 · 动作 · 冒险', overview: '核战两百年后，生活在豪华地下避难所的纯真居民被迫重返地表废土拯救父亲。', backdrop: 'assets/peaks.jpg', poster: 'assets/peaks.jpg' },
      { id: 't5', title: '三体', originalTitle: '3 Body Problem (2024)', score: '★ 7.5', votes: '10.9k人评', releaseDate: '2024-03-21', genre: '科幻 · 悬疑 · 剧情', overview: '面对违背现代物理定律的超自然异象，科学家们逐步揭开地外文明入侵危机。', backdrop: 'assets/valley.jpg', poster: 'assets/valley.jpg' }
    ]
  };
  var focusLine = null;
  var KEY = 'tvhome.tiles.v1';
  var computer = CONFIG.computerInput || 'com.webos.app.hdmi4';
  var vpnId = 'com.alcyone.vpn.singbox';
  var vpnInstalled = false;
  function isVpnId(id) { return id === 'com.alcyone.vpn.singbox' || id === 'com.alcyone.vpn'; }
  function hasVpn() { return vpnInstalled || !!catalog.filter(function (app) { return isVpnId(app.id); })[0]; }
  var defaults = ['com.biliwebos.app', 'youtube.leanback.v4', 'netflix', 'com.beb.plxnative', 'com.apple.appletv'];
  var cinemaFallbackIds = { 'org.xbmc.kodi': true, 'com.beb.plxnative': true, 'tv.plyn.app': true };
  var brands = {
    'com.biliwebos.app': { name: '哔哩哔哩', subtitle: '视频与番剧', icon: 'bilibili.svg', style: 'bili', accent: '#FB7299', glow: 'rgba(251, 114, 153, .18)', glowSoft: 'rgba(251, 114, 153, .05)' },
    'youtube.leanback.v4': { name: 'YouTube', icon: 'youtube.svg', style: 'youtube', accent: '#FF4E45', glow: 'rgba(255, 78, 69, .18)', glowSoft: 'rgba(255, 78, 69, .05)' },
    netflix: { name: 'Netflix', icon: 'netflix.svg', style: 'netflix', accent: '#E50914', glow: 'rgba(229, 9, 20, .18)', glowSoft: 'rgba(229, 9, 20, .05)' },
    'com.beb.plxnative': { name: 'PlxNative', subtitle: 'Plex 原生客户端', style: 'plx', accent: '#E5A00D', glow: 'rgba(229, 160, 13, .20)', glowSoft: 'rgba(229, 160, 13, .06)', pills: ['4K · HDR', '局域网串流', '按确认启动'] },
    'tv.plyn.app': { name: 'Plyn', subtitle: 'Plex 原生客户端', style: 'plx', accent: '#E5A00D', glow: 'rgba(229, 160, 13, .20)', glowSoft: 'rgba(229, 160, 13, .06)', pills: ['4K · HDR', '局域网串流', '按确认启动'] },
    'org.xbmc.kodi': { name: 'Kodi', subtitle: '本地与云盘家庭影院', style: 'kodi', accent: '#12B2E7', glow: 'rgba(18, 178, 231, .20)', glowSoft: 'rgba(18, 178, 231, .06)', pills: ['4K Remux', '杜比视界 · 7.1 软解', '按确认启动'] },
    'com.apple.appletv': { name: 'Apple TV', icon: 'appletv.svg', style: 'apple', accent: '#A8B3C2', glow: 'rgba(168, 179, 194, .16)', glowSoft: 'rgba(168, 179, 194, .05)' },
    amazon: { name: 'Prime Video', style: 'prime', accent: '#00A8E1', glow: 'rgba(0, 168, 225, .18)', glowSoft: 'rgba(0, 168, 225, .05)' },
    'com.alcyone.vpn.singbox': { name: 'Alcyone', subtitle: 'VPN', style: 'alcyone', accent: '#38BDF8', glow: 'rgba(56, 189, 248, .16)', glowSoft: 'rgba(56, 189, 248, .05)' },
    'org.webosbrew.hbchannel': { name: 'Homebrew', subtitle: 'webOS 自制应用商店', style: 'homebrew', accent: '#F97316', glow: 'rgba(249, 115, 22, .18)', glowSoft: 'rgba(249, 115, 22, .05)', pills: ['Homebrew Channel', '系统服务管理', '按确认启动'] },
    'spotify-beehive': { name: 'Spotify', subtitle: '音乐与播客', style: 'spotify', accent: '#1DB954', glow: 'rgba(29, 185, 84, .20)', glowSoft: 'rgba(29, 185, 84, .06)', pills: ['音乐与播客', '按确认启动'] },
    'twitch.adamffdev.v1': { name: 'Twitch', subtitle: '游戏与电竞直播', style: 'twitch', accent: '#9146FF', glow: 'rgba(145, 70, 255, .20)', glowSoft: 'rgba(145, 70, 255, .06)', pills: ['AdFree', '直播平台', '按确认启动'] },
    'com.webos.app.discovery': { name: 'Apps', subtitle: 'LG 官方应用商店', style: 'store', accent: '#4FAA6E', glow: 'rgba(79, 170, 110, .18)', glowSoft: 'rgba(79, 170, 110, .05)', pills: ['webOS 应用商店', '按确认启动'] },
    'com.webos.app.home': { name: '桌面', subtitle: 'LG 原厂主屏幕', style: 'generic', accent: '#94A3B8', glow: 'rgba(148, 163, 184, .16)', glowSoft: 'rgba(148, 163, 184, .05)', pills: ['原厂系统桌面', '长按 HOME 也可直达'] }
  };
  var contentHints = {
    'com.biliwebos.app': '正在读取公开热门',
    'youtube.leanback.v4': '正在读取 NASA 频道',
    netflix: '正在读取 Netflix 周榜',
    'com.apple.appletv': '正在读取 Apple TV 片单',
    amazon: '正在读取 Prime Video 片单'
  };
  var deviceKeys = ['default', 'pc', 'ps5', 'ps4', 'xbox', 'switch', 'media'];
  var devicePresets = {
    default: { name: '', badge: '', color: '' },
    pc: { name: '电脑', badge: 'PC', color: '#3B82F6' },
    ps5: { name: 'PS5', badge: 'PS5', color: '#123CA6' },
    ps4: { name: 'PS4', badge: 'PS4', color: '#173070' },
    xbox: { name: 'Xbox', badge: 'Xbox', color: '#107C10' },
    switch: { name: 'Switch', badge: 'Switch', color: '#C82131' },
    media: { name: '媒体中心', badge: 'MEDIA', color: '#5B6B5D' }
  };
  function cleanDevices(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    var out = {};
    Object.keys(value).forEach(function (id) {
      if (/^com\.webos\.app\.hdmi[1-4]$/.test(id) && deviceKeys.indexOf(value[id]) >= 0) out[id] = value[id];
    });
    return out;
  }
  function deviceInfo(id) {
    return devicePresets[state.devices && state.devices[id]] || devicePresets.default;
  }
  function sanitizeApps(value) {
    if (!Array.isArray(value)) return [];
    var seen = Object.create(null);
    return value.filter(function (app) {
      if (!app || typeof app.id !== 'string' || !/^[A-Za-z0-9_.-]+$/.test(app.id) || seen[app.id] || typeof app.title !== 'string') return false;
      seen[app.id] = true;
      return true;
    }).map(function (app) { return { id: app.id, title: app.title, icon: typeof app.icon === 'string' ? app.icon : '', iconColor: app.iconColor || '' }; });
  }
  var catalog = sanitizeApps(window.TV_APPS && TV_APPS.apps);
  var catalogMap = Object.create(null);
  var catalogHash = '';
  var lastCatalogJson = '';
  function rebuildCatalogIndex() {
    catalogMap = Object.create(null);
    for (var i = 0; i < catalog.length; i++) catalogMap[catalog[i].id] = catalog[i];
  }
  try {
    var cachedRaw = localStorage.getItem('tvhome.catalog');
    var cached = sanitizeApps(JSON.parse(cachedRaw));
    if (cached.length) { catalog = cached; lastCatalogJson = cachedRaw || ''; }
    catalogHash = localStorage.getItem('tvhome.catalog.hash') || '';
  } catch (error) {}
  rebuildCatalogIndex();
  var state = { theme: 'auto', wallpaper: 'ambient', apps: defaults.slice(), lastFocus: 'computer', devices: {} };
  var hasLocalState = false;
  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && ['auto', 'light', 'dark', 'oled'].indexOf(saved.theme) >= 0 && ['ambient', 'valley', 'peaks', 'plain'].indexOf(saved.wallpaper) >= 0 && Array.isArray(saved.apps)) {
      hasLocalState = true;
      state = { theme: saved.theme, wallpaper: saved.wallpaper, apps: saved.apps.filter(function (id, i, all) { return typeof id === 'string' && /^[A-Za-z0-9_.-]+$/.test(id) && all.indexOf(id) === i; }), lastFocus: saved.lastFocus || 'computer', devices: cleanDevices(saved.devices) };
    } else {
      var hidden = JSON.parse(localStorage.getItem('tvhome.hidden'));
      if (!Array.isArray(hidden)) hidden = CONFIG.hiddenApps || [];
      var legacy = JSON.parse(localStorage.getItem('tvhome.order'));
      if (legacy && Array.isArray(legacy.ids)) state.apps = legacy.ids.filter(function (id) { return hidden.indexOf(id) < 0; });
      else state.apps = defaults.filter(function (id) { return hidden.indexOf(id) < 0; });
    }
  } catch (error) {}
  var items = [], index = 0, prevListIndex = -1, zone = 'list', menuIndex = 0, offset = 0, topRightIndex = 0;
  var frontIndex = 0, frontImage = '', coverKey = '', pending = null, fadeTimer = 0, requestId = 0;
  var rowNodes = [], coverDebounceTimer = 0, preloadResumeTimer = 0, carouselTimer = 0, subIndex = 0;
  var COVER_FADE_MS = 600, COVER_DEBOUNCE_MS = 240, PRELOAD_RESUME_MS = 650;
  var lastAmbientKey = '';
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var dialogType = '', returnZone = 'list', loadingApps = false, lastLaunch = 0, toastTimer;
  var okDown = false, okTarget = null, orderDraft = null, movingId = null;
  var vpnRequest = 0, lastVpnRefreshAt = 0, vpnAutostart = null;
  var lastEffectiveTheme = '', lastAppliedWallpaper = '', lastThemeAria = '', lastClockTime = '', lastClockDate = '';
  document.body.classList.toggle('on-tv', TVDevice.available);

  function homeIds() { return state.apps.filter(function (id) { return !isVpnId(id) && !!installed(id); }); }
  function icon(file) { var img = document.createElement('img'); img.src = 'assets/' + file; img.alt = ''; return img; }
  function toast(text) { toastEl.textContent = text; toastEl.classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('visible'); }, 2400); }
  function commit(changes) {
    var next = { theme: state.theme, wallpaper: state.wallpaper, apps: state.apps.slice(), lastFocus: state.lastFocus, devices: state.devices || {} };
    Object.keys(changes).forEach(function (key) { next[key] = changes[key]; });
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch (error) { toast('保存失败，已保留原来的设置'); return false; }
    state = next;
    if (window.TVDevice && TVDevice.saveState) TVDevice.saveState(state);
    return true;
  }
  function adoptState(saved) {
    if (!saved || ['auto', 'light', 'dark', 'oled'].indexOf(saved.theme) < 0 ||
        ['ambient', 'valley', 'peaks', 'plain'].indexOf(saved.wallpaper) < 0 || !Array.isArray(saved.apps)) return;
    var apps = saved.apps.filter(function (id, i, all) {
      return typeof id === 'string' && /^[A-Za-z0-9_.-]+$/.test(id) && all.indexOf(id) === i;
    });
    state = { theme: saved.theme, wallpaper: saved.wallpaper, apps: apps,
      lastFocus: typeof saved.lastFocus === 'string' ? saved.lastFocus : 'computer', devices: cleanDevices(saved.devices) };
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) {}
    hasLocalState = true;
    appearance(); renderList(state.lastFocus);
  }
  function installed(id) { return catalogMap[id]; }
  function appInfo(id) {
    var app = installed(id), brand = brands[id] || {};
    return { id: id, name: brand.name || (app && app.title) || id, subtitle: id === 'youtube.leanback.v4' && app && /adfree/i.test(app.title) ? 'AdFree' : brand.subtitle || '', icon: brand.icon, installedIcon: app && app.icon, style: brand.style || 'generic' };
  }
  function fit() {
    var reserve = TVDevice.available ? 0 : 30;
    var scale = Math.min(window.innerWidth / 1920, (window.innerHeight - reserve) / 1080);
    scene.style.transform = 'scale(' + scale + ')';
    scene.style.left = ((window.innerWidth - 1920 * scale) / 2) + 'px';
    scene.style.top = ((window.innerHeight - reserve - 1080 * scale) / 2) + 'px';
  }
  function appearance() {
    var effective = FrameTheme.resolve(state.theme, new Date().getHours(), currentWeather);
    if (effective !== lastEffectiveTheme) {
      lastEffectiveTheme = effective;
      scene.dataset.theme = effective;
    }
    if (state.wallpaper !== lastAppliedWallpaper) {
      lastAppliedWallpaper = state.wallpaper;
      scene.dataset.wallpaper = state.wallpaper;
    }
    var darkLike = effective === 'dark' || effective === 'oled';
    var nextAria = (darkLike ? '切换浅色主题' : '切换深色主题') + (state.theme === 'auto' ? '，当前按时间与日落自动切换' : '');
    if (nextAria !== lastThemeAria && themeBtnEl) {
      lastThemeAria = nextAria;
      themeBtnEl.setAttribute('aria-label', nextAria);
    }
  }
  function updateWeatherUI(data) {
    if (!data) return;
    currentWeather = data;
    if (weatherIconEl && data.icon && weatherIconEl.textContent !== data.icon) weatherIconEl.textContent = data.icon;
    var tempText = typeof data.temp === 'number' ? (data.temp + '°') : '';
    if (weatherTempEl && tempText && weatherTempEl.textContent !== tempText) weatherTempEl.textContent = tempText;
    if (weatherDescEl && data.text && weatherDescEl.textContent !== data.text) weatherDescEl.textContent = data.text;
    appearance();
  }
  function refreshWeather(force) {
    if (!window.TVWeather) return;
    TVWeather.fetchWeather({ force: !!force }, function (err, data) {
      if (!err && data) updateWeatherUI(data);
    });
  }
  function clock() {
    var now = new Date(), h = now.getHours();
    var time = ('0' + h).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
    var date = (now.getMonth() + 1) + '月' + now.getDate() + '日，星期' + '日一二三四五六'.charAt(now.getDay());
    if (time !== lastClockTime) { lastClockTime = time; clockEl.textContent = time; }
    if (date !== lastClockDate) { lastClockDate = date; dateEl.textContent = date; }
    appearance();
  }

  function wallpaperSrc() { return state.wallpaper === 'peaks' ? 'assets/peaks.jpg' : 'assets/valley.jpg'; }
  function homeItems() {
    var preset = deviceInfo(computer);
    var computerName = preset.name || '电脑';
    var list = [{
      id: computer, name: computerName, meta: 'HDMI 4',
      icon: preset.badge ? '' : 'device-desktop.svg',
      badge: preset.badge, badgeColor: preset.color,
      style: 'computer', desc: preset.name ? '切换到 ' + preset.name + ' 输入源' : '切换到电脑输入源',
      fallback: wallpaperSrc()
    }];
    homeIds().forEach(function (id) {
      var info = appInfo(id);
      list.push({ id: id, name: info.name, meta: info.subtitle, icon: info.icon, installedIcon: info.installedIcon, style: info.style, subtitle: info.subtitle, desc: '打开应用', fallback: wallpaperSrc() });
    });
    return list;
  }
  function renderList(preferredId) {
    PublicContent.setApps(catalog);
    var wanted = preferredId || (items[index] && items[index].id) || state.lastFocus || computer;
    items = homeItems();
    var next = 0, found = false;
    for (var k = 0; k < items.length; k++) { if (items[k].id === wanted) { next = k; found = true; break; } }
    index = found ? next : 0;
    prevListIndex = -1;
    track.innerHTML = '';
    var frag = document.createDocumentFragment();
    rowNodes = new Array(items.length);
    items.forEach(function (app, i) {
      var row = document.createElement('button');
      row.type = 'button'; row.className = 'row'; row.dataset.index = String(i); row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      row.setAttribute('aria-label', (app.id === computer ? '电脑，切换到 HDMI 4' : '打开 ' + app.name));
      if (app.badge) {
        var deviceMark = document.createElement('span'); deviceMark.className = 'mark device-mark';
        deviceMark.textContent = app.badge;
        if (app.badgeColor) deviceMark.style.color = app.badgeColor;
        row.appendChild(deviceMark);
      } else if (app.icon) {
        var iconBox = document.createElement('span');
        iconBox.className = 'icon' + (app.style && ['bili', 'youtube', 'netflix'].indexOf(app.style) >= 0 ? ' icon--' + app.style : '');
        var image = document.createElement('img'); image.src = 'assets/' + app.icon; image.alt = ''; iconBox.appendChild(image); row.appendChild(iconBox);
      } else if (app.installedIcon) {
        var installedBox = document.createElement('span'); installedBox.className = 'icon installed';
        var installedImage = document.createElement('img'); installedImage.src = app.installedIcon; installedImage.alt = ''; installedBox.appendChild(installedImage); row.appendChild(installedBox);
      } else {
        var mark = document.createElement('span'); mark.className = 'mark';
        mark.textContent = app.style === 'prime' ? 'P' : app.name.charAt(0); row.appendChild(mark);
      }
      var name = document.createElement('span'); name.className = 'name'; name.textContent = app.name; row.appendChild(name);
      if (app.meta) { var meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = app.meta; row.appendChild(meta); }
      row.addEventListener('click', function () { if (index === i) launch(items[i].id); else setIndex(i); });
      frag.appendChild(row);
      rowNodes[i] = row;
    });
    focusLine = document.createElement('div'); focusLine.className = 'focus-line'; focusLine.setAttribute('aria-hidden', 'true'); frag.appendChild(focusLine);
    track.appendChild(frag);
    updateList(); updateCover(); updateZones();
  }
  function rows() { return rowNodes.length ? rowNodes : Array.prototype.slice.call(track.querySelectorAll('.row')); }
  function setIndex(next) {
    var clamped = Math.max(0, Math.min(items.length - 1, next));
    if (clamped === index && zone === 'list') return;
    index = clamped;
    var zoneChanged = zone !== 'list';
    zone = 'list';
    updateList();
    if (zoneChanged) updateZones();
    clearTimeout(coverDebounceTimer);
    clearTimeout(preloadResumeTimer);
    resetCarousel();
    preloadQueue.pause();
    coverDebounceTimer = setTimeout(function () {
      updateCoverImmediate();
    }, COVER_DEBOUNCE_MS);
    preloadResumeTimer = setTimeout(function () {
      preloadQueue.resume();
    }, PRELOAD_RESUME_MS);
  }
  function updateList() {
    offset = Math.max(0, Math.min(index - 3, items.length - 6));
    track.style.transform = 'translate3d(0, ' + (-offset * 100) + 'px, 0)';
    if (focusLine) focusLine.style.transform = 'translate3d(0, ' + (index * 100) + 'px, 0)';
    var list = rows();
    if (prevListIndex >= 0 && prevListIndex < list.length && prevListIndex !== index) {
      list[prevListIndex].classList.remove('focus');
      list[prevListIndex].setAttribute('aria-selected', 'false');
    }
    if (index >= 0 && index < list.length) {
      list[index].classList.add('focus');
      list[index].setAttribute('aria-selected', 'true');
    }
    prevListIndex = index;
  }
  function updateZones() {
    var inMenu = zone === 'menu' || zone === 'panel';
    menuEl.classList.toggle('focus', inMenu);
    panelEl.hidden = zone !== 'panel';
    for (var i = 0; i < panelButtons.length; i++) {
      panelButtons[i].classList.toggle('focus', zone === 'panel' && i === menuIndex);
    }
    if (trendingBtnEl) trendingBtnEl.classList.toggle('focus', zone === 'top-right' && topRightIndex === 0);
    if (weatherEl) weatherEl.classList.toggle('focus', zone === 'top-right' && topRightIndex === 1);
    if (themeBtnEl) themeBtnEl.classList.toggle('focus', zone === 'top-right' && topRightIndex === 2);
  }
  function openPanel() { zone = 'panel'; menuIndex = 0; updateZones(); refreshVpn(false); }
  function closePanel() { zone = 'menu'; updateZones(); }
  function act(action) {
    zone = 'menu'; updateZones();
    if (action === 'all') { openDialog('all'); refreshApps(false); }
    else if (action === 'trending') openCinema();
    else if (action === 'inputs') openDialog('inputs');
    else if (action === 'settings') openDialog('settings');
    else if (action === 'clean-ram') {
      zone = 'list'; updateZones();
      toast('正在清理系统缓存…');
      TVDevice.cleanRam(function (res) {
        if (!res || !res.returnValue) {
          toast(res && res.errorText ? res.errorText : '清理失败');
          return;
        }
        if (res.freedMb > 0) {
          toast('已释放 ' + res.freedMb + ' MiB 内存 · 可用 ' + res.afterMb + ' MiB');
        } else {
          toast('内存状态良好 · 当前可用 ' + res.afterMb + ' MiB');
        }
      });
    }
    else if (action === 'network') {
      if (hasVpn()) launch(vpnId); else launch('com.palm.app.settings', { target: 'network' });
      zone = 'list'; updateZones();
    }
  }

  function cinemaKeepUrls() {
    var keep = [];
    if (cinemaFrontImage) keep.push(cinemaFrontImage);
    var deltas = [0, -1, 1, 2];
    for (var i = 0; i < deltas.length; i++) {
      var it = cinemaCardsData[cinemaIndex + deltas[i]];
      if (!it) continue;
      if (it.backdrop) keep.push(it.backdrop);
      if (it.poster) keep.push(it.poster);
    }
    return keep;
  }

  function setCinemaBackdrop(src, skipAnimation) {
    if (!src) return;
    if (src === cinemaFrontImage && cinemaLayers[cinemaFrontIndex].classList.contains('is-visible')) return;

    var reqId = ++cinemaRequestId;
    var nextIndex = 1 - cinemaFrontIndex;
    var nextLayer = cinemaLayers[nextIndex];
    var nextBg = cinemaBgs[nextIndex];
    var prevLayer = cinemaLayers[cinemaFrontIndex];

    function applyFade() {
      if (reqId !== cinemaRequestId || zone !== 'cinema') return;
      if (nextBg.getAttribute('src') !== src) nextBg.src = src;
      nextLayer.classList.add('is-visible');
      prevLayer.classList.remove('is-visible');
      cinemaFrontIndex = nextIndex;
      cinemaFrontImage = src;
      cinemaMediaPool.pruneNonVisible(cinemaKeepUrls());
    }

    if (skipAnimation) {
      cinemaMediaPool.acquire(src);
      applyFade();
    } else if (typeof cinemaMediaPool.decode === 'function') {
      cinemaMediaPool.decode(src).then(applyFade, applyFade);
    } else {
      var img = cinemaMediaPool.acquire(src);
      if (img && img.decode) img.decode().then(applyFade).catch(applyFade);
      else applyFade();
    }
  }

  function updateCinemaTopFocus() {
    var topState = cinemaFocus + '|' + cinemaTopIndex + '|' + cinemaTab;
    if (topState === lastCinemaTopState) return;
    lastCinemaTopState = topState;
    cinemaBackBtn.classList.toggle('focus', cinemaFocus === 'top' && cinemaTopIndex === 0);
    cinemaTabMovie.classList.toggle('focus', cinemaFocus === 'top' && cinemaTopIndex === 1);
    cinemaTabTv.classList.toggle('focus', cinemaFocus === 'top' && cinemaTopIndex === 2);
    cinemaTabMovie.classList.toggle('active', cinemaTab === 'movie');
    cinemaTabTv.classList.toggle('active', cinemaTab === 'tv');
    cinemaTabMovie.setAttribute('aria-selected', String(cinemaTab === 'movie'));
    cinemaTabTv.setAttribute('aria-selected', String(cinemaTab === 'tv'));
  }

  function preloadCinemaMedia() {
    if (!cinemaCardsData || !cinemaCardsData.length) return;
    var deltas = [1, -1, 2];
    for (var i = 0; i < deltas.length; i++) {
      var it = cinemaCardsData[cinemaIndex + deltas[i]];
      if (!it) continue;
      if (it.backdrop && !cinemaMediaPool.has(it.backdrop)) {
        preloadQueue.enqueue(it.backdrop, cinemaMediaPool);
      }
      if (it.poster && !cinemaMediaPool.has(it.poster)) {
        preloadQueue.enqueue(it.poster, cinemaMediaPool);
      }
    }
  }

  function updateCinemaStageContent(skipAnimation) {
    var item = cinemaCardsData[cinemaIndex];
    if (!item) return;
    cinemaTitle.textContent = item.title;
    cinemaOrigin.textContent = item.originalTitle ? '原名：' + item.originalTitle : '';
    cinemaScore.textContent = item.score + (item.votes ? ' (' + item.votes + ')' : '');
    cinemaGenre.textContent = item.genre || '影视档案';
    cinemaDate.textContent = item.releaseDate || '';
    cinemaDesc.textContent = item.overview || '暂无剧情简介。';
    setCinemaBackdrop(item.backdrop, skipAnimation);
    preloadCinemaMedia();
  }

  function setCinemaIndex(next, skipAnimation) {
    if (!cinemaCardsData.length) return;
    cinemaIndex = Math.max(0, Math.min(cinemaCardsData.length - 1, next));

    // Centered windowing calculation:
    // Viewport width 1728px, 140px width + 24px gap = 164px per item
    var slotWidth = 164;
    var visibleSlots = Math.floor(1728 / slotWidth);
    var maxOffset = Math.max(0, cinemaCardsData.length - visibleSlots);
    var targetOffset = Math.max(0, Math.min(cinemaIndex - 2, maxOffset));
    var targetX = -(targetOffset * slotWidth);

    cinemaTrack.style.transform = 'translate3d(' + targetX + 'px, 0, 0)';

    if (prevCinemaIndex >= 0 && prevCinemaIndex < cinemaCardNodes.length && prevCinemaIndex !== cinemaIndex) {
      cinemaCardNodes[prevCinemaIndex].classList.remove('focus');
      cinemaCardNodes[prevCinemaIndex].setAttribute('aria-selected', 'false');
    }
    if (cinemaIndex >= 0 && cinemaIndex < cinemaCardNodes.length) {
      cinemaCardNodes[cinemaIndex].classList.toggle('focus', cinemaFocus === 'shelf');
      cinemaCardNodes[cinemaIndex].setAttribute('aria-selected', 'true');
    }
    prevCinemaIndex = cinemaIndex;

    if (cinemaFocus === 'shelf') updateCinemaTopFocus();

    clearTimeout(cinemaDebounceTimer);
    preloadQueue.pause();
    if (skipAnimation) {
      updateCinemaStageContent(true);
      preloadQueue.resume();
    } else {
      cinemaDebounceTimer = setTimeout(function () {
        updateCinemaStageContent(false);
        preloadQueue.resume();
      }, 200);
    }
  }

  function renderCinemaShelf(skipAnimation) {
    var feed = window.PublicContent ? PublicContent.trending(cinemaTab) : { items: [], status: 'unavailable' };
    var nextData = (feed.items && feed.items.length) ? feed.items : (FALLBACK_TRENDING[cinemaTab] || []);
    if (feed.status === 'live') cinemaStatusText.textContent = 'TMDB 周趋势 · 电视离线缓存';
    else if (feed.status === 'cached') cinemaStatusText.textContent = 'TMDB 周趋势 · 缓存副本';
    else if (feed.status === 'unconfigured') cinemaStatusText.textContent = '未配置 TMDB · 显示精选离线片单';
    else cinemaStatusText.textContent = '周趋势精选 · 电视离线缓存';

    var sigParts = [cinemaTab, String(nextData.length)];
    for (var s = 0; s < nextData.length; s++) {
      sigParts.push(nextData[s].id + '|' + nextData[s].poster + '|' + nextData[s].backdrop);
    }
    var nextSig = sigParts.join(',');
    cinemaCardsData = nextData;
    if (nextSig === lastCinemaShelfSig && cinemaCardNodes.length === cinemaCardsData.length) {
      if (skipAnimation) setCinemaIndex(cinemaIndex, true);
      return;
    }
    lastCinemaShelfSig = nextSig;
    prevCinemaIndex = -1;

    cinemaTrack.innerHTML = '';
    cinemaCardNodes = new Array(cinemaCardsData.length);
    var frag = document.createDocumentFragment();
    cinemaCardsData.forEach(function (item, i) {
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'cinema-card';
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', 'false');
      card.setAttribute('aria-label', item.title + '，' + item.score);
      var img = document.createElement('img');
      img.src = item.poster;
      img.decoding = 'async';
      img.alt = item.title;
      card.appendChild(img);
      card.addEventListener('click', function () {
        cinemaFocus = 'shelf';
        setCinemaIndex(i);
      });
      frag.appendChild(card);
      cinemaCardNodes[i] = card;
    });
    cinemaTrack.appendChild(frag);
    preloadCinemaMedia();
    setCinemaIndex(cinemaIndex, skipAnimation);
  }

  function switchCinemaTab(tab) {
    if (cinemaTab === tab) return;
    cinemaTab = tab;
    cinemaIndex = 0;
    renderCinemaShelf(true);
    updateCinemaTopFocus();
  }

  function openCinema() {
    clearTimeout(cinemaHideTimer);
    clearTimeout(carouselTimer);
    zone = 'cinema';
    cinemaFocus = 'shelf';
    cinemaTopIndex = cinemaTab === 'movie' ? 1 : 2;
    lastCinemaTopState = '';
    scene.dataset.cinemaOpen = 'true';
    cinemaView.hidden = false;
    renderCinemaShelf(true);
    updateZones();
    requestAnimationFrame(function () {
      cinemaView.classList.add('is-visible');
    });
  }

  function closeCinema() {
    clearTimeout(cinemaDebounceTimer);
    clearTimeout(cinemaHideTimer);
    cinemaRequestId++;
    preloadQueue.clear();
    cinemaMediaPool.pruneNonVisible([]);
    cinemaFrontImage = '';
    delete scene.dataset.cinemaOpen;
    cinemaView.classList.remove('is-visible');
    cinemaHideTimer = setTimeout(function () {
      if (zone !== 'cinema') {
        cinemaView.hidden = true;
        if (cinemaBgs[0]) cinemaBgs[0].removeAttribute('src');
        if (cinemaBgs[1]) cinemaBgs[1].removeAttribute('src');
      }
    }, 280);
    zone = 'top-right';
    topRightIndex = 0;
    updateZones();
    scheduleCarousel();
  }

  cinemaBackBtn.onclick = closeCinema;
  cinemaTabMovie.onclick = function () { switchCinemaTab('movie'); };
  cinemaTabTv.onclick = function () { switchCinemaTab('tv'); };

  function contentItemsFor(app) {
    if (!app || !window.PublicContent) return [];
    var list = PublicContent.items(app.id);
    if (list && list.length) return list;
    if (cinemaFallbackIds[app.id] && typeof PublicContent.trending === 'function') {
      var trend = PublicContent.trending('movie');
      if (trend && Array.isArray(trend.items) && trend.items.length) {
        return trend.items.filter(function (m) { return m && m.backdrop; }).map(function (m) {
          var meta = [m.score, m.genre].filter(Boolean).join(' · ');
          return {
            image: m.backdrop,
            title: m.title,
            subtitle: app.name + ' · TMDB 本周热门',
            description: meta ? (meta + (m.overview ? ' · ' + m.overview : '')) : (m.overview || '')
          };
        });
      }
    }
    return [];
  }
  function contentFor(app, itemOffset) {
    var list = contentItemsFor(app);
    if (!list || !list.length) return null;
    var idx = (itemOffset != null ? itemOffset : subIndex) % list.length;
    return list[idx];
  }
  function useAmbientForEmpty() {
    return state.wallpaper === 'ambient' || state.wallpaper === 'plain' || scene.dataset.theme === 'oled';
  }
  function hexToRgba(hex, alpha) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return '';
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }
  function renderAmbientStage(app) {
    if (!ambientStageEl) return;
    var brand = brands[app.id] || {};
    var nextKey = app.id + '|' + (app.name || '') + '|' + (app.meta || '') + '|' + (app.badge || '') + '|' + (app.installedIcon ? '1' : '0');
    if (nextKey === lastAmbientKey) return;
    lastAmbientKey = nextKey;
    var accent = brand.accent || app.badgeColor || '#7AA2F7';
    var glow = brand.glow || hexToRgba(accent, 0.18) || 'rgba(122, 162, 247, .18)';
    var glowSoft = brand.glowSoft || hexToRgba(accent, 0.05) || 'rgba(122, 162, 247, .05)';
    ambientStageEl.style.setProperty('--stage-accent', accent);
    ambientStageEl.style.setProperty('--stage-glow', glow);
    ambientStageEl.style.setProperty('--stage-glow-soft', glowSoft);
    if (ambientEmblemEl) {
      ambientEmblemEl.innerHTML = '';
      ambientEmblemEl.classList.toggle('has-installed', !app.icon && !!app.installedIcon && !app.badge);
      if (app.badge) {
        ambientEmblemEl.textContent = app.badge;
      } else if (app.icon) {
        ambientEmblemEl.appendChild(icon(app.icon));
      } else if (app.installedIcon) {
        var img = document.createElement('img');
        img.src = app.installedIcon;
        img.alt = '';
        ambientEmblemEl.appendChild(img);
      } else {
        ambientEmblemEl.textContent = (app.name || '?').slice(0, 2).toUpperCase();
      }
    }
    if (ambientKickerEl) {
      ambientKickerEl.textContent = app.id === computer ? (app.meta || 'HDMI 4') + ' · 物理输入源' : (brand.subtitle || app.meta || '已安装应用');
    }
    if (ambientTitleEl) ambientTitleEl.textContent = app.name || '';
    if (ambientDescEl) {
      ambientDescEl.textContent = app.id === computer
        ? (app.desc || '切换到电脑输入源')
        : (contentHints[app.id] || brand.subtitle || '按确认键打开应用');
    }
    if (ambientPillsEl) {
      ambientPillsEl.innerHTML = '';
      var pills = app.id === computer
        ? [app.meta || 'HDMI 4', app.badge ? (app.badge + ' 设备') : '外部信号', '按确认切换']
        : (Array.isArray(brand.pills) && brand.pills.length ? brand.pills : [app.meta || 'webOS 应用', '按确认启动']);
      for (var p = 0; p < pills.length; p++) {
        if (!pills[p]) continue;
        var pill = document.createElement('span');
        pill.className = 'ambient-pill';
        pill.textContent = pills[p];
        ambientPillsEl.appendChild(pill);
      }
    }
  }
  function coverState() {
    var app = items[index] || { id: computer, name: '电脑', meta: 'HDMI 4', fallback: wallpaperSrc(), desc: '切换到电脑输入源' };
    var item = contentFor(app);
    var isAmbient = !item && useAmbientForEmpty();
    var src = item && item.image ? item.image : (isAmbient ? '' : (app.fallback || wallpaperSrc()));
    var title = item ? item.title : app.name + (app.meta ? ' · ' + app.meta : '');
    var text;
    if (item) text = item.description || item.subtitle || '';
    else if (app.id === computer) text = '切换到电脑输入源';
    else text = contentHints[app.id] || app.subtitle || '打开应用';
    return { app: app, item: item, isAmbient: isAmbient, src: src, title: title, text: text };
  }
  function setCaption(title, text) {
    if (captionTitle.textContent === title && captionText.textContent === text) return;
    captionTitle.textContent = title; captionText.textContent = text;
  }
  var preloadScheduled = false;
  function schedulePreload() {
    if (preloadScheduled) return;
    preloadScheduled = true;
    setTimeout(function () {
      preloadScheduled = false;
      preloadCovers();
    }, 800);
  }
  function preloadCovers() {
    var targets = [];
    [-1, 1, 2].forEach(function (delta) {
      var app = items[index + delta];
      if (app) targets.push(app);
    });
    targets.forEach(function (app) {
      var item = contentFor(app, 0);
      if (!item || !item.image) return;
      if (homeCoverPool.has(item.image)) return;
      preloadQueue.enqueue(item.image, homeCoverPool);
    });
  }
  function resetCarousel() {
    clearTimeout(carouselTimer); carouselTimer = 0; subIndex = 0;
    scheduleCarousel();
  }
  function scheduleCarousel() {
    clearTimeout(carouselTimer);
    if (document.hidden || !overlay.hidden || zone !== 'list') return;
    var app = items[index];
    var list = contentItemsFor(app);
    if (!list || list.length <= 1) return;
    carouselTimer = setTimeout(function () {
      if (document.hidden || !overlay.hidden || zone !== 'list') return;
      subIndex = (subIndex + 1) % list.length;
      updateCoverImmediate();
      scheduleCarousel();
    }, 10000);
  }
  function updateCover() {
    clearTimeout(coverDebounceTimer);
    updateCoverImmediate();
    scheduleCarousel();
  }
  function updateCoverImmediate() {
    schedulePreload();
    var next = coverState();
    var key = next.app.id + '|' + (next.isAmbient ? 'ambient' : next.src) + '|' + next.title + '|' + next.text;
    if (key === coverKey) return;
    coverKey = key;
    goTo(next);
  }
  function homeKeepUrls() {
    var keep = [];
    if (frontImage) keep.push(frontImage);
    if (pending && pending.image) keep.push(pending.image);
    var deltas = [-1, 1, 2];
    for (var i = 0; i < deltas.length; i++) {
      var app = items[index + deltas[i]];
      if (!app) continue;
      var item = contentFor(app, 0);
      if (item && item.image) keep.push(item.image);
    }
    return keep;
  }
  function finishFade() {
    if (!pending) return;
    clearTimeout(fadeTimer); fadeTimer = 0;
    var incoming = layers[pending.index], outgoing = layers[frontIndex];
    incoming.style.transition = 'none'; incoming.style.opacity = '1';
    outgoing.style.transition = 'none'; outgoing.style.opacity = '0';
    outgoing.classList.remove('is-visible');
    requestAnimationFrame(function () {
      incoming.style.transition = ''; outgoing.style.transition = '';
      incoming.style.opacity = ''; outgoing.style.opacity = '';
      frontIndex = pending.index; frontImage = pending.image; pending = null;
      homeCoverPool.pruneNonVisible(homeKeepUrls());
    });
  }
  function markMedia(layer, card, sourceImg) {
    var w = (sourceImg && sourceImg.naturalWidth) || card.naturalWidth || 16;
    var h = (sourceImg && sourceImg.naturalHeight) || card.naturalHeight || 9;
    var portrait = h > w;
    layer.classList.toggle('is-portrait', portrait);
    layer.classList.toggle('is-landscape', !portrait);
    document.body.dataset.media = portrait ? 'portrait' : 'landscape';
    card.style.setProperty('--media-aspect', w + ' / ' + h);
    return portrait;
  }
  function loadMedia(layerIndex, cover, id, done) {
    var bg = backgrounds[layerIndex], card = cards[layerIndex], finished = false;
    bg.decoding = 'async'; card.decoding = 'async';
    var scheme = document.body.dataset.scheme || 'hero';

    function applyReady(src, imgRef) {
      if (finished || id !== requestId) return;
      finished = true;
      var portrait = imgRef && imgRef.naturalHeight > imgRef.naturalWidth;
      var needsCard = portrait || scheme !== 'hero';
      if (bg.getAttribute('src') !== src) bg.src = src;
      if (needsCard) {
        if (card.getAttribute('src') !== src) card.src = src;
      } else if (card.hasAttribute('src')) {
        card.removeAttribute('src');
      }
      done(card, imgRef);
    }

    function loadUrl(src, allowFallback) {
      var onDecoded = function (imgRef) {
        if (finished || id !== requestId) return;
        if (imgRef && imgRef.naturalWidth > 0) {
          applyReady(src, imgRef);
          return;
        }
        if (allowFallback) {
          var fallback = cover.app.fallback || 'assets/valley.jpg';
          if (fallback !== src) {
            loadUrl(fallback, false);
            return;
          }
        }
        applyReady(src, imgRef || bg);
      };
      if (typeof homeCoverPool.decode === 'function') {
        homeCoverPool.decode(src).then(onDecoded, function () { onDecoded(null); });
      } else {
        var img = homeCoverPool.acquire(src) || new Image();
        if (img.complete && img.naturalWidth) onDecoded(img);
        else { img.onload = function () { onDecoded(img); }; img.onerror = function () { onDecoded(null); }; }
      }
    }

    loadUrl(cover.src, true);
  }
  function startFade(cover) {
    setCaption(cover.title, cover.text);
    var id = ++requestId, incomingIndex = 1 - frontIndex, incoming = layers[incomingIndex];
    loadMedia(incomingIndex, cover, id, function (card, imgRef) {
      if (id !== requestId) return;
      markMedia(incoming, card, imgRef);
      incoming.style.transition = 'none'; incoming.style.opacity = '0';
      incoming.classList.remove('is-visible'); incoming.style.zIndex = '2';
      layers[frontIndex].style.zIndex = '1';
      requestAnimationFrame(function () {
        if (id !== requestId) return;
        incoming.style.transition = ''; incoming.style.opacity = '';
        pending = { index: incomingIndex, image: cover.src, state: cover };
        incoming.classList.add('is-visible');
        fadeTimer = setTimeout(finishFade, motionQuery && motionQuery.matches ? 0 : COVER_FADE_MS + 40);
      });
    });
  }
  function retargetFade(cover) {
    var incomingIndex = pending.index, incoming = layers[incomingIndex];
    setCaption(cover.title, cover.text);
    pending.image = cover.src; pending.state = cover;
    var id = ++requestId;
    loadMedia(incomingIndex, cover, id, function (card, imgRef) { if (id !== requestId) return; markMedia(incoming, card, imgRef); });
  }
  function goTo(cover) {
    if (cover.isAmbient) {
      clearTimeout(fadeTimer); fadeTimer = 0;
      pending = null; ++requestId;
      renderAmbientStage(cover.app);
      scene.dataset.stage = 'ambient';
      return;
    }
    delete scene.dataset.stage;
    if (pending) {
      if (cover.src === pending.image) { setCaption(cover.title, cover.text); return; }
      if (cover.src === frontImage) {
        clearTimeout(fadeTimer); fadeTimer = 0;
        layers[pending.index].classList.remove('is-visible');
        pending = null; ++requestId;
        document.body.dataset.media = layers[frontIndex].classList.contains('is-portrait') ? 'portrait' : 'landscape';
        setCaption(cover.title, cover.text); return;
      }
      retargetFade(cover); return;
    }
    if (cover.src === frontImage) {
      ++requestId;
      document.body.dataset.media = layers[frontIndex].classList.contains('is-portrait') ? 'portrait' : 'landscape';
      setCaption(cover.title, cover.text); return;
    }
    startFade(cover);
  }

  function focusables() {
    if (overlay.hidden) return [];
    var buttons = overlay.querySelectorAll('button:not([disabled])');
    var out = [];
    for (var i = 0; i < buttons.length; i++) {
      var r = buttons[i].getBoundingClientRect();
      if (r.width > 0 || r.height > 0) out.push(buttons[i]);
    }
    return out;
  }
  function focusKey(key) {
    var list = focusables();
    var target = null;
    if (key) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].dataset.key === key) { target = list[i]; break; }
      }
    }
    if (!target) target = body.querySelector('button') || closeBtnEl;
    if (target) target.focus({ preventScroll: true });
  }
  function keepPanelFocusVisible(target) {
    if (overlay.hidden || !panel.contains(target)) return;
    var a = target.getBoundingClientRect(), b = panel.getBoundingClientRect();
    if (!panel.offsetWidth) return;
    var scale = b.width / panel.offsetWidth;
    if (!scale) return;
    if (a.top < b.top + 24 * scale) panel.scrollTop += (a.top - b.top) / scale - 24;
    else if (a.bottom > b.bottom - 24 * scale) panel.scrollTop += (a.bottom - b.bottom) / scale + 24;
  }
  function moveFocus(key) {
    if (overlay.hidden) return;
    var buttons = overlay.querySelectorAll('button:not([disabled])');
    var current = document.activeElement, currentRect = null;
    var itemsRects = [];
    for (var i = 0; i < buttons.length; i++) {
      var el = buttons[i], rect = el.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) continue;
      if (el === current) currentRect = rect;
      else itemsRects.push({ el: el, rect: rect });
    }
    if (!currentRect) { focusKey(); return; }
    var a = currentRect, ax = (a.left + a.right) / 2, ay = (a.top + a.bottom) / 2, best = null, score = Infinity;
    var horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    for (var j = 0; j < itemsRects.length; j++) {
      var b = itemsRects[j].rect;
      var dx = (b.left + b.right) / 2 - ax, dy = (b.top + b.bottom) / 2 - ay;
      var ahead = key === 'ArrowRight' ? dx : key === 'ArrowLeft' ? -dx : key === 'ArrowDown' ? dy : -dy;
      if (ahead <= 2) continue;
      var overlap = horizontal ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
      var gap = key === 'ArrowRight' ? b.left - a.right : key === 'ArrowLeft' ? a.left - b.right : key === 'ArrowDown' ? b.top - a.bottom : a.top - b.bottom;
      var value = Math.max(0, gap) + Math.abs(horizontal ? dy : dx) * 1.4 + (overlap > 0 ? 0 : 500);
      if (!best || value < score - 1) { score = value; best = itemsRects[j].el; }
    }
    if (best) { best.focus({ preventScroll: true }); keepPanelFocusVisible(best); }
  }
  function resetKeys() { okDown = false; okTarget = null; }
  function pruneRemovedApps() {
    if (!catalog.length) return false;
    var pruned = state.apps.filter(function (id) { return !isVpnId(id) && !!installed(id); });
    if (pruned.length === state.apps.length) return false;
    return commit({ apps: pruned });
  }
  function refreshApps(notify) {
    if (!TVDevice.available) { if (notify) toast('浏览器使用本地应用快照，请在电视上刷新'); return; }
    if (loadingApps) return;
    loadingApps = true;
    TVDevice.listApps(function (result) {
      loadingApps = false;
      if (!result || !result.returnValue) { if (notify) toast('刷新失败，保留原有列表'); return; }
      if (result.vpnInstalled !== undefined) vpnInstalled = !!result.vpnInstalled;
      var key = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key;
      var selected = items[index] && items[index].id;
      if (result.unchanged === true) {
        if (result.hash) catalogHash = result.hash;
        if (pruneRemovedApps() && !document.hidden) {
          renderList(selected || state.lastFocus);
          if (dialogType === 'all' || dialogType === 'manage' || dialogType === 'order') openDialog(dialogType, key);
        }
        if (notify) toast('应用列表已是最新');
        return;
      }
      var next = sanitizeApps(result.apps);
      if (!next || !next.length) { if (notify) toast('刷新失败，保留原有列表'); return; }
      var nextJson = JSON.stringify(next);
      var changed = nextJson !== lastCatalogJson;
      if (result.hash) {
        catalogHash = result.hash;
        try { localStorage.setItem('tvhome.catalog.hash', catalogHash); } catch (error) {}
      }
      if (changed) {
        catalog = next;
        lastCatalogJson = nextJson;
        rebuildCatalogIndex();
        try { localStorage.setItem('tvhome.catalog', nextJson); } catch (error) {}
      }
      var prunedChanged = pruneRemovedApps();
      if ((changed || prunedChanged) && !document.hidden) {
        renderList(selected || key || state.lastFocus);
        if (dialogType === 'all' || dialogType === 'manage' || dialogType === 'order') openDialog(dialogType, key);
      }
      refreshVpn(false);
      if (notify) toast('已刷新应用列表');
    }, notify ? '' : catalogHash);
  }
  function refreshVpn(force) {
    if (document.hidden || !vpnLabelEl) return;
    if (!hasVpn()) { vpnLabelEl.textContent = '打开网络设置'; return; }
    if (!TVDevice.available) { vpnLabelEl.textContent = 'Alcyone VPN'; return; }
    var now = Date.now();
    if (!force && now - lastVpnRefreshAt < 15000) return;
    lastVpnRefreshAt = now;
    var request = ++vpnRequest;
    TVDevice.vpnStatus(function (result) {
      if (request !== vpnRequest || document.hidden) return;
      if (result.returnValue && typeof result.autostart === 'boolean') vpnAutostart = result.autostart;
      vpnLabelEl.textContent = !result.returnValue ? 'VPN 状态暂不可用' : result.connected ? 'VPN 已连接' : 'VPN 未连接';
      if (dialogType === 'settings' && typeof vpnAutostart === 'boolean') {
        var onBtn = body.querySelector('[data-key="vpn-auto-on"]');
        var offBtn = body.querySelector('[data-key="vpn-auto-off"]');
        if (onBtn && offBtn) {
          onBtn.classList.toggle('selected', vpnAutostart === true);
          onBtn.setAttribute('aria-pressed', String(vpnAutostart === true));
          offBtn.classList.toggle('selected', vpnAutostart === false);
          offBtn.setAttribute('aria-pressed', String(vpnAutostart === false));
        }
      }
    }, !!force);
  }
  function launch(id, params) {
    if (Date.now() - lastLaunch < 800) return;
    lastLaunch = Date.now();
    TVDevice.launch(id, params, function (result) {
      if (!result.returnValue) { toast(result.errorText || '无法打开此应用'); return; }
      if (overlay.hidden && (id === computer || state.apps.indexOf(id) >= 0)) commit({ lastFocus: id });
    });
  }
  function closeDialog() {
    if (dialogType === 'sources') { openDialog('settings', 'sources'); return; }
    delete scene.dataset.dialogOpen;
    overlay.hidden = true; dialogType = ''; orderDraft = null; movingId = null; resetKeys();
    zone = returnZone || 'list'; updateZones();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    scheduleCarousel();
  }
  function openDialog(type, key) {
    clearTimeout(carouselTimer);
    if (overlay.hidden) returnZone = zone;
    scene.dataset.dialogOpen = 'true';
    overlay.hidden = false; dialogType = type; body.innerHTML = ''; body.scrollTop = 0; panel.scrollTop = 0; panel.dataset.view = type;
    dialogTitleEl.textContent = { all: '全部应用', manage: '编辑桌面', order: '调整首页顺序', settings: '设置', sources: '内容来源', inputs: '选择输入源', devices: '输入源标签', weather: '天气与日落' }[type];
    if (type === 'all' || type === 'manage') renderCatalog(type === 'manage');
    if (type === 'settings') renderSettings();
    if (type === 'weather') renderWeather();
    if (type === 'sources') PublicContent.settings(body);
    if (type === 'inputs') renderInputs();
    if (type === 'devices') renderDevices();
    if (type === 'order') renderOrder();
    focusKey(key || (body.querySelector('button') && body.querySelector('button').dataset.key));
  }
  function paragraph(text) { var p = document.createElement('p'); p.className = 'panel-description'; p.textContent = text; body.appendChild(p); }
  function button(text, className, key, action) {
    var item = document.createElement('button'); item.className = className; item.textContent = text; if (key) item.dataset.key = key; item.onclick = action; return item;
  }
  function renderCatalog(manage) {
    paragraph(manage ? '选择常用应用' : '选择应用打开；安装新应用后可以刷新列表。');
    var bar = document.createElement('div'); bar.className = 'choice-group'; bar.style.marginBottom = '24px'; body.appendChild(bar);
    if (manage) bar.appendChild(button('调整首页顺序', 'choice', 'reorder', function () { orderDraft = null; movingId = null; openDialog('order'); }));
    else bar.appendChild(button('编辑桌面', 'choice', 'manage', function () { openDialog('manage'); refreshApps(false); }));
    bar.appendChild(button('刷新应用', 'choice', 'refresh', function () { refreshApps(true); }));
    var list = document.createElement('div'); list.className = 'app-list';
    var rows = catalog.filter(function (app) { return !isVpnId(app.id); });
    var selectedSet = Object.create(null);
    for (var s = 0; s < state.apps.length; s++) selectedSet[state.apps[s]] = true;
    var frag = document.createDocumentFragment();
    rows.forEach(function (raw) {
      var app = appInfo(raw.id), selected = !!selectedSet[app.id];
      var row = document.createElement('button'); row.className = 'list-item'; row.dataset.key = 'list-' + app.id;
      var mark = document.createElement('span'); mark.className = 'mark';
      if (app.icon || app.installedIcon) {
        var image = app.icon ? icon(app.icon) : document.createElement('img');
        if (!app.icon) { image.src = app.installedIcon; image.alt = ''; image.style.filter = 'none'; }
        mark.appendChild(image);
      } else mark.textContent = app.name.charAt(0);
      row.appendChild(mark);
      var name = document.createElement('span'); name.textContent = raw.title; row.appendChild(name);
      var box = null;
      if (manage) {
        row.setAttribute('aria-pressed', String(selected));
        box = document.createElement('span'); box.className = 'checkbox' + (selected ? ' selected' : ''); if (selected) box.appendChild(icon('check.svg')); row.appendChild(box);
      } else if (selected) { var tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = '在首页'; row.appendChild(tag); }
      row.onclick = function () {
        if (!manage) return launch(app.id);
        var ids = state.apps.slice(), at = ids.indexOf(app.id);
        var nowSelected;
        if (at < 0) { ids.push(app.id); nowSelected = true; }
        else { ids.splice(at, 1); nowSelected = false; }
        if (!commit({ apps: ids })) return;
        renderList(app.id);
        row.setAttribute('aria-pressed', String(nowSelected));
        if (box) {
          box.classList.toggle('selected', nowSelected);
          box.innerHTML = '';
          if (nowSelected) box.appendChild(icon('check.svg'));
        }
      };
      frag.appendChild(row);
    });
    list.appendChild(frag);
    body.appendChild(list);
  }
  var orderListEl = null;
  function renderOrder() {
    paragraph(movingId ? '正在移动：' + appInfo(movingId).name + '。上下调整位置，确认保存，返回取消。' : '选中应用按确认开始移动，再按确认保存。');
    var list = document.createElement('div'); list.className = 'order-list';
    orderListEl = list;
    var frag = document.createDocumentFragment();
    var orderedIds = (orderDraft || state.apps).filter(function (id) { return !isVpnId(id) && !!installed(id); });
    orderedIds.forEach(function (id, i) {
      var row = button('', 'list-item order-item' + (movingId === id ? ' moving' : ''), 'order-' + id, function () {
        if (movingId) {
          if (commit({ apps: orderDraft.slice() })) { orderDraft = null; movingId = null; renderList(); openDialog('order', 'order-' + id); }
        } else { orderDraft = homeIds(); movingId = id; openDialog('order', 'order-' + id); }
      });
      var number = document.createElement('span'); number.className = 'order-number'; number.textContent = ('0' + (i + 1)).slice(-2); row.appendChild(number);
      var label = document.createElement('span'); label.className = 'order-label'; label.textContent = appInfo(id).name; row.appendChild(label); row.appendChild(icon('grip-vertical.svg')); frag.appendChild(row);
    });
    list.appendChild(frag);
    body.appendChild(list);
    if (!orderedIds.length) paragraph('先在“编辑桌面”中添加应用。');
  }
  function moveOrder(delta) {
    var from = orderDraft.indexOf(movingId), to = Math.max(0, Math.min(orderDraft.length - 1, from + delta));
    if (from === to) return;
    orderDraft.splice(to, 0, orderDraft.splice(from, 1)[0]);
    if (orderListEl && orderListEl.parentNode === body) {
      var children = orderListEl.children;
      var visibleIds = orderDraft.filter(function (id) { return !isVpnId(id); });
      var targetIdx = visibleIds.indexOf(movingId);
      var movingNode = orderListEl.querySelector('[data-key="order-' + movingId + '"]');
      if (movingNode && targetIdx >= 0 && children.length === visibleIds.length) {
        if (delta > 0) {
          var nextSibling = movingNode.nextElementSibling;
          if (nextSibling) orderListEl.insertBefore(nextSibling, movingNode);
        } else {
          var prevSibling = movingNode.previousElementSibling;
          if (prevSibling) orderListEl.insertBefore(movingNode, prevSibling);
        }
        for (var i = 0; i < children.length; i++) {
          var numEl = children[i].querySelector('.order-number');
          if (numEl) numEl.textContent = ('0' + (i + 1)).slice(-2);
        }
        movingNode.focus({ preventScroll: true });
        keepPanelFocusVisible(movingNode);
        return;
      }
    }
    openDialog('order', 'order-' + movingId);
  }
  function renderSettings() {
    var layout = document.createElement('div'); layout.className = 'settings-layout';
    function section(title) {
      var node = document.createElement('section'); node.className = 'settings-section';
      var heading = document.createElement('h3'); heading.textContent = title; node.appendChild(heading);
      layout.appendChild(node); return node;
    }
    function choices(parent, title, key, values) {
      var row = document.createElement('div'); row.className = 'settings-row'; var label = document.createElement('span'); label.textContent = title; row.appendChild(label);
      var group = document.createElement('div'); group.className = 'choice-group'; row.appendChild(group);
      var buttons = [];
      values.forEach(function (option) {
        var item = button(option[1], 'choice' + (state[key] === option[0] ? ' selected' : ''), key + '-' + option[0], function () {
          var changes = {}; changes[key] = option[0]; if (!commit(changes)) return;
          appearance(); if (key === 'wallpaper') updateCover();
          for (var b = 0; b < buttons.length; b++) {
            var isSel = buttons[b] === item;
            buttons[b].classList.toggle('selected', isSel);
            buttons[b].setAttribute('aria-pressed', String(isSel));
          }
        });
        item.setAttribute('aria-pressed', String(state[key] === option[0]));
        buttons.push(item);
        group.appendChild(item);
      });
      parent.appendChild(row);
    }
    function action(title, meta, file, key, onSelect) {
      var item = document.createElement('button'); item.className = 'list-item settings-action'; item.dataset.key = key; item.onclick = onSelect;
      var mark = document.createElement('span'); mark.className = 'mark'; mark.appendChild(icon(file)); item.appendChild(mark);
      var copy = document.createElement('span'); copy.className = 'settings-action-copy';
      var name = document.createElement('span'); name.className = 'settings-action-name'; name.textContent = title; copy.appendChild(name);
      var hint = document.createElement('span'); hint.className = 'settings-action-meta'; hint.textContent = meta; copy.appendChild(hint);
      item.appendChild(copy);
      var chevron = document.createElement('span'); chevron.className = 'settings-action-chevron'; chevron.appendChild(icon('arrow-up-right.svg')); item.appendChild(chevron);
      return item;
    }
    var appearanceSection = section('外观');
    choices(appearanceSection, '主题', 'theme', [['auto', '自动'], ['dark', '深色'], ['light', '浅色'], ['oled', 'OLED 纯黑']]);
    choices(appearanceSection, '背景', 'wallpaper', [['ambient', '极简舞台'], ['valley', '山谷'], ['peaks', '雾峰'], ['plain', '纯色']]);
    var desktopSection = section('桌面');
    var actions = document.createElement('div'); actions.className = 'settings-actions'; desktopSection.appendChild(actions);
    actions.appendChild(action('天气与日落', (currentWeather ? (currentWeather.city + ' · ' + currentWeather.temp + '° ' + currentWeather.text) : '自动定位与气象'), 'sun.svg', 'weather-settings', function () { openDialog('weather'); }));
    actions.appendChild(action('编辑应用', '首页应用与顺序', 'layout-grid.svg', 'edit-home', function () { openDialog('manage'); refreshApps(false); }));
    actions.appendChild(action('输入源标签', 'HDMI 设备与名称', 'plug-connected.svg', 'input-labels', function () { openDialog('devices'); }));
    actions.appendChild(action('内容来源', '公开内容与来源', 'tmdb.svg', 'sources', function () { openDialog('sources'); }));
    var systemSection = section('系统');
    if (hasVpn() && TVDevice.available && TVDevice.vpnSetAutostart) {
      var vpnRow = document.createElement('div'); vpnRow.className = 'settings-row';
      var vpnRowLabel = document.createElement('span'); vpnRowLabel.textContent = '开机自动连接 VPN'; vpnRow.appendChild(vpnRowLabel);
      var vpnGroup = document.createElement('div'); vpnGroup.className = 'choice-group'; vpnRow.appendChild(vpnGroup);
      var onBtn, offBtn;
      function setVpnAuto(val) {
        TVDevice.vpnSetAutostart(val, function (res) {
          if (!res || !res.returnValue) { toast((res && res.errorText) || '设置失败'); return; }
          vpnAutostart = !!val;
          onBtn.classList.toggle('selected', vpnAutostart);
          onBtn.setAttribute('aria-pressed', String(vpnAutostart));
          offBtn.classList.toggle('selected', !vpnAutostart);
          offBtn.setAttribute('aria-pressed', String(!vpnAutostart));
          toast(vpnAutostart ? '已开启开机自动连接 VPN' : '已关闭开机自动连接 VPN');
        });
      }
      onBtn = button('开启', 'choice' + (vpnAutostart === true ? ' selected' : ''), 'vpn-auto-on', function () { setVpnAuto(true); });
      offBtn = button('关闭', 'choice' + (vpnAutostart === false ? ' selected' : ''), 'vpn-auto-off', function () { setVpnAuto(false); });
      onBtn.setAttribute('aria-pressed', String(vpnAutostart === true));
      offBtn.setAttribute('aria-pressed', String(vpnAutostart === false));
      vpnGroup.appendChild(onBtn); vpnGroup.appendChild(offBtn);
      systemSection.appendChild(vpnRow);
      refreshVpn(true);
    }
    systemSection.appendChild(action('LG 系统设置', '电视系统与网络', 'settings.svg', 'system-settings', function () { launch('com.palm.app.settings'); }));
    body.appendChild(layout);
  }
  function renderWeather() {
    paragraph('天气与日落时间由 Open-Meteo 实时提供，自动主题跟随当地日出日落平滑切换。');
    var info = currentWeather || { city: '本地', temp: '--', text: '正在获取', sunrise: '--:--', sunset: '--:--' };
    var card = document.createElement('div'); card.className = 'settings-row';
    card.style.padding = '16px 20px'; card.style.background = 'var(--surface)'; card.style.borderRadius = '12px'; card.style.marginBottom = '20px';
    var title = document.createElement('div'); title.style.fontSize = '24px'; title.style.fontWeight = '500'; title.style.marginBottom = '8px';
    title.textContent = (info.icon || '☀️') + ' ' + (info.city || '本地') + ' · ' + (typeof info.temp === 'number' ? (info.temp + '°C') : info.temp) + ' ' + (info.text || '');
    var sub = document.createElement('div'); sub.style.fontSize = '16px'; sub.style.color = 'var(--muted)';
    sub.textContent = '日出: ' + (info.sunrise || '--:--') + '  •  日落: ' + (info.sunset || '--:--') + (info.isSunset ? '（当前正值日落黄昏）' : '');
    card.appendChild(title); card.appendChild(sub); body.appendChild(card);

    var citySection = document.createElement('div'); citySection.className = 'settings-row';
    var label = document.createElement('span'); label.textContent = '城市选择'; citySection.appendChild(label);
    var group = document.createElement('div'); group.className = 'choice-group'; citySection.appendChild(group);

    var currentConfiguredCity = window.TVWeather ? TVWeather.getCity() : '';
    var cityPresets = [
      ['', '自动定位'],
      ['北京', '北京'],
      ['上海', '上海'],
      ['广州', '广州'],
      ['深圳', '深圳'],
      ['杭州', '杭州'],
      ['成都', '成都']
    ];

    cityPresets.forEach(function (preset) {
      var selected = (currentConfiguredCity === preset[0]);
      var btn = button(preset[1], 'choice' + (selected ? ' selected' : ''), 'city-' + (preset[0] || 'auto'), function () {
        if (window.TVWeather) {
          TVWeather.setCity(preset[0]);
          toast('正在切换天气至：' + (preset[1] || '自动定位'));
          refreshWeather(true);
          setTimeout(function () { openDialog('weather', btn.dataset.key); }, 500);
        }
      });
      btn.setAttribute('aria-pressed', String(selected));
      group.appendChild(btn);
    });
    body.appendChild(citySection);

    var refreshBar = document.createElement('div'); refreshBar.style.marginTop = '24px';
    var refreshBtn = button('立即更新天气数据', 'choice', 'weather-refresh', function () {
      toast('正在刷新天气与日落数据...');
      refreshWeather(true);
      setTimeout(function () { openDialog('weather', 'weather-refresh'); }, 600);
    });
    refreshBar.appendChild(refreshBtn);
    body.appendChild(refreshBar);
  }
  function inputsList() {
    var inputs = window.TV_APPS && Array.isArray(TV_APPS.inputs) ? TV_APPS.inputs.slice() : [];
    if (!inputs.length) inputs = [1, 2, 3, 4].map(function (n) { return { appId: 'com.webos.app.hdmi' + n, label: 'HDMI ' + n }; });
    return inputs;
  }
  function inputDeviceMark(preset) {
    var mark = document.createElement('span');
    if (preset.badge) {
      mark.className = 'mark device-mark';
      mark.textContent = preset.badge;
      if (preset.color) mark.style.color = preset.color;
    } else {
      mark.className = 'mark';
      mark.appendChild(icon('plug-connected.svg'));
    }
    return mark;
  }
  function renderDevices() {
    paragraph('选择 HDMI 端口的设备标签。点击一行循环切换，标签会同步到输入源和首页电脑入口。');
    var list = document.createElement('div'); list.className = 'app-list';
    var frag = document.createDocumentFragment();
    inputsList().forEach(function (input) {
      var key = 'device-' + input.appId;
      var row = button('', 'list-item device-row', key, null);
      function fillRow(preset) {
        row.innerHTML = '';
        row.appendChild(inputDeviceMark(preset));
        var copy = document.createElement('span'); copy.className = 'device-copy';
        var name = document.createElement('span'); name.textContent = (input.label || 'HDMI') + ' · ' + (preset.name || '默认');
        copy.appendChild(name);
        if (preset.badge) { var tag = document.createElement('small'); tag.className = 'device-note'; tag.textContent = '点击切换设备标签'; copy.appendChild(tag); }
        row.appendChild(copy);
        var cycle = document.createElement('span'); cycle.className = 'device-cycle';
        cycle.textContent = preset.badge ? '切换' : '添加标签';
        row.appendChild(cycle);
      }
      fillRow(deviceInfo(input.appId));
      row.onclick = function () {
        var devices = Object.assign({}, state.devices || {});
        var current = devices[input.appId] || 'default';
        devices[input.appId] = deviceKeys[(deviceKeys.indexOf(current) + 1) % deviceKeys.length];
        if (!commit({ devices: devices })) return;
        renderList();
        fillRow(deviceInfo(input.appId));
      };
      frag.appendChild(row);
    });
    list.appendChild(frag);
    body.appendChild(list);
  }
  function renderInputs() {
    var list = document.createElement('div'); list.className = 'app-list';
    var frag = document.createDocumentFragment();
    inputsList().forEach(function (input) {
      var preset = deviceInfo(input.appId);
      var row = button('', 'list-item', input.appId, function () { launch(input.appId); });
      row.appendChild(inputDeviceMark(preset));
      row.appendChild(document.createTextNode((preset.name ? preset.name + ' · ' : '') + (input.label || input.appId)));
      if (preset.badge) {
        var edit = document.createElement('span'); edit.className = 'device-cycle'; edit.textContent = '标签';
        edit.onclick = function (event) { event.stopPropagation(); openDialog('devices'); };
        row.appendChild(edit);
      }
      frag.appendChild(row);
    });
    if (CONFIG.liveTvApp) frag.appendChild(button('直播电视', 'list-item', 'live-tv', function () { launch(CONFIG.liveTvApp); }));
    list.appendChild(frag);
    body.appendChild(list);
  }

  menuEl.addEventListener('click', function () {
    if (zone === 'panel') closePanel(); else { zone = 'menu'; updateZones(); openPanel(); }
  });
  panelButtons.forEach(function (item) { item.addEventListener('click', function () { act(item.dataset.action); }); });
  themeBtnEl.onclick = function () {
    var wasAuto = state.theme === 'auto';
    var next = scene.dataset.theme === 'light' ? 'dark' : 'light';
    if (!commit({ theme: next })) return;
    appearance();
    updateCover();
    if (wasAuto) toast('已固定主题，可在设置中恢复自动');
  };
  closeBtnEl.onclick = closeDialog;
  overlay.addEventListener('click', function (event) { if (event.target === overlay) closeDialog(); });
  document.addEventListener('focusin', function (event) { keepPanelFocusVisible(event.target); });

  document.addEventListener('keydown', function (event) {
    var key = event.key || ({ 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 13: 'Enter', 27: 'Escape', 461: 'Escape', 83: 's', 77: 'm' })[event.keyCode] || '';
    if (zone === 'cinema') {
      if (key === 'Escape' || key === 'Backspace' || event.keyCode === 461 || event.keyCode === 27) {
        event.preventDefault();
        closeCinema();
        return;
      }
      if (cinemaFocus === 'shelf') {
        if (key === 'ArrowLeft') {
          event.preventDefault();
          setCinemaIndex(cinemaIndex - 1);
        } else if (key === 'ArrowRight') {
          event.preventDefault();
          setCinemaIndex(cinemaIndex + 1);
        } else if (key === 'ArrowUp') {
          event.preventDefault();
          cinemaFocus = 'top';
          cinemaTopIndex = (cinemaTab === 'movie' ? 1 : 2);
          updateCinemaTopFocus();
          if (cinemaCardNodes[cinemaIndex]) cinemaCardNodes[cinemaIndex].classList.remove('focus');
        } else if (key === 'Enter') {
          event.preventDefault();
        }
      } else if (cinemaFocus === 'top') {
        if (key === 'ArrowLeft') {
          event.preventDefault();
          cinemaTopIndex = Math.max(0, cinemaTopIndex - 1);
          updateCinemaTopFocus();
        } else if (key === 'ArrowRight') {
          event.preventDefault();
          cinemaTopIndex = Math.min(2, cinemaTopIndex + 1);
          updateCinemaTopFocus();
        } else if (key === 'ArrowDown') {
          event.preventDefault();
          cinemaFocus = 'shelf';
          updateCinemaTopFocus();
          setCinemaIndex(cinemaIndex);
        } else if (key === 'Enter') {
          event.preventDefault();
          if (cinemaTopIndex === 0) closeCinema();
          else if (cinemaTopIndex === 1) switchCinemaTab('movie');
          else if (cinemaTopIndex === 2) switchCinemaTab('tv');
        }
      }
      return;
    }
    if (!overlay.hidden) {
      if (key.indexOf('Arrow') === 0) {
        event.preventDefault();
        if (dialogType === 'order' && movingId) { if (key === 'ArrowUp' || key === 'ArrowDown') moveOrder(key === 'ArrowUp' ? -1 : 1); }
        else moveFocus(key);
      } else if (key === 'Enter') {
        event.preventDefault(); if (okDown) return; okDown = true; okTarget = document.activeElement;
      } else if (key === 'Escape' || event.keyCode === 461 || event.keyCode === 27) {
        event.preventDefault(); resetKeys();
        if (dialogType === 'order' && movingId) { orderDraft = null; movingId = null; openDialog('order'); }
        else closeDialog();
      } else if (key === 'Tab') {
        var choices = focusables(), at = choices.indexOf(document.activeElement); event.preventDefault();
        if (choices.length) choices[(at + (event.shiftKey ? -1 : 1) + choices.length) % choices.length].focus();
      }
      return;
    }
    if (key === 'ArrowDown') {
      event.preventDefault();
      if (zone === 'list') { if (index < items.length - 1) setIndex(index + 1); else { zone = 'menu'; updateZones(); } }
      else if (zone === 'menu') openPanel();
      else if (zone === 'panel') { menuIndex = Math.min(panelButtons.length - 1, menuIndex + 1); updateZones(); }
      else if (zone === 'top-right') { zone = 'list'; updateZones(); }
    } else if (key === 'ArrowUp') {
      event.preventDefault();
      if (zone === 'list') { if (index > 0) setIndex(index - 1); }
      else if (zone === 'panel') { if (menuIndex > 0) { menuIndex--; updateZones(); } else { zone = 'menu'; updateZones(); } }
      else if (zone === 'menu') { zone = 'list'; updateZones(); }
      else if (zone === 'top-right') { zone = 'list'; updateZones(); }
    } else if (key === 'ArrowRight') {
      if (zone === 'list') {
        event.preventDefault();
        zone = 'top-right';
        topRightIndex = 0;
        updateZones();
      } else if (zone === 'top-right') {
        event.preventDefault();
        topRightIndex = Math.min(2, topRightIndex + 1);
        updateZones();
      }
    } else if (key === 'ArrowLeft') {
      if (zone === 'top-right') {
        event.preventDefault();
        if (topRightIndex > 0) {
          topRightIndex--;
          updateZones();
        } else {
          zone = 'list';
          updateZones();
        }
      }
    } else if (key === 'Enter') {
      event.preventDefault(); if (okDown) return; okDown = true;
      if (zone === 'list') launch(items[index].id);
      else if (zone === 'menu') openPanel();
      else if (zone === 'panel') act(panelButtons[menuIndex].dataset.action);
      else if (zone === 'top-right') {
        if (topRightIndex === 0) openCinema();
        else if (topRightIndex === 1) openDialog('weather');
        else if (topRightIndex === 2) themeBtnEl.click();
      }
    } else if (key === 'Escape' || key === 'Backspace' || event.keyCode === 461 || event.keyCode === 27) {
      if (zone === 'panel') { event.preventDefault(); closePanel(); }
      else if (zone === 'menu' || zone === 'top-right') { event.preventDefault(); zone = 'list'; updateZones(); }
    } else if (key.toLowerCase() === 'm') {
      event.preventDefault(); openDialog('manage'); refreshApps(false);
    } else if (key.toLowerCase() === 's') {
      event.preventDefault(); openDialog('sources');
    }
  });
  document.addEventListener('keyup', function (event) {
    if (event.key !== 'Enter' && event.keyCode !== 13) return;
    event.preventDefault(); var target = okTarget; resetKeys();
    if (target && target === document.activeElement && document.documentElement.contains(target)) target.click();
  });

  function resume() {
    resetKeys(); clock();
    if (zone === 'cinema') closeCinema();
    if (!overlay.hidden) closeDialog();
    homeCoverPool.pruneNonVisible([frontImage]);
    cinemaMediaPool.pruneNonVisible([]);
    var wanted = state.lastFocus;
    items.forEach(function (item, i) { if (item.id === wanted) index = i; });
    updateList(); updateCover(); updateZones();
    refreshApps(false); refreshVpn(false); refreshWeather(false);
  }
  function handleParams(raw) {
    try {
      var p = typeof raw === 'string' ? JSON.parse(raw) : (raw || {});
      if (p.dialog) openDialog(p.dialog);
    } catch (e) {}
  }
  if (window.PalmSystem && window.PalmSystem.launchParams) handleParams(window.PalmSystem.launchParams);
  document.addEventListener('webOSRelaunch', function () {
    resume();
    if (window.PalmSystem && window.PalmSystem.launchParams) handleParams(window.PalmSystem.launchParams);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      resetKeys(); vpnRequest++; clearTimeout(carouselTimer);
      homeCoverPool.pruneNonVisible([frontImage]);
      cinemaMediaPool.pruneNonVisible([]);
    }
    else resume();
  });
  window.addEventListener('blur', resetKeys); window.addEventListener('resize', fit);

  backgrounds[0].decoding = 'async'; cards[0].decoding = 'async';
  backgrounds[0].src = 'assets/valley.jpg';
  if ((document.body.dataset.scheme || 'hero') !== 'hero') cards[0].src = 'assets/valley.jpg';
  homeCoverPool.acquire('assets/valley.jpg');
  frontIndex = 0; frontImage = 'assets/valley.jpg';
  if (currentWeather) updateWeatherUI(currentWeather);
  appearance(); renderList(state.lastFocus); fit(); clock(); updateZones();
  refreshApps(false); refreshVpn(false); refreshWeather(false);
  if (window.TVDevice && TVDevice.loadState) {
    TVDevice.loadState(function (result) {
      if (!hasLocalState && result && result.returnValue && result.state) adoptState(result.state);
      else if (TVDevice.saveState) TVDevice.saveState(state);
    });
  }
  if (window.PublicContent) {
    PublicContent.subscribe(function () {
      preloadCovers();
      updateCover();
      if (zone === 'cinema') renderCinemaShelf();
    });
    PublicContent.start();
  }
  if (weatherEl) {
    weatherEl.style.cursor = 'pointer';
    weatherEl.onclick = function () { openDialog('weather'); };
  }
  if (trendingBtnEl) {
    trendingBtnEl.onclick = openCinema;
  }
  setInterval(clock, 10000); setInterval(function () { refreshWeather(false); }, 30 * 60 * 1000);
}());
