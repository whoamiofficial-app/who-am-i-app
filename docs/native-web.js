/* Browser stand-in for the Android bridge.
   Same API as the native side, so the UI code is identical in the APK and on the web:
   app data lives in this browser's localStorage, and the moderator passphrase is stored
   only as a salted PBKDF2-SHA256 hash in this browser. */
(function () {
  if (window.Native) return;

  var DB_KEY = 'whoami.db';
  var MOD_KEY = 'whoami.mod';
  var ITER = 120000;
  var token = null;
  var mem = {};

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { mem[k] = v; return true; } }
  function lsDel(k) { try { localStorage.removeItem(k); return true; } catch (e) { delete mem[k]; return true; } }

  /* ---------- encoding ---------- */
  function utf8(str) {
    var out = [], i, c;
    for (i = 0; i < str.length; i++) {
      c = str.charCodeAt(i);
      if (c < 128) out.push(c);
      else if (c < 2048) { out.push(192 | (c >> 6), 128 | (c & 63)); }
      else if (c < 55296 || c >= 57344) { out.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
      else {
        i++;
        c = 65536 + (((c & 1023) << 10) | (str.charCodeAt(i) & 1023));
        out.push(240 | (c >> 18), 128 | ((c >> 12) & 63), 128 | ((c >> 6) & 63), 128 | (c & 63));
      }
    }
    return new Uint8Array(out);
  }
  function b64(bytes) {
    var s = '', i;
    for (i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    var bin = atob(str), u = new Uint8Array(bin.length), i;
    for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function randomBytes(n) {
    var u = new Uint8Array(n), i;
    var c = window.crypto || window.msCrypto;
    if (c && c.getRandomValues) { c.getRandomValues(u); return u; }
    for (i = 0; i < n; i++) u[i] = Math.floor(Math.random() * 256);
    return u;
  }
  function newToken() {
    return b64(randomBytes(24)).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
  }

  /* ---------- pure-JS SHA-256 / HMAC / PBKDF2 fallback ---------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256(bytes) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length, withOne = l + 1, padLen = ((withOne + 8 + 63) >> 6) << 6;
    var msg = new Uint8Array(padLen), i, j;
    msg.set(bytes);
    msg[l] = 0x80;
    var bits = l * 8;
    msg[padLen - 1] = bits & 255;
    msg[padLen - 2] = (bits >>> 8) & 255;
    msg[padLen - 3] = (bits >>> 16) & 255;
    msg[padLen - 4] = (bits >>> 24) & 255;
    var w = new Int32Array(64);
    for (j = 0; j < padLen; j += 64) {
      for (i = 0; i < 16; i++) {
        w[i] = (msg[j + i * 4] << 24) | (msg[j + i * 4 + 1] << 16) | (msg[j + i * 4 + 2] << 8) | msg[j + i * 4 + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) {
      out[i * 4] = (H[i] >>> 24) & 255;
      out[i * 4 + 1] = (H[i] >>> 16) & 255;
      out[i * 4 + 2] = (H[i] >>> 8) & 255;
      out[i * 4 + 3] = H[i] & 255;
    }
    return out;
  }
  function hmac(key, msg) {
    if (key.length > 64) key = sha256(key);
    var ipad = new Uint8Array(64), opad = new Uint8Array(64), i;
    for (i = 0; i < 64; i++) { ipad[i] = key[i] ^ 0x36; opad[i] = key[i] ^ 0x5c; }
    var inner = new Uint8Array(64 + msg.length);
    inner.set(ipad); inner.set(msg, 64);
    var ih = sha256(inner);
    var outer = new Uint8Array(64 + 32);
    outer.set(opad); outer.set(ih, 64);
    return sha256(outer);
  }
  function pbkdf2js(passBytes, salt, iterations) {
    var block = new Uint8Array(salt.length + 4);
    block.set(salt);
    block[salt.length] = 0; block[salt.length + 1] = 0; block[salt.length + 2] = 0; block[salt.length + 3] = 1;
    var u = hmac(passBytes, block);
    var out = new Uint8Array(u);
    for (var i = 1; i < iterations; i++) {
      u = hmac(passBytes, u);
      for (var j = 0; j < out.length; j++) out[j] ^= u[j];
    }
    return out;
  }

  /* ---------- KDF (WebCrypto when available, JS fallback otherwise) ---------- */
  function derive(pass, salt, iterations) {
    var subtle = window.crypto && (window.crypto.subtle || window.crypto.webkitSubtle);
    var passBytes = utf8(pass);
    if (subtle && subtle.importKey) {
      return subtle.importKey('raw', passBytes, { name: 'PBKDF2' }, false, ['deriveBits'])
        .then(function (k) {
          return subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' }, k, 256);
        })
        .then(function (bits) { return b64(new Uint8Array(bits)); })
        .catch(function () { return b64(pbkdf2js(passBytes, salt, iterations)); });
    }
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(b64(pbkdf2js(passBytes, salt, iterations))); }, 0);
    });
  }

  function readMod() {
    var raw = lsGet(MOD_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function writeMod(rec) { lsSet(MOD_KEY, JSON.stringify(rec)); }

  /* ---------- public API (mirrors the Android bridge) ---------- */
  window.Native = {
    hasPass: function () { return !!readMod(); },

    setPass: function (pass) {
      if (readMod()) return 'EXISTS';
      pass = (pass || '').trim();
      if (pass.length < 6) return 'SHORT';
      var salt = randomBytes(16);
      return derive(pass, salt, ITER).then(function (hash) {
        writeMod({ v: 1, iter: ITER, salt: b64(salt), hash: hash, fails: 0, until: 0 });
        token = newToken();
        return token;
      });
    },

    unlock: function (pass) {
      var rec = readMod();
      if (!rec) return 'NOPASS';
      var now = Date.now();
      if (rec.until && now < rec.until) return 'WAIT:' + Math.ceil((rec.until - now) / 1000);
      return derive((pass || '').trim(), unb64(rec.salt), rec.iter || ITER).then(function (hash) {
        if (hash === rec.hash) {
          rec.fails = 0; rec.until = 0; writeMod(rec);
          token = newToken();
          return token;
        }
        rec.fails = (rec.fails || 0) + 1;
        if (rec.fails >= 5) {
          var wait = 30 * (rec.fails - 4);
          rec.until = Date.now() + wait * 1000;
          writeMod(rec);
          return 'WAIT:' + wait;
        }
        writeMod(rec);
        return 'BAD:' + (5 - rec.fails);
      });
    },

    changePass: function (oldPass, newPass) {
      if (!token) return 'LOCKED';
      newPass = (newPass || '').trim();
      if (newPass.length < 6) return 'SHORT';
      var self = this;
      return self.unlock(oldPass).then(function (r) {
        if (r !== token) return r;
        var salt = randomBytes(16);
        return derive(newPass, salt, ITER).then(function (hash) {
          writeMod({ v: 1, iter: ITER, salt: b64(salt), hash: hash, fails: 0, until: 0 });
          return 'OK';
        });
      });
    },

    verify: function (t) { return !!token && t === token; },
    lock: function () { token = null; },
    onPause: function () { token = null; },

    loadData: function () { return lsGet(DB_KEY) || ''; },
    saveData: function (json) { return lsSet(DB_KEY, json); },
    clearData: function () { return lsDel(DB_KEY); },

    openUrl: function (url) {
      if (!url) return false;
      try {
        var u = String(url).trim();
        if (/^mailto:/i.test(u)) { window.location.href = u; return true; }
        if (!/^https?:\/\//i.test(u)) return false;
        var w = window.open(u, '_blank', 'noopener');
        if (!w) window.location.href = u;
        return true;
      } catch (e) { return false; }
    },

    share: function (text) {
      try {
        if (navigator.share) { navigator.share({ text: String(text) }); return; }
      } catch (e) { }
      try {
        var ta = document.createElement('textarea');
        ta.value = String(text);
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        window.alert('تم نسخ النص. الصقه في أي تطبيق تحبه.');
      } catch (e) { window.alert(String(text)); }
    },

    appVersion: function () { return '1.0'; }
  };
})();
