/* Bounded O(1) LRU Image Pool and Serialized Preload Queue for webOS */
(function () {
  'use strict';

  function createImagePool(capacity) {
    var cap = Math.max(1, capacity || 8);
    var entries = new Map();

    function acquireEntry(url) {
      if (!url) return null;
      var existing = entries.get(url);
      if (existing) {
        entries.delete(url);
        entries.set(url, existing);
        return existing;
      }
      if (entries.size >= cap) {
        var oldestKey = entries.keys().next().value;
        if (oldestKey !== undefined) {
          var evicted = entries.get(oldestKey);
          entries.delete(oldestKey);
          if (evicted && evicted.img) {
            evicted.img.src = '';
          }
        }
      }
      var img = new Image();
      img.decoding = 'async';
      img.src = url;
      var entry = { url: url, img: img, decoded: false, decodePromise: null };
      entries.set(url, entry);
      return entry;
    }

    return {
      capacity: cap,
      has: function (url) {
        return !!url && entries.has(url);
      },
      isDecoded: function (url) {
        var entry = url ? entries.get(url) : null;
        return !!(entry && entry.decoded);
      },
      acquire: function (url) {
        var entry = acquireEntry(url);
        return entry ? entry.img : null;
      },
      decode: function (url) {
        var entry = acquireEntry(url);
        if (!entry) return Promise.resolve(null);
        if (entry.decoded) return Promise.resolve(entry.img);
        if (entry.decodePromise) return entry.decodePromise;
        var img = entry.img;
        var p;
        if (img && typeof img.decode === 'function') {
          p = img.decode().then(function () {
            entry.decoded = true;
            entry.decodePromise = null;
            return img;
          }, function () {
            entry.decodePromise = null;
            return img;
          });
        } else if (img && img.complete && img.naturalWidth) {
          entry.decoded = true;
          return Promise.resolve(img);
        } else {
          p = new Promise(function (resolve) {
            var done = function () {
              entry.decoded = !!(img && img.naturalWidth);
              entry.decodePromise = null;
              resolve(img);
            };
            if (img) {
              img.onload = done;
              img.onerror = done;
            } else {
              done();
            }
          });
        }
        entry.decodePromise = p;
        return p;
      },
      pruneNonVisible: function (activeUrls) {
        if (!Array.isArray(activeUrls)) return;
        var activeSet = Object.create(null);
        for (var j = 0; j < activeUrls.length; j++) {
          if (activeUrls[j]) activeSet[activeUrls[j]] = true;
        }
        entries.forEach(function (entry, key) {
          if (!activeSet[key]) {
            if (entry.img) entry.img.src = '';
            entries.delete(key);
          }
        });
      },
      size: function () {
        return entries.size;
      },
      urls: function () {
        return Array.from(entries.keys());
      }
    };
  }

  function createPreloadQueue() {
    var queue = [];
    var queued = Object.create(null);
    var head = 0;
    var activeTask = null;
    var paused = false;

    function pendingLen() {
      return queue.length - head;
    }

    function compact() {
      if (head > 0 && head >= queue.length) {
        queue.length = 0;
        head = 0;
      } else if (head > 32) {
        queue = queue.slice(head);
        head = 0;
      }
    }

    function processNext() {
      if (paused || activeTask || pendingLen() === 0) return;
      var task = queue[head++];
      compact();
      if (!task) return;
      delete queued[task.url];

      activeTask = task;
      var finish = function () {
        if (activeTask !== task) return;
        activeTask = null;
        if (task.onDone) {
          try { task.onDone(task.url); } catch (e) {}
        }
        if (!paused && pendingLen() > 0) {
          if (typeof window !== 'undefined' && window.requestAnimationFrame) {
            window.requestAnimationFrame(processNext);
          } else {
            setTimeout(processNext, 16);
          }
        }
      };

      if (task.pool && typeof task.pool.decode === 'function') {
        task.pool.decode(task.url).then(finish, finish);
        return;
      }

      var img = task.pool ? task.pool.acquire(task.url) : new Image();
      if (!task.pool) {
        img.decoding = 'async';
        img.src = task.url;
      }

      if (img && img.decode) {
        img.decode().then(finish).catch(finish);
      } else {
        setTimeout(finish, 20);
      }
    }

    return {
      enqueue: function (url, pool, onDone) {
        if (!url || queued[url]) return;
        if (activeTask && activeTask.url === url) return;
        queued[url] = true;
        queue.push({ url: url, pool: pool, onDone: onDone });
        if (!paused && !activeTask) {
          processNext();
        }
      },
      pause: function () {
        paused = true;
      },
      resume: function () {
        if (!paused) return;
        paused = false;
        if (!activeTask && pendingLen() > 0) {
          processNext();
        }
      },
      clear: function () {
        queue.length = 0;
        head = 0;
        queued = Object.create(null);
        if (activeTask) activeTask.onDone = null;
      },
      isBusy: function () {
        return !!activeTask || pendingLen() > 0;
      },
      pendingCount: function () {
        return pendingLen();
      }
    };
  }

  window.ImagePool = { create: createImagePool };
  window.PreloadQueue = { create: createPreloadQueue };
})();
