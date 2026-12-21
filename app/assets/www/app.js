(function () {
  'use strict';

  var B = window.BRAND || { name: 'وعي', email: '', version: '1.0' };
  var TOPICS = (window.CATALOG && window.CATALOG.topics) || [];
  var app = document.getElementById('app');
  var tabbar = document.getElementById('tabbar');

  var NATIVE = (function () {
    try { return (window.Native && typeof window.Native.loadData === 'function') ? window.Native : null; }
    catch (e) { return null; }
  })();

  /* ---------------- storage ---------------- */
  var DB = null;
  var BLANK = { comments: [], bookings: [], ads: [], hidden: [], custom: [] };

  function loadDB() {
    var raw = '';
    try { if (NATIVE) raw = NATIVE.loadData() || ''; } catch (e) { }
    if (!raw) { try { raw = localStorage.getItem('db') || ''; } catch (e) { } }
    var d = {};
    if (raw) { try { d = JSON.parse(raw) || {}; } catch (e) { d = {}; } }
    DB = {};
    Object.keys(BLANK).forEach(function (k) {
      DB[k] = Array.isArray(d[k]) ? d[k] : [];
    });
  }
  function saveDB() {
    var s = JSON.stringify(DB);
    try { if (NATIVE) NATIVE.saveData(s); } catch (e) { }
    try { localStorage.setItem('db', s); } catch (e) { }
  }

  /* ---------------- helpers ---------------- */
  function assign(t) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (!src) continue;
      for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) t[k] = src[k];
    }
    return t;
  }
  function closestEl(el, sel) {
    while (el && el.nodeType === 1) {
      if (el.matches ? el.matches(sel) : false) return el;
      el = el.parentElement;
    }
    return null;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function dur(s) {
    s = parseInt(s, 10) || 0;
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    if (h) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
    return m + ':' + (x < 10 ? '0' : '') + x;
  }
  function views(n) {
    n = parseInt(n, 10) || 0;
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace('.0', '') + 'M مشاهدة';
    if (n >= 1000) return Math.round(n / 1000) + 'K مشاهدة';
    return n + ' مشاهدة';
  }
  function when(ts) {
    var d = new Date(ts), now = Date.now(), diff = (now - ts) / 1000;
    if (diff < 60) return 'الآن';
    if (diff < 3600) return 'منذ ' + Math.floor(diff / 60) + ' دقيقة';
    if (diff < 86400) return 'منذ ' + Math.floor(diff / 3600) + ' ساعة';
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function isTT(v) { return !!v && v.platform === 'tiktok'; }
  function watchUrl(v) {
    if (!v) return '';
    if (isTT(v)) return v.url || ('https://www.tiktok.com/@i/video/' + encodeURIComponent(v.id));
    return 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id);
  }
  function ttSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">' +
      '<path d="M16.5 3c.3 1.9 1.4 3.2 3.3 3.5v2.6c-1.2.1-2.4-.2-3.4-.9v5.9c0 3.2-2.1 5.3-5 5.3-2.7 0-4.7-1.9-4.7-4.5 0-2.7 2.1-4.6 5-4.4v2.7c-1.4-.3-2.4.4-2.4 1.6 0 1.1.9 1.9 2.1 1.9 1.3 0 2.2-1 2.2-2.5V3h2.9z"/></svg>';
  }
  function thumbHTML(v, big) {
    if (isTT(v)) return '<div class="ttthumb">' + ttSvg() + '<span class="plabel">تيك توك</span></div>';
    return '<img src="https://i.ytimg.com/vi/' + encodeURIComponent(v.id) + '/' + (big ? 'hqdefault' : 'mqdefault') + '.jpg" alt="">';
  }

  /* ---------------- catalog ---------------- */
  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i];
    return null;
  }
  function videosOf(topicId) {
    var out = [];
    var t = topicById(topicId);
    if (t) t.videos.forEach(function (v) { out.push(assign({ topic: t.id, topicTitle: t.title }, v)); });
    DB.custom.forEach(function (v) {
      if (v.topic === topicId) out.push(assign({ topic: topicId, custom: true }, v));
    });
    return out.filter(function (v) { return DB.hidden.indexOf(v.id) === -1; });
  }
  function allVideos() {
    var out = [], seen = {};
    TOPICS.forEach(function (t) { out = out.concat(videosOf(t.id)); });
    return out.filter(function (v) {
      if (seen[v.id]) return false;
      seen[v.id] = 1;
      return true;
    });
  }
  function tiktokVideos() { return allVideos().filter(isTT); }
  function findVideo(id) {
    var all = allVideos();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function commentsFor(vid) {
    return DB.comments.filter(function (c) { return c.vid === vid; })
      .sort(function (a, b) { return b.ts - a.ts; });
  }
  function ytIdFrom(input) {
    if (!input) return '';
    input = input.trim();
    var m = input.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{6,20})/);
    if (m) return m[1];
    if (/^[A-Za-z0-9_-]{6,20}$/.test(input)) return input;
    return '';
  }

  function ttIdFrom(input) {
    if (!input) return null;
    input = input.trim();
    var m = input.match(/tiktok\.com\/@([^\/\s?]+)\/video\/(\d{15,25})/);
    if (m) return { id: m[2], handle: m[1] };
    m = input.match(/tiktok\.com\/[^\s]*?video\/(\d{15,25})/);
    if (m) return { id: m[1], handle: '' };
    if (/^\d{15,25}$/.test(input)) return { id: input, handle: '' };
    return null;
  }
  function parseVideoInput(input) {
    if (!input) return null;
    if (/tiktok/i.test(input)) {
      var t = ttIdFrom(input);
      if (!t) return null;
      return {
        platform: 'tiktok',
        id: t.id,
        url: 'https://www.tiktok.com/' + (t.handle ? '@' + t.handle + '/' : '') + 'video/' + t.id,
        channel: t.handle ? '@' + t.handle : ''
      };
    }
    var y = ytIdFrom(input);
    if (!y) return null;
    return { platform: 'youtube', id: y, url: 'https://www.youtube.com/watch?v=' + y, channel: '' };
  }

  /* ---------------- moderator session ---------------- */
  var MOD = { token: null, tab: 'overview' };
  function modActive() {
    if (!MOD.token || !NATIVE) return false;
    try { return !!NATIVE.verify(MOD.token); } catch (e) { return false; }
  }
  function modLock() {
    MOD.token = null;
    try { if (NATIVE) NATIVE.lock(); } catch (e) { }
  }

  /* ---------------- shared chrome ---------------- */
  function appbar(title, sub) {
    return '<div class="appbar"><div><h1>' + esc(title) + '</h1>' +
      (sub ? '<div class="sub">' + esc(sub) + '</div>' : '') +
      '</div><div class="spacer"></div></div>';
  }
  function nav() {
    var h = location.hash || '#/';
    var items = [
      { href: '#/', g: '⌂', t: 'الرئيسية' },
      { href: '#/sessions', g: '◷', t: 'الجلسات' },
      { href: '#/ads', g: '★', t: 'الإعلانات' },
      { href: '#/settings', g: '⚙', t: 'الإعدادات' }
    ];
    tabbar.innerHTML = items.map(function (it) {
      var on = (h === it.href)
        || (it.href === '#/' && (h.indexOf('#/t/') === 0 || h.indexOf('#/w/') === 0))
        || (it.href === '#/settings' && h.indexOf('#/mod') === 0);
      return '<a href="' + it.href + '" class="' + (on ? 'on' : '') + '">' +
        '<span class="g">' + it.g + '</span><span>' + it.t + '</span></a>';
    }).join('');
  }

  /* ---------------- screens ---------------- */
  var searchQ = '';

  function screenHome() {
    var featured = allVideos()[0];
    var html = appbar(B.name, B.nameEn || '');
    html += '<div class="wrap">';
    html += '<div class="tagline" style="margin:-4px 0 12px">' + esc(B.tagline || '') + '</div>';
    html += '<div class="search"><span>🔍</span><input id="q" placeholder="ابحث عن فيديو أو موضوع" value="' + esc(searchQ) + '"></div>';

    if (searchQ.trim()) {
      var q = searchQ.trim().toLowerCase();
      var res = allVideos().filter(function (v) {
        return (v.title || '').toLowerCase().indexOf(q) >= 0 ||
          (v.channel || '').toLowerCase().indexOf(q) >= 0 ||
          (v.topicTitle || '').toLowerCase().indexOf(q) >= 0;
      });
      html += '<div class="h2"><span class="dot"></span>نتائج البحث (' + res.length + ')</div>';
      html += res.length ? res.map(vrow).join('') : '<div class="empty">لا يوجد فيديو مطابق</div>';
      html += '</div>';
      return html;
    }

    if (featured) {
      html += '<a class="hero" href="#/w/' + esc(featured.id) + '">' +
        thumbHTML(featured, true) +
        '<div class="ov"><b>' + esc(featured.title) + '</b>' +
        '<small>' + esc(featured.topicTitle) + ' · ' + esc(featured.channel || '') + '</small></div></a>';
    }

    html += '<div class="catgrid" style="margin-top:14px">';
    TOPICS.forEach(function (t) {
      var n = (t.id === 'tiktok') ? tiktokVideos().length : videosOf(t.id).length;
      html += '<a class="cat" href="#/t/' + esc(t.id) + '">' +
        '<span class="cnt">' + n + ' فيديو</span>' +
        '<b>' + esc(t.title) + '</b><span>' + esc(t.desc) + '</span></a>';
    });
    html += '</div>';

    html += '<div class="h2"><span class="dot"></span>أقسام الخدمة</div>';
    html += '<a class="card" href="#/sessions" style="display:block">' +
      '<h3>احجز جلسة</h3><p>جلسات دعم نفسي، استشارات فردية، وجلسات توعية.</p></a>';
    html += '<a class="card" href="#/ads" style="display:block">' +
      '<h3>أعلن معنا</h3><p>مساحة إعلانية للبراندات والمنتجات داخل التطبيق.</p></a>';
    html += '<div class="note">الفيديوهات معروضة داخل التطبيق من يوتيوب وتعود ملكيتها لأصحابها. لو فيديو مش بيفتح، اضغط "افتح على يوتيوب".</div>';
    html += '</div>';
    return html;
  }

  function vrow(v) {
    return '<a class="vrow" href="#/w/' + esc(v.id) + '">' +
      '<div class="thumb">' + thumbHTML(v) + (v.secs ? '<span class="dur">' + dur(v.secs) + '</span>' : '') + '</div>' +
      '<div class="meta"><b>' + esc(v.title) + '</b>' +
      '<small>' + esc(v.channel || '') + ' · ' + views(v.views) + '</small></div></a>';
  }

  function screenTopic(id) {
    var t = topicById(id);
    if (!t) return appbar(B.name) + '<div class="wrap"><div class="empty">القسم غير موجود</div></div>';
    var vs = (id === 'tiktok') ? tiktokVideos() : videosOf(id);
    var html = appbar(t.title, vs.length + ' فيديو');
    html += '<div class="wrap"><div class="tagline" style="margin-bottom:12px">' + esc(t.desc) + '</div>';
    html += vs.length ? vs.map(vrow).join('') : '<div class="empty">لا يوجد فيديوهات في هذا القسم بعد</div>';
    html += '</div>';
    return html;
  }

  function screenWatch(vid) {
    var v = findVideo(vid);
    if (!v) return appbar(B.name) + '<div class="wrap"><div class="empty">الفيديو غير متاح</div></div>';
    var cs = commentsFor(vid);
    var html = appbar(v.topicTitle, v.channel || '');
    if (isTT(v)) {
      html += '<div class="player tt"><iframe src="https://www.tiktok.com/player/v1/' + encodeURIComponent(v.id) +
        '?embed_from=oembed&music_info=1&description=1&autoplay=1&muted=1&rel=0" ' +
        'allow="encrypted-media; picture-in-picture; fullscreen; autoplay; clipboard-write" ' +
        'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    } else {
      html += '<div class="player"><iframe src="https://www.youtube.com/embed/' + encodeURIComponent(vid) +
        '?rel=0&playsinline=1&modestbranding=1&hl=ar" allow="encrypted-media; picture-in-picture; fullscreen" ' +
        'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    }
    html += '<div class="watchmeta">';
    html += '<h2>' + esc(v.title) + '</h2>';
    html += '<div class="m">' + esc(v.channel || '') + (v.secs ? ' · ' + dur(v.secs) : '') +
      (v.views ? ' · ' + views(v.views) : '') + '</div>';
    html += '<div class="actions">' +
      '<button class="btn" data-act="yt" data-id="' + esc(vid) + '">' + (isTT(v) ? 'افتح على تيك توك' : 'افتح على يوتيوب') + '</button>' +
      '<button class="btn" data-act="share" data-id="' + esc(vid) + '">مشاركة</button>' +
      '<button class="btn" data-act="copy" data-id="' + esc(vid) + '">نسخ الرابط</button>' +
      '</div></div>';

    html += '<div class="wrap">';
    html += '<div class="h2"><span class="dot"></span>التعليقات (' + cs.length + ')</div>';
    html += '<form class="card" data-form="comment" data-vid="' + esc(vid) + '">' +
      '<div class="field"><label>اسمك (اختياري)</label><input name="name" maxlength="40" placeholder="زائر"></div>' +
      '<div class="field"><label>تعليقك</label><textarea name="text" required maxlength="600" placeholder="اكتب رأيك أو سؤالك"></textarea></div>' +
      '<button class="btn primary" type="submit">نشر التعليق</button></form>';

    if (!cs.length) {
      html += '<div class="empty">لا يوجد تعليقات بعد. كن أول من يعلّق.</div>';
    } else {
      html += cs.map(function (c) {
        return '<div class="comment"><div class="top"><span class="who">' + esc(c.name || 'زائر') + '</span>' +
          '<span class="when">' + when(c.ts) + '</span></div>' +
          '<div class="body">' + esc(c.text) + '</div>' +
          (modActive() ? '<div style="margin-top:8px"><button class="btn small danger" data-act="delcomment" data-id="' + esc(c.id) + '">حذف التعليق</button></div>' : '') +
          '</div>';
      }).join('');
    }
    html += '</div>';
    return html;
  }

  function screenSessions() {
    var html = appbar('احجز جلسة', 'دعم نفسي · استشارات · توعية');
    html += '<div class="wrap">';
    html += '<div class="card"><h3>جلسة دعم نفسي</h3><p>مساحة آمنة للكلام والتفريغ مع متابعة أسبوعية.</p></div>';
    html += '<div class="card"><h3>جلسة استشارة فردية</h3><p>تركيز على مشكلة محددة: علاقة، تعلق، قلق، أو قرار صعب.</p></div>';
    html += '<div class="card"><h3>جلسة توعية</h3><p>جلسة تعريفية عن أنماط الاضطرابات الشخصية والعلاقات السامة والتشافي.</p></div>';
    html += '<div class="note">الأسعار والمواعيد تُحدد بعد إرسال الطلب. مفيش دفع داخل التطبيق.</div>';
    html += '<form class="card" data-form="booking">' +
      '<h3>طلب حجز</h3>' +
      '<div class="field"><label>الاسم</label><input name="name" required maxlength="60"></div>' +
      '<div class="field"><label>رقم التواصل (واتساب / تيليجرام)</label><input name="contact" required maxlength="60" inputmode="tel"></div>' +
      '<div class="field"><label>نوع الجلسة</label><select name="type">' +
      '<option>جلسة دعم نفسي</option><option>جلسة استشارة فردية</option><option>جلسة توعية</option></select></div>' +
      '<div class="field"><label>اليوم والوقت المناسب</label><input name="when" maxlength="80" placeholder="مثال: السبت بعد العصر"></div>' +
      '<div class="field"><label>ملاحظات (اختياري)</label><textarea name="notes" maxlength="500"></textarea></div>' +
      '<button class="btn primary" type="submit">إرسال الطلب</button></form>';
    html += '<div id="after-booking"></div>';
    html += '</div>';
    return html;
  }

  function screenAds() {
    var html = appbar('أعلن معنا', 'مساحات إعلانية داخل التطبيق');
    html += '<div class="wrap">';
    html += '<div class="card"><h3>باقة أساسية</h3><p>ظهور البراند في قسم مخصص داخل التطبيق لمدة محددة.</p></div>';
    html += '<div class="card"><h3>باقة متوسطة</h3><p>ظهور في القسم المخصص + ذكر داخل المحتوى.</p></div>';
    html += '<div class="card"><h3>باقة متقدمة</h3><p>حملة كاملة: ظهور مستمر + محتوى مخصص للبراند.</p></div>';
    html += '<div class="note">التفاصيل والأسعار بالتواصل. اكتب طلبك وهيتم الرد عليك.</div>';
    html += '<form class="card" data-form="ad">' +
      '<h3>طلب إعلان</h3>' +
      '<div class="field"><label>اسم البراند / الحساب</label><input name="brand" required maxlength="60"></div>' +
      '<div class="field"><label>رابط الحساب أو الموقع</label><input name="link" maxlength="120"></div>' +
      '<div class="field"><label>رقم أو بريد التواصل</label><input name="contact" required maxlength="80"></div>' +
      '<div class="field"><label>الباقة</label><select name="pack">' +
      '<option>أساسية</option><option>متوسطة</option><option>متقدمة</option><option>مش متأكد</option></select></div>' +
      '<div class="field"><label>الميزانية التقريبية (اختياري)</label><input name="budget" maxlength="40"></div>' +
      '<div class="field"><label>تفاصيل الطلب</label><textarea name="details" maxlength="500"></textarea></div>' +
      '<button class="btn primary" type="submit">إرسال الطلب</button></form>';
    html += '<div id="after-ad"></div>';
    html += '</div>';
    return html;
  }

  function screenSettings() {
    var html = appbar('الإعدادات', B.name + ' ' + B.version);
    html += '<div class="wrap">';
    html += '<a class="card" href="#/mod" style="display:block"><div class="row"><h3>منطقة المشرفة</h3><span class="badge">خاصة</span></div>' +
      '<p>إدارة التعليقات والحجوزات والإعلانات والفيديوهات. محمية بكلمة سر خاصة بك.</p></a>';
    html += '<div class="card"><h3>مشاركة التطبيق</h3><p>ابعت لينك التطبيق لأي حد.</p>' +
      '<div class="actions"><button class="btn small" data-act="shareapp">مشاركة</button></div></div>';
    html += '<div class="card"><h3>عن التطبيق</h3>' +
      '<p>مكتبة فيديوهات عن علم النفس، أنماط الاضطرابات الشخصية وعلاجها، الانعكاسات، التشافي والتعافي من العلاقات السامة، وفك التعلق.</p>' +
      '<div class="hr"></div>' +
      '<div class="kv"><span>الإصدار</span><b>' + esc(B.version) + '</b></div>' +
      '<div class="kv"><span>التواصل</span><b>' + esc(B.email) + '</b></div></div>';
    html += '<div class="card"><h3>بياناتك</h3><p>التعليقات والحجوزات والإعلانات محفوظة على هذا الجهاز فقط.</p>' +
      '<div class="actions"><button class="btn small danger" data-act="wipe">مسح بياناتي</button></div></div>';
    html += '</div>';
    return html;
  }

  function screenMod() {
    if (!NATIVE) {
      return appbar('منطقة المشرفة') + '<div class="wrap"><div class="empty">الإعدادات غير متاحة على هذا الجهاز.</div></div>';
    }
    if (!modActive()) return screenGate();

    var tab = MOD.tab;
    var html = appbar('منطقة المشرفة', 'تحكم كامل في التطبيق');
    html += '<div class="wrap">';
    html += '<div class="tabs">' +
      tabBtn('overview', 'نظرة عامة') + tabBtn('comments', 'التعليقات') + tabBtn('bookings', 'الحجوزات') +
      tabBtn('ads', 'الإعلانات') + tabBtn('videos', 'الفيديوهات') + tabBtn('settings', 'الأمان') + '</div>';

    if (tab === 'overview') html += modOverview();
    if (tab === 'comments') html += modComments();
    if (tab === 'bookings') html += modBookings();
    if (tab === 'ads') html += modAds();
    if (tab === 'videos') html += modVideos();
    if (tab === 'settings') html += modSettings();
    html += '</div>';
    return html;
  }
  function tabBtn(id, label) {
    return '<button class="' + (MOD.tab === id ? 'on' : '') + '" data-act="modtab" data-tab="' + id + '">' + label + '</button>';
  }

  function lockSvg() {
    return '<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#FF6FA5" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="4" y="10" width="16" height="11" rx="3"></rect>' +
      '<path d="M8 10V7a4 4 0 0 1 8 0v3"></path><circle cx="12" cy="15.5" r="1.6"></circle>' +
      '</svg>';
  }
  function screenGate() {
    var has = false;
    try { has = !!NATIVE.hasPass(); } catch (e) { has = false; }
    var html = appbar('منطقة المشرفة', 'دخول خاص');
    html += '<div class="wrap"><div class="lock">';
    if (!has) {
      html += '<div class="big">' + lockSvg() + '</div><h2 style="margin:0 0 6px">اعملي كلمة سر المشرفة</h2>' +
        '<p class="tagline" style="margin-bottom:14px">دي أول مرة تفتحي فيها المنطقة دي. الكلمة بتتخزن مشفرة على الجهاز ومحدش يقدر يشوفها، حتى أنا.</p>';
      html += '<form data-form="setpass">' +
        '<div class="field"><label>كلمة السر (6 حروف على الأقل)</label><input name="p1" type="password" required minlength="6" autocomplete="new-password"></div>' +
        '<div class="field"><label>تأكيد كلمة السر</label><input name="p2" type="password" required minlength="6" autocomplete="new-password"></div>' +
        '<button class="btn primary" type="submit" style="width:100%;justify-content:center">حفظ وفتح المنطقة</button></form>';
      html += '<div class="note" style="margin-top:14px;text-align:right">احفظي الكلمة في مكان آمن. لو نسيتيها، الطريقة الوحيدة للدخول تاني هي مسح بيانات التطبيق، وده بيمسح كل سجلاتك.</div>';
    } else {
      html += '<div class="big">' + lockSvg() + '</div><h2 style="margin:0 0 6px">كلمة سر المشرفة</h2>' +
        '<p class="tagline" style="margin-bottom:14px">ادخلي كلمة السر للوصول إلى لوحة التحكم.</p>';
      html += '<form data-form="unlock">' +
        '<div class="field"><label>كلمة السر</label><input name="p" type="password" required autocomplete="current-password"></div>' +
        '<button class="btn primary" type="submit" style="width:100%;justify-content:center">دخول</button></form>';
    }
    html += '</div></div>';
    return html;
  }

  function modOverview() {
    var comments = DB.comments.length, bookings = DB.bookings.length, ads = DB.ads.length;
    var vids = allVideos().length;
    return '<div class="card"><div class="kv"><span>فيديوهات منشورة</span><b>' + vids + '</b></div>' +
      '<div class="kv"><span>تعليقات</span><b>' + comments + '</b></div>' +
      '<div class="kv"><span>طلبات حجز</span><b>' + bookings + '</b></div>' +
      '<div class="kv"><span>طلبات إعلانات</span><b>' + ads + '</b></div></div>' +
      '<div class="note">البيانات دي على الجهاز ده بس. تعليقات الناس على أجهزتهم مش بتوصل هنا غير لما يبقى في سيرفر مشترك.</div>';
  }

  function modComments() {
    var cs = DB.comments.slice().sort(function (a, b) { return b.ts - a.ts; });
    if (!cs.length) return '<div class="empty">لا يوجد تعليقات</div>';
    return cs.map(function (c) {
      var v = findVideo(c.vid);
      return '<div class="comment"><div class="top"><span class="who">' + esc(c.name || 'زائر') + '</span>' +
        '<span class="when">' + when(c.ts) + '</span></div>' +
        '<div class="body">' + esc(c.text) + '</div>' +
        '<div class="tagline" style="margin-top:6px">على: ' + esc(v ? v.title : c.vid) + '</div>' +
        '<div class="actions"><button class="btn small danger" data-act="delcomment" data-id="' + esc(c.id) + '">حذف</button>' +
        '<button class="btn small" data-act="hidevid" data-id="' + esc(c.vid) + '">إخفاء الفيديو</button></div></div>';
    }).join('');
  }

  function modBookings() {
    var bs = DB.bookings.slice().sort(function (a, b) { return b.ts - a.ts; });
    if (!bs.length) return '<div class="empty">لا يوجد طلبات حجز</div>';
    return bs.map(function (b) {
      return '<div class="card"><div class="row"><h3>' + esc(b.name) + '</h3><span class="badge">' + esc(b.type) + '</span></div>' +
        '<div class="kv"><span>التواصل</span><b>' + esc(b.contact) + '</b></div>' +
        '<div class="kv"><span>الوقت المطلوب</span><b>' + esc(b.when || '—') + '</b></div>' +
        (b.notes ? '<p style="margin-top:6px">' + esc(b.notes) + '</p>' : '') +
        '<div class="tagline" style="margin-top:6px">' + when(b.ts) + '</div>' +
        '<div class="actions"><button class="btn small danger" data-act="delbooking" data-id="' + esc(b.id) + '">حذف</button></div></div>';
    }).join('');
  }

  function modAds() {
    var as = DB.ads.slice().sort(function (a, b) { return b.ts - a.ts; });
    if (!as.length) return '<div class="empty">لا يوجد طلبات إعلانات</div>';
    return as.map(function (a) {
      return '<div class="card"><div class="row"><h3>' + esc(a.brand) + '</h3><span class="badge">' + esc(a.pack) + '</span></div>' +
        '<div class="kv"><span>التواصل</span><b>' + esc(a.contact) + '</b></div>' +
        (a.link ? '<div class="kv"><span>الرابط</span><b>' + esc(a.link) + '</b></div>' : '') +
        (a.budget ? '<div class="kv"><span>الميزانية</span><b>' + esc(a.budget) + '</b></div>' : '') +
        (a.details ? '<p style="margin-top:6px">' + esc(a.details) + '</p>' : '') +
        '<div class="tagline" style="margin-top:6px">' + when(a.ts) + '</div>' +
        '<div class="actions"><button class="btn small danger" data-act="delad" data-id="' + esc(a.id) + '">حذف</button></div></div>';
    }).join('');
  }

  function modVideos() {
    var html = '<div class="card"><h3>إضافة فيديو</h3>' +
      '<form data-form="addvideo">' +
      '<div class="field"><label>القسم</label><select name="topic">' +
      TOPICS.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.title) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label>لينك يوتيوب أو تيك توك أو رقم الفيديو</label><input name="url" required placeholder="https://youtu.be/... أو https://www.tiktok.com/@user/video/..."></div>' +
      '<div class="field"><label>عنوان الفيديو</label><input name="title" required maxlength="120"></div>' +
      '<div class="field"><label>اسم القناة (اختياري)</label><input name="channel" maxlength="60"></div>' +
      '<button class="btn primary" type="submit">إضافة</button>' +
      '<div class="note" style="margin-top:10px">لينك تيك توك لازم يكون بالشكل الكامل (tiktok.com/@user/video/...). الروابط المختصرة vm.tiktok.com مش بتشتغل.</div>' +
      '</form></div>';

    TOPICS.forEach(function (t) {
      var list = videosOf(t.id);
      var hidden = DB.hidden.length ? DB.hidden.map(function (h) { return findVideoRaw(h); }).filter(Boolean) : [];
      html += '<div class="h2"><span class="dot"></span>' + esc(t.title) + ' (' + list.length + ')</div>';
      if (!list.length) html += '<div class="empty">لا يوجد فيديوهات</div>';
      list.forEach(function (v) {
        html += '<div class="vrow" style="cursor:default">' +
          '<div class="thumb">' + thumbHTML(v) + '</div>' +
          '<div class="meta"><b>' + esc(v.title) + '</b><small>' + esc(v.channel || '') + '</small>' +
          '<div class="actions"><button class="btn small" data-act="hidevid" data-id="' + esc(v.id) + '">إخفاء</button>' +
          (v.custom ? '<button class="btn small danger" data-act="delvideo" data-id="' + esc(v.id) + '">حذف</button>' : '') +
          '</div></div></div>';
      });
    });
    return html;
  }
  function findVideoRaw(id) {
    var t = null;
    TOPICS.forEach(function (tp) { tp.videos.forEach(function (v) { if (v.id === id) t = v; }); });
    DB.custom.forEach(function (v) { if (v.id === id) t = v; });
    return t;
  }

  function modSettings() {
    return '<div class="card"><h3>تغيير كلمة السر</h3>' +
      '<form data-form="changepass">' +
      '<div class="field"><label>كلمة السر الحالية</label><input name="old" type="password" required></div>' +
      '<div class="field"><label>كلمة السر الجديدة</label><input name="p1" type="password" required minlength="6"></div>' +
      '<div class="field"><label>تأكيد الجديدة</label><input name="p2" type="password" required minlength="6"></div>' +
      '<button class="btn primary" type="submit">تغيير</button></form></div>' +
      '<div class="card"><h3>النسخ الاحتياطي</h3><p>تصدير كل بيانات التطبيق كنص.</p>' +
      '<div class="actions"><button class="btn small" data-act="export">تصدير</button>' +
      '<button class="btn small danger" data-act="wipe">مسح كل البيانات</button></div></div>' +
      '<div class="card"><h3>الجلسة</h3><div class="actions">' +
      '<button class="btn small" data-act="lockmod">قفل المنطقة</button></div></div>';
  }

  /* ---------------- render ---------------- */
  function render() {
    var h = location.hash || '#/';
    var parts = h.replace(/^#\/?/, '').split('/');
    var page = parts[0] || '';
    var html;
    if (page === '') html = screenHome();
    else if (page === 't') html = screenTopic(parts[1]);
    else if (page === 'w') html = screenWatch(parts[1]);
    else if (page === 'sessions') html = screenSessions();
    else if (page === 'ads') html = screenAds();
    else if (page === 'settings') html = screenSettings();
    else if (page === 'mod') html = screenMod();
    else html = screenHome();
    app.innerHTML = html;
    nav();
    try { var sc = document.getElementById('app'); if (sc) sc.scrollTop = 0; } catch (e) { }
    try {
      var onTab = document.querySelector('.tabs .on');
      var tabsEl = document.querySelector('.tabs');
      if (onTab && tabsEl) tabsEl.scrollLeft = onTab.offsetLeft - tabsEl.clientWidth / 2 + onTab.clientWidth / 2;
    } catch (e) { }
    var q = document.getElementById('q');
    if (q) {
      q.addEventListener('input', function () {
        searchQ = q.value;
        var pos = q.selectionStart;
        render();
        var nq = document.getElementById('q');
        if (nq) { nq.focus(); try { nq.setSelectionRange(pos, pos); } catch (e) { } }
      });
    }
  }

  /* ---------------- actions ---------------- */
  function ytLink(id) { return 'https://www.youtube.com/watch?v=' + encodeURIComponent(id); }

  app.addEventListener('click', function (ev) {
    var el = closestEl(ev.target, '[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    var id = el.getAttribute('data-id');

    if (act === 'yt') { ev.preventDefault(); openExt(watchUrl(findVideo(id))); }
    if (act === 'share') {
      ev.preventDefault();
      var v = findVideo(id);
      var txt = (v ? v.title + '\n' : '') + watchUrl(v);
      try { NATIVE ? NATIVE.share(txt) : toast('غير متاح'); } catch (e) { }
    }
    if (act === 'copy') {
      ev.preventDefault();
      var link = watchUrl(findVideo(id));
      try {
        var ta = document.createElement('textarea');
        ta.value = link; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
        toast('تم نسخ الرابط');
      } catch (e) { toast(link); }
    }
    if (act === 'shareapp') {
      ev.preventDefault();
      try { NATIVE ? NATIVE.share('تطبيق ' + B.name + ' - ' + B.tagline) : toast('غير متاح'); } catch (e) { }
    }
    if (act === 'delcomment') {
      ev.preventDefault();
      if (!modActive()) return;
      DB.comments = DB.comments.filter(function (c) { return c.id !== id; });
      saveDB(); toast('تم حذف التعليق'); render();
    }
    if (act === 'hidevid') {
      ev.preventDefault();
      if (!modActive()) return;
      if (DB.hidden.indexOf(id) === -1) DB.hidden.push(id);
      saveDB(); toast('تم إخفاء الفيديو'); render();
    }
    if (act === 'delvideo') {
      ev.preventDefault();
      if (!modActive()) return;
      DB.custom = DB.custom.filter(function (v) { return v.id !== id; });
      saveDB(); toast('تم حذف الفيديو'); render();
    }
    if (act === 'delbooking') {
      ev.preventDefault();
      if (!modActive()) return;
      DB.bookings = DB.bookings.filter(function (b) { return b.id !== id; });
      saveDB(); toast('تم حذف الطلب'); render();
    }
    if (act === 'delad') {
      ev.preventDefault();
      if (!modActive()) return;
      DB.ads = DB.ads.filter(function (a) { return a.id !== id; });
      saveDB(); toast('تم حذف الطلب'); render();
    }
    if (act === 'modtab') {
      ev.preventDefault();
      MOD.tab = el.getAttribute('data-tab');
      render();
    }
    if (act === 'lockmod') {
      ev.preventDefault();
      modLock(); toast('تم قفل منطقة المشرفة'); render();
    }
    if (act === 'export') {
      ev.preventDefault();
      if (!modActive()) return;
      try { NATIVE ? NATIVE.share(JSON.stringify(DB, null, 1)) : toast('غير متاح'); } catch (e) { }
    }
    if (act === 'wipe') {
      ev.preventDefault();
      if (!window.confirm('متأكدة؟ هيتم مسح التعليقات والحجوزات والإعلانات والفيديوهات المضافة من الجهاز.')) return;
      DB = JSON.parse(JSON.stringify(BLANK));
      try { if (NATIVE) NATIVE.clearData(); } catch (e) { }
      saveDB(); toast('تم المسح'); render();
    }
  });

  function withMaybe(fn, ok, err) {
    var v;
    try { v = fn(); } catch (e) { if (err) err(e); return; }
    if (v && typeof v.then === 'function') { v.then(ok, function (e) { if (err) err(e); }); }
    else ok(v);
  }
  function openExt(url) {
    var ok = false;
    try { ok = NATIVE ? NATIVE.openUrl(url) : false; } catch (e) { ok = false; }
    if (!ok) { try { window.open(url, '_blank'); } catch (e) { } }
  }

  app.addEventListener('submit', function (ev) {
    var form = closestEl(ev.target, '[data-form]');
    if (!form) return;
    ev.preventDefault();
    var kind = form.getAttribute('data-form');
    var f = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name) f[el.name] = (el.value || '').trim();
    });

    if (kind === 'comment') {
      if (!f.text) return;
      DB.comments.push({ id: uid(), vid: form.getAttribute('data-vid'), name: f.name || 'زائر', text: f.text, ts: Date.now() });
      saveDB(); toast('تم نشر التعليق'); render();
      return;
    }

    if (kind === 'booking') {
      var b = { id: uid(), name: f.name, contact: f.contact, type: f.type, when: f.when, notes: f.notes, ts: Date.now() };
      DB.bookings.push(b); saveDB();
      form.reset();
      var box = document.getElementById('after-booking');
      if (box) box.innerHTML = afterBox('تم حفظ طلب الحجز على الجهاز',
        'لسه محتاج يتوصل لصاحبة التطبيق. اضغط إرسال بالبريد ليبعتلك الطلب جاهز.', mailBody('طلب حجز جلسة', b));
      toast('تم حفظ الطلب');
      return;
    }

    if (kind === 'ad') {
      var a = { id: uid(), brand: f.brand, link: f.link, contact: f.contact, pack: f.pack, budget: f.budget, details: f.details, ts: Date.now() };
      DB.ads.push(a); saveDB();
      form.reset();
      var box2 = document.getElementById('after-ad');
      if (box2) box2.innerHTML = afterBox('تم حفظ طلب الإعلان على الجهاز',
        'لسه محتاج يتوصل لصاحبة التطبيق. اضغط إرسال بالبريد ليبعتلك الطلب جاهز.', mailBody('طلب إعلان', a));
      toast('تم حفظ الطلب');
      return;
    }

    if (kind === 'setpass') {
      if (f.p1 !== f.p2) { toast('كلمتا السر غير متطابقتين'); return; }
      withMaybe(function () { return NATIVE.setPass(f.p1); }, function (r) {
        if (r && String(r).length > 20) { MOD.token = r; toast('تم إنشاء كلمة السر'); render(); }
        else if (r === 'SHORT') toast('كلمة السر قصيرة');
        else if (r === 'EXISTS') { toast('في كلمة سر موجودة بالفعل'); render(); }
        else toast('تعذر الحفظ، حاولي تاني');
      }, function () { toast('تعذر الحفظ، حاولي تاني'); });
      return;
    }

    if (kind === 'unlock') {
      withMaybe(function () { return NATIVE.unlock(f.p); }, function (res) {
        res = res || '';
        if (res.indexOf('BAD:') === 0) { toast('كلمة السر غلط. باقي ' + res.split(':')[1] + ' محاولات'); return; }
        if (res.indexOf('WAIT:') === 0) { toast('محاولات كثيرة. استني ' + res.split(':')[1] + ' ثانية'); return; }
        if (res.indexOf('NOPASS') === 0) { toast('مفيش كلمة سر، اعملي واحدة'); render(); return; }
        if (res.length > 20) { MOD.token = res; MOD.tab = 'overview'; toast('أهلاً بيكي'); render(); return; }
        toast('تعذر الدخول');
      }, function () { toast('تعذر الدخول'); });
      return;
    }

    if (kind === 'changepass') {
      if (f.p1 !== f.p2) { toast('كلمتا السر غير متطابقتين'); return; }
      withMaybe(function () { return NATIVE.changePass(f.old, f.p1); }, function (r2) {
        if (r2 === 'OK') { form.reset(); toast('تم تغيير كلمة السر'); }
        else if (r2 === 'SHORT') toast('الجديدة قصيرة (6 على الأقل)');
        else if (r2 && String(r2).indexOf('BAD:') === 0) toast('كلمة السر الحالية غلط');
        else toast('تعذر التغيير');
      }, function () { toast('تعذر التغيير'); });
      return;
    }

    if (kind === 'addvideo') {
      if (!modActive()) return;
      var parsed = parseVideoInput(f.url);
      if (!parsed) { toast('اللينك غير صالح'); return; }
      if (f.topic === 'tiktok' && parsed.platform !== 'tiktok') { toast('قسم تيك توك للينكات تيك توك بس'); return; }
      var entry = {
        id: parsed.id, title: f.title, channel: f.channel || parsed.channel || '',
        secs: 0, views: 0, topic: f.topic, added: Date.now()
      };
      if (parsed.platform === 'tiktok') { entry.platform = 'tiktok'; entry.url = parsed.url; }
      DB.custom.push(entry);
      var hi = DB.hidden.indexOf(parsed.id);
      if (hi >= 0) DB.hidden.splice(hi, 1);
      saveDB(); form.reset(); toast('تم إضافة الفيديو'); render();
      return;
    }
  });

  function mailBody(kind, obj) {
    var lines = [kind, ''];
    Object.keys(obj).forEach(function (k) {
      if (k === 'id' || k === 'ts') return;
      if (!obj[k]) return;
      var label = { name: 'الاسم', contact: 'التواصل', type: 'النوع', when: 'الوقت', notes: 'ملاحظات',
        brand: 'البراند', link: 'الرابط', pack: 'الباقة', budget: 'الميزانية', details: 'التفاصيل' }[k] || k;
      lines.push(label + ': ' + obj[k]);
    });
    lines.push('', 'التاريخ: ' + new Date(obj.ts).toLocaleString('ar-EG'));
    return lines.join('\n');
  }
  function afterBox(title, note, body) {
    var mail = 'mailto:' + (B.email || '') + '?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
    return '<div class="card"><h3>' + esc(title) + '</h3><p>' + esc(note) + '</p>' +
      '<div class="actions"><button class="btn primary" data-act="mailto" data-url="' + esc(mail) + '">إرسال بالبريد</button>' +
      '<button class="btn" data-act="copytxt" data-text="' + esc(body) + '">نسخ الطلب</button></div></div>';
  }
  app.addEventListener('click', function (ev) {
    var el = closestEl(ev.target, '[data-act="mailto"],[data-act="copytxt"]');
    if (!el) return;
    ev.preventDefault();
    if (el.getAttribute('data-act') === 'mailto') openExt(el.getAttribute('data-url'));
    else {
      try {
        var ta = document.createElement('textarea');
        ta.value = el.getAttribute('data-text');
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
        toast('تم نسخ الطلب');
      } catch (e) { }
    }
  });

  /* ---------------- lifecycle ---------------- */
  window.__back = function () {
    var h = location.hash || '#/';
    if (h && h !== '#/' && h !== '') { history.back(); return true; }
    return false;
  };
  window.__onPause = function () {
    if (MOD.token) {
      modLock();
      if ((location.hash || '').indexOf('#/mod') === 0) render();
    }
  };
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && MOD.token) {
      modLock();
      if ((location.hash || '').indexOf('#/mod') === 0) render();
    }
  });

  try { document.title = B.name; } catch (e) { }
  loadDB();
  render();
})();
