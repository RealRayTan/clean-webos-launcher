(function () {
  'use strict';
  var bridges = [];
  var available = typeof window.PalmServiceBridge === 'function';
  function call(uri, params, callback) {
    if (!available) return callback({ returnValue: false, errorText: '请在电视上使用此功能' });
    var bridge = new PalmServiceBridge(), finished = false;
    var timer = setTimeout(function () { finish({ returnValue: false, errorText: '电视未响应，请重试' }); }, 9000);
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      var index = bridges.indexOf(bridge);
      if (index >= 0) bridges.splice(index, 1);
      callback(result);
    }
    bridge.onservicecallback = function (message) {
      var result;
      try { result = JSON.parse(message); }
      catch (error) { return finish({ returnValue: false, errorText: '电视返回了无效数据' }); }
      finish(result && typeof result === 'object' ? result : { returnValue: false, errorText: '电视返回了无效数据' });
    };
    bridges.push(bridge);
    try { bridge.call(uri, JSON.stringify(params || {})); }
    catch (error) { finish({ returnValue: false, errorText: '无法连接电视服务' }); }
  }
  window.TVDevice = {
    available: available,
    publicContent: function (refresh, apps, done, ifRevision) {
      var payload = { refresh: refresh, apps: apps };
      if (!refresh && typeof ifRevision === 'number' && ifRevision > 0) payload.ifRevision = ifRevision;
      call('luna://com.gathin.tvhome.service/publicContent', payload, done);
    },
    listApps: function (done, ifNoneMatch) {
      var payload = ifNoneMatch ? { ifNoneMatch: ifNoneMatch } : {};
      call('luna://com.gathin.tvhome.service/listApps', payload, done);
    },
    vpnStatus: function (done, force) {
      call('luna://com.gathin.tvhome.service/vpnStatus', force ? { force: true } : {}, done);
    },
    vpnToggle: function (enabled, done) {
      call('luna://com.gathin.tvhome.service/vpnToggle', { enabled: !!enabled }, done);
    },
    vpnSwitchNode: function (node, done) {
      call('luna://com.gathin.tvhome.service/vpnSwitchNode', { node: node }, done);
    },
    vpnDelay: function (done) {
      call('luna://com.gathin.tvhome.service/vpnDelay', {}, done);
    },
    vpnSetAutostart: function (enabled, done) {
      call('luna://com.gathin.tvhome.service/vpnSetAutostart', { enabled: !!enabled }, done);
    },
    loadState: function (done) { call('luna://com.gathin.tvhome.service/loadState', {}, done); },
    saveState: function (state, done) { call('luna://com.gathin.tvhome.service/saveState', { state: state }, done || function () {}); },
    cleanRam: function (done) { call('luna://com.gathin.tvhome.service/cleanRam', {}, done); },
    ramInfo: function (done) { call('luna://com.gathin.tvhome.service/ramInfo', {}, done); },
    launch: function (id, params, done) { call('luna://com.webos.applicationManager/launch', { id: id, params: params || {} }, done); }
  };
}());
