(function () {
  var results = [];
  var DB_NAME = 'legatum-probe-v1';
  var STORE = 'kv';
  var TOKEN_KEY = 'persist-token';

  function add(name, status, detail) {
    results.push({ name: name, status: status, detail: detail || '' });
    render();
    var line = 'PROBE ' + name + ' ' + status.toUpperCase() + (detail ? ' ' + detail : '');
    console.log(line);
    try {
      if (window.legatumProbe && window.legatumProbe.report) {
        window.legatumProbe.report(line);
      }
    } catch (err) {
      console.error(err);
    }
  }

  function render() {
    var list = document.getElementById('results');
    list.innerHTML = '';
    for (var i = 0; i < results.length; i++) {
      var item = results[i];
      var li = document.createElement('li');
      li.className = item.status;
      li.textContent = item.name + ': ' + item.status + (item.detail ? ' — ' + item.detail : '');
      list.appendChild(li);
    }
  }

  function report() {
    var payload = JSON.stringify({
      origin: location.origin,
      href: location.href,
      userAgent: navigator.userAgent,
      viewport: {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio
      },
      results: results
    });
    document.getElementById('metrics').textContent = payload;
    try {
      if (window.legatumProbe && window.legatumProbe.report) {
        window.legatumProbe.report(payload);
      }
    } catch (err) {
      console.error(err);
    }
    console.log('PROBE_RESULT ' + payload);
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('indexedDB open failed')); };
    });
  }

  function idbGet(db, key) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readonly');
      var req = tx.objectStore(STORE).get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbPut(db, key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
      tx.objectStore(STORE).put(value, key);
    });
  }

  async function run() {
    document.getElementById('origin').textContent = location.origin + location.pathname;

    add('page', location.href.indexOf('https://legatum.local/') === 0 ? 'pass' : 'fail', location.href);
    add('javascript', 'pass', 'probe.js executed');

    try {
      var canvas = document.createElement('canvas');
      canvas.width = 32;
      canvas.height = 32;
      var ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('getContext(2d) returned null');
      }
      ctx.fillStyle = '#c45c26';
      ctx.fillRect(0, 0, 32, 32);
      var pixel = ctx.getImageData(1, 1, 1, 1).data;
      if (pixel[0] < 180) {
        throw new Error('canvas pixel mismatch');
      }
      add('canvas2d', 'pass', 'filled 32x32');
    } catch (err) {
      add('canvas2d', 'fail', String(err));
    }

    try {
      localStorage.setItem('legatum-probe-local', 'ok');
      var stored = localStorage.getItem('legatum-probe-local');
      add('localStorage', stored === 'ok' ? 'pass' : 'fail', String(stored));
    } catch (err) {
      add('localStorage', 'fail', String(err));
    }

    try {
      var worker = new Worker('./worker.js', { type: 'module' });
      var workerResult = await new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(new Error('worker timeout')); }, 5000);
        worker.onmessage = function (event) {
          clearTimeout(timer);
          resolve(event.data);
        };
        worker.onerror = function (event) {
          clearTimeout(timer);
          reject(new Error(event.message || 'worker error'));
        };
      });
      worker.terminate();
      add('moduleWorker', workerResult && workerResult.ok ? 'pass' : 'fail', JSON.stringify(workerResult));
    } catch (err) {
      add('moduleWorker', 'fail', String(err));
    }

    try {
      var wasmResponse = await fetch('./probe.wasm');
      if (!wasmResponse.ok) {
        throw new Error('wasm fetch ' + wasmResponse.status);
      }
      var wasmBytes = await wasmResponse.arrayBuffer();
      var compiled = await WebAssembly.instantiate(wasmBytes);
      var sum = compiled.instance.exports.add(2, 40);
      add('webassembly', sum === 42 ? 'pass' : 'fail', 'add(2,40)=' + sum + ' mime=' + wasmResponse.headers.get('content-type'));
    } catch (err) {
      add('webassembly', 'fail', String(err));
    }

    try {
      var db = await openDb();
      var previous = await idbGet(db, TOKEN_KEY);
      if (previous) {
        add('indexedDB.readAfterKill', 'pass', 'found token ' + previous);
      } else {
        add('indexedDB.readAfterKill', 'pending', 'no token yet; kill the app and reopen');
      }
      var token = 't' + Date.now();
      await idbPut(db, TOKEN_KEY, token);
      var roundtrip = await idbGet(db, TOKEN_KEY);
      add('indexedDB.write', roundtrip === token ? 'pass' : 'fail', String(roundtrip));
      db.close();
    } catch (err) {
      add('indexedDB.write', 'fail', String(err));
      add('indexedDB.readAfterKill', 'fail', String(err));
    }

    try {
      var foreign = await fetch('https://example.com/', { method: 'GET' });
      add('foreignHostBlocked', foreign.status === 404 ? 'pass' : 'fail', 'status ' + foreign.status);
    } catch (err) {
      add('foreignHostBlocked', 'pass', 'fetch rejected: ' + String(err));
    }

    add('cssViewport', 'pass', window.innerWidth + 'x' + window.innerHeight + ' dpr=' + window.devicePixelRatio);
    add('userAgent', 'pass', navigator.userAgent);

    try {
      var sab = typeof SharedArrayBuffer;
      var sabDetail = 'typeof=' + sab;
      if (sab === 'function') {
        try {
          new SharedArrayBuffer(8);
          sabDetail += '; constructed ok; crossOriginIsolated=' + window.crossOriginIsolated;
        } catch (errC) {
          sabDetail += '; construct failed: ' + String(errC);
        }
      }
      add('sharedArrayBuffer', sab === 'function' ? 'pass' : 'fail', sabDetail);
    } catch (err) {
      add('sharedArrayBuffer', 'fail', String(err));
    }

    try {
      var oc = typeof OffscreenCanvas;
      var ocDetail = 'typeof=' + oc;
      if (oc === 'function') {
        try {
          var off = new OffscreenCanvas(16, 16);
          var octx = off.getContext('2d');
          if (!octx) {
            throw new Error('offscreen getContext(2d) returned null');
          }
          octx.fillRect(0, 0, 16, 16);
          ocDetail += '; 2d drawn';
        } catch (errC) {
          ocDetail += '; use failed: ' + String(errC);
        }
      }
      add('offscreenCanvas', oc === 'function' ? 'pass' : 'fail', ocDetail);
    } catch (err) {
      add('offscreenCanvas', 'fail', String(err));
    }

    report();
  }

  run().catch(function (err) {
    add('probe', 'fail', String(err));
    report();
  });
})();
