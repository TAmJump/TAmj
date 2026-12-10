/* EVERY VOICE MATTERS. — 下層ページの動き */
(function () {
  'use strict';
  var API = 'https://voice-api.115en.com';
  var BASE = (document.querySelector('meta[name=evm-base]') || {}).content || './';
  var PAGE = document.body.getAttribute('data-page');
  var D = window.EVM_I18N, LANGS = window.EVM_LANGS;

  /* ---- 言語 ---- */
  function pickLang() {
    try { var s = localStorage.getItem('evm-lang'); if (s && D[s]) return s; } catch (e) {}
    var nav = (navigator.languages || [navigator.language || 'ja']);
    for (var i = 0; i < nav.length; i++) {
      var l = (nav[i] || '').toLowerCase();
      if (l.indexOf('zh') === 0) return (l.indexOf('tw') > 0 || l.indexOf('hk') > 0 || l.indexOf('hant') > 0) ? 'zh-Hant' : 'zh-Hans';
      if (l === 'tl' || l.indexOf('fil') === 0 || l.indexOf('tl-') === 0) return 'fil';
      var b = l.split('-')[0]; if (D[b]) return b;
    }
    return 'ja';
  }
  var LANG = PAGE === 'admin' ? 'ja' : pickLang();   // 管理画面は運営者専用のため日本語固定
  function t(k) { return (D[LANG] && D[LANG][k]) || D.ja[k] || k; }
  function setLang(l) { LANG = l; try { localStorage.setItem('evm-lang', l); } catch (e) {} document.documentElement.lang = l; render(); }

  /* ---- 認証 ---- */
  /* ログインの鍵は HttpOnly Cookie（画面のJavaScriptからは読めない）。ここで持つのは「ログイン中」の表示用フラグだけ */
  function token() { try { return localStorage.getItem('evm-in') === '1'; } catch (e) { return false; } }
  function setToken() { try { localStorage.setItem('evm-in', '1'); } catch (e) {} }
  function clearToken() { try { localStorage.removeItem('evm-in'); localStorage.removeItem('evm-token'); } catch (e) {} }
  function loginUrl(r) { return API + '/auth/line/start?r=' + r + '&lang=' + encodeURIComponent(LANG); }

  function api(path, opt) {
    opt = opt || {};
    var h = opt.body ? { 'content-type': 'application/json' } : {};
    return fetch(API + path, { method: opt.method || 'GET', headers: h, credentials: 'include', body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (r.status === 401) { var was = token(); clearToken(); if (was) header(); } if (!r.ok) { var e = new Error(j.error || 'server_error'); e.code = j.error || 'server_error'; e.status = r.status; throw e; } return j; }); });
  }
  function me() { return api('/api/me').then(function (j) { if (!token()) { setToken(); header(); } return j; }); }
  function errText(e) { var k = 'e_' + (e && e.code); var v = t(k); return v === k ? t('err') : v; }

  /* ---- 小道具 ---- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  var app = function () { return $('#app'); };

  function header() {
    var opts = LANGS.map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === LANG ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('');
    var logged = !!token();
    if (PAGE === 'admin') { $('#tools').innerHTML = logged ? '<button class="pill sm ghost" id="logout" type="button">' + esc(t('logout')) + '</button>' : ''; } else
    $('#tools').innerHTML = '<label class="sr" for="lang" style="position:absolute;left:-999px">' + esc(t('lang')) + '</label><select id="lang" aria-label="' + esc(t('lang')) + '">' + opts + '</select>' +
      (logged ? '<button class="pill sm ghost" id="logout" type="button">' + esc(t('logout')) + '</button>' : '');
    if ($('#lang')) $('#lang').onchange = function () { setLang(this.value); };
    if (logged) $('#logout').onclick = function () { api('/api/logout', { method: 'POST', body: {} }).catch(function () {}).then(function () { clearToken(); render(); }); };
    var items = [['about', 'ABOUT', 'nav_about'], ['cases', 'CASES', 'nav_cases'], ['submit', 'VOICE', 'nav_voice'], ['report', 'REPORT', 'nav_report'], ['activity', 'ACTIVITY', 'nav_activity'], ['profile', 'PROFILE', 'nav_profile'], ['contact', 'CONTACT', 'nav_contact']];
    $('#subnav').innerHTML = '<a href="' + BASE + '">TOP<span>' + esc(t('nav_top')) + '</span></a>' + items.map(function (x) { return '<a href="' + BASE + x[0] + '/"' + (x[0] === PAGE ? ' class="on" aria-current="page"' : '') + '>' + x[1] + '<span>' + esc(t(x[2])) + '</span></a>'; }).join('');
    document.querySelectorAll('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
    var note = $('#langnote'); if (note) { var ln = (D[LANG] && D[LANG].lang_note) || ''; note.textContent = ln; note.hidden = LANG === 'ja' || !ln; }
  }

  function loginBox(r) {
    return '<div class="box"><h2>' + esc(t('login_need')) + '</h2><p>' + esc(t('login_note')) + '</p><div class="acts"><a class="pill line" href="' + loginUrl(r) + '">' + esc(t('login_btn')) + '</a></div></div>';
  }
  var OCC = '<datalist id="occ">' + '<option value="経営者・役員"><option value="管理職・責任者"><option value="事業責任者"><option value="会社員（事務）"><option value="会社員（営業）"><option value="会社員（技術・IT）"><option value="公務員"><option value="医師"><option value="歯科医師"><option value="看護師"><option value="准看護師"><option value="薬剤師"><option value="救急救命士"><option value="リハビリ職（PT・OT・ST）"><option value="介護職"><option value="ケアマネジャー"><option value="相談員・ソーシャルワーカー"><option value="医療事務"><option value="保育士・教員"><option value="士業（弁護士・税理士など）"><option value="販売・接客"><option value="飲食"><option value="製造"><option value="建設"><option value="運輸・物流"><option value="清掃・警備"><option value="自営業"><option value="パート・アルバイト"><option value="学生"><option value="その他">' + '</datalist>';
  var FIELD = { nickname: 'f_nickname', age_band: 'f_age', gender: 'f_gender', nationality: 'f_nationality', prefecture: 'f_pref', municipality: 'f_muni', live_nerima: 'f_elig', work_nerima: 'f_elig', work_status: 'f_ws', affiliations: 'f_aff', locale: 'f_locale' };
  function fmtDate(s, time) { if (!s) return '—'; var d = new Date(s); if (isNaN(d)) return s; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + (time ? ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) : ''); }
  var CAT_KEYS = ['medical', 'care', 'work', 'beauty', 'build', 'trade', 'intl', 'consumer', 'edu', 'community', 'digital', 'finance', 'idea', 'other'];
  var CAT_ICON = {
    medical: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    care: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="1"/><path d="M9 7V4h6v3M3 12h18"/>',
    beauty: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.2 16 18 3M15.8 16 6 3"/>',
    build: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M18 5l2 2"/>',
    trade: '<path d="M6 3l6 8 6-8M12 11v10M7 13h10M7 17h10"/>',
    intl: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    consumer: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    edu: '<path d="M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z"/>',
    community: '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    digital: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4"/>',
    finance: '<path d="M3 10 12 4l9 6M5 10v9M19 10v9M9 10v9M15 10v9M3 21h18"/>',
    idea: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    other: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
  };
  function catGrid(cur) {
    return '<div class="catgrid" role="radiogroup">' + CAT_KEYS.map(function (k) {
      return '<label><input type="radio" name="category" value="' + k + '"' + (k === cur ? ' checked' : '') + ' required><span><svg viewBox="0 0 24 24" aria-hidden="true">' + CAT_ICON[k] + '</svg><b>' + esc(t('cat_' + k)) + '</b></span></label>';
    }).join('') + '</div>';
  }
  function opt(list, prefix, cur) { return '<option value="">' + esc(t('select')) + '</option>' + list.map(function (v) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(t(prefix + v)) + '</option>'; }).join(''); }
  function seg(name, list, prefix, cur) { return '<div class="seg" role="radiogroup">' + list.map(function (v) { return '<label><input type="radio" name="' + name + '" value="' + v + '"' + (v === cur ? ' checked' : '') + ' required><span>' + esc(t(prefix + v)) + '</span></label>'; }).join('') + '</div>'; }
  function lbl(k, req) { return '<label class="t" ><span>' + esc(t(k)) + '</span><i class="' + (req ? 'r' : '') + '">' + esc(t(req ? 'req' : 'opt')) + '</i></label>'; }

  /* ---- PROFILE ---- */
  function profile() {
    app().innerHTML = '<p>' + esc(t('loading')) + '</p>';
    me().then(function (j) {
      var m = j.me, first = m.status !== 'active';
      if (first && !m.open && !m.is_admin && !m.tester) { app().innerHTML = '<div class="box"><h2>' + esc(t('closed')) + '</h2></div>'; return; }
      var ages = ['10s', '20s', '30s', '40s', '50s', '60s', '70s', '80s+'];
      var locales = LANGS.map(function (l) { return l[0]; });
      app().innerHTML =
        '<p class="lead">' + esc(t('p_intro')) + '</p>' +
        (first ? '' : '<dl class="pdates"><div><dt>' + esc(t('p_registered')) + '</dt><dd>' + esc(fmtDate(m.registered_at)) + '</dd></div><div><dt>' + esc(t('p_updated')) + '</dt><dd>' + esc(fmtDate(m.profile_updated_at)) + '</dd></div></dl>') +
        '<form id="pf" novalidate>' +
        '<div class="f">' + lbl('f_nickname', 1) + '<input type="text" name="nickname" maxlength="30" required value="' + esc(m.nickname) + '"></div>' +
        '<div class="grid2"><div class="f">' + lbl('f_age', 1) + '<select name="age_band" required><option value="">' + esc(t('select')) + '</option>' + ages.map(function (a) { return '<option value="' + a + '"' + (a === m.age_band ? ' selected' : '') + '>' + esc(t('age_' + a)) + '</option>'; }).join('') + '<option value="na"' + (m.age_band === 'na' ? ' selected' : '') + '>' + esc(t('na')) + '</option></select></div>' +
        '<div class="f">' + lbl('f_gender', 1) + '<select name="gender" required><option value="">' + esc(t('select')) + '</option>' + ['male', 'female', 'other'].map(function (g) { return '<option value="' + g + '"' + (g === m.gender ? ' selected' : '') + '>' + esc(t('g_' + g)) + '</option>'; }).join('') + '<option value="na"' + (m.gender === 'na' ? ' selected' : '') + '>' + esc(t('na')) + '</option></select></div></div>' +
        '<div class="f agree" id="minorf"><label><input type="checkbox" name="minor_ok"' + (m.age_band === '10s' ? ' checked' : '') + '><span>' + esc(t('f_minor')) + '</span></label></div>' +
        '<div class="f">' + lbl('f_nationality', 1) + '<input type="text" name="nationality" maxlength="60" required list="nat" value="' + esc(m.nationality) + '"><datalist id="nat"><option value="日本"><option value="中国"><option value="韓国"><option value="ベトナム"><option value="フィリピン"><option value="ネパール"><option value="インドネシア"><option value="タイ"><option value="複数国籍"><option value="回答しない"></datalist></div>' +
        '<div class="grid2"><div class="f">' + lbl('f_pref', 1) + '<input type="text" name="prefecture" maxlength="20" required value="' + esc(m.prefecture || '東京都') + '"></div>' +
        '<div class="f">' + lbl('f_muni', 1) + '<input type="text" name="municipality" maxlength="40" required list="muni" value="' + esc(m.municipality) + '"><datalist id="muni"><option value="練馬区"></datalist></div></div>' +
        '<div class="f">' + lbl('f_elig', 1) + '<div class="checks"><label><input type="checkbox" name="live_nerima"' + (m.live_nerima ? ' checked' : '') + '><span>' + esc(t('f_live')) + '</span></label><label><input type="checkbox" name="work_nerima"' + (m.work_nerima ? ' checked' : '') + '><span>' + esc(t('f_work')) + '</span></label></div></div>' +
        '<div class="f">' + lbl('f_ws', 1) + '<select name="work_status" required>' + opt(['employed', 'self', 'student', 'retired', 'none', 'other'], 'ws_', m.work_status) + '</select></div>' +
        '<div id="workf"><p class="note">' + esc(t('f_aff_note')) + '</p><div id="affs"></div><button class="pill ghost sm" id="affadd" type="button">' + esc(t('f_aff_add')) + '</button>' + OCC + '</div>' +
        '<div class="f">' + lbl('f_locale', 1) + '<select name="locale" required>' + locales.map(function (l, i) { return '<option value="' + l + '"' + (l === (m.locale || LANG) ? ' selected' : '') + '>' + LANGS[i][1] + '</option>'; }).join('') + '<option value="other"' + (m.locale === 'other' ? ' selected' : '') + '>Other</option></select></div>' +
        (first ? '<div class="f agree"><label><input type="checkbox" name="agree_privacy"><span><a href="' + BASE + 'privacy.html" target="_blank">' + esc(t('privacy')) + '</a> — ' + esc(t('agree_p')) + '</span></label><label style="margin-top:8px"><input type="checkbox" name="agree_terms"><span><a href="' + BASE + 'terms.html" target="_blank">' + esc(t('terms')) + '</a> — ' + esc(t('agree_t')) + '</span></label></div>' : '') +
        '<div class="acts"><button class="pill" type="submit">' + esc(t('save')) + '</button></div><p class="msg" id="pmsg" role="status"></p></form>' +
        (first || !(m.history || []).length ? '' : '<h2 class="hh">' + esc(t('p_history')) + '</h2><div class="list">' + m.history.map(function (h) { return '<div class="it"><small>' + esc(fmtDate(h.at, true)) + '</small><span>' + h.fields.map(function (k) { return esc(t(FIELD[k] || k)); }).filter(function (x, i, arr) { return arr.indexOf(x) === i; }).join('・') + '</span><span class="tag' + (h.kind === 'create' ? ' on' : '') + '">' + esc(t('h_' + h.kind)) + '</span></div>'; }).join('') + '</div>') +
        (first ? '' : '<div class="acts" style="margin-top:48px;border-top:1px solid var(--line);padding-top:24px"><button class="pill ghost sm" id="wd" type="button">' + esc(t('withdraw')) + '</button></div>');
      var f = $('#pf');
      var affs = (m.affiliations && m.affiliations.length) ? m.affiliations : [{ employer: '', municipality: '', occupation: '' }];
      function affRow(a, i) {
        return '<fieldset class="aff"><legend>' + esc(t('f_aff')) + ' ' + (i + 1) + (i ? ' <button type="button" class="pill ghost sm" data-rm="' + i + '">' + esc(t('f_aff_rm')) + '</button>' : '') + '</legend>' +
          '<div class="f">' + lbl('f_employer', 1) + '<input type="text" class="a-emp" maxlength="100" value="' + esc(a.employer) + '"></div>' +
          '<div class="grid2"><div class="f">' + lbl('f_wmuni', 1) + '<input type="text" class="a-muni" maxlength="40" list="muni" value="' + esc(a.municipality) + '"></div>' +
          '<div class="f">' + lbl('f_occ', 1) + '<input type="text" class="a-occ" maxlength="60" list="occ" value="' + esc(a.occupation) + '"></div></div></fieldset>';
      }
      function readAffs() { return Array.prototype.map.call(document.querySelectorAll('#affs .aff'), function (el) { return { employer: el.querySelector('.a-emp').value.trim(), municipality: el.querySelector('.a-muni').value.trim(), occupation: el.querySelector('.a-occ').value.trim() }; }); }
      function drawAffs() {
        $('#affs').innerHTML = affs.map(affRow).join('');
        $('#affadd').hidden = affs.length >= 3;
        $('#affs').querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { affs = readAffs(); affs.splice(+b.getAttribute('data-rm'), 1); drawAffs(); }; });
      }
      drawAffs();
      $('#affadd').onclick = function () { affs = readAffs(); if (affs.length < 3) affs.push({ employer: '', municipality: '', occupation: '' }); drawAffs(); };
      function syncWork() { var v = f.work_status.value; $('#workf').hidden = !(v === 'employed' || v === 'self' || v === 'student' || v === 'other'); }
      f.work_status.onchange = syncWork; syncWork();
      function syncMinor() { $('#minorf').hidden = f.age_band.value !== '10s'; } f.age_band.onchange = syncMinor; syncMinor();
      f.onsubmit = function (ev) {
        ev.preventDefault();
        var b = { nickname: f.nickname.value, age_band: f.age_band.value, gender: f.gender.value, nationality: f.nationality.value, prefecture: f.prefecture.value, municipality: f.municipality.value, live_nerima: f.live_nerima.checked, work_nerima: f.work_nerima.checked, work_status: f.work_status.value, affiliations: $('#workf').hidden ? [] : readAffs().filter(function (a) { return a.employer || a.municipality || a.occupation; }), locale: f.locale.value, minor_ok: f.minor_ok.checked };
        if (first) { b.agree_privacy = f.agree_privacy.checked; b.agree_terms = f.agree_terms.checked; }
        var msg = $('#pmsg'); msg.className = 'msg';
        if (!b.nickname || !b.age_band || !b.gender || !b.nationality || !b.prefecture || !b.municipality || !b.work_status) { msg.className = 'msg err'; msg.textContent = t('e_required'); return; }
        if (b.age_band === '10s' && !b.minor_ok) { msg.className = 'msg err'; msg.textContent = t('e_minor_consent'); return; }
        if (!b.live_nerima && !b.work_nerima) { msg.className = 'msg err'; msg.textContent = t('e_not_eligible'); return; }
        if (first && !(b.agree_privacy && b.agree_terms)) { msg.className = 'msg err'; msg.textContent = t('e_consent_required'); return; }
        api('/api/profile', { method: 'POST', body: b }).then(function () {
          if (b.locale !== LANG && D[b.locale]) setLang(b.locale);
          if (first && sessionStorage.getItem('evm-next') === 'submit') { sessionStorage.removeItem('evm-next'); location.href = BASE + 'submit/'; return; }
          msg.textContent = t('saved'); setTimeout(profile, 700);
        }).catch(function (e) { msg.className = 'msg err'; msg.textContent = errText(e); });
      };
      var wd = $('#wd');
      if (wd) wd.onclick = function () { if (!confirm(t('withdraw_confirm'))) return; api('/api/me/deletion-request', { method: 'POST', body: {} }).then(function () { clearToken(); app().innerHTML = '<div class="box"><h2>' + esc(t('withdrawn')) + '</h2></div>'; header(); }).catch(function (e) { alertMsg(e); }); };
    }).catch(function (e) { app().innerHTML = e.status === 401 ? loginBox('profile') : '<p class="msg err">' + esc(errText(e)) + '</p>'; });
  }
  function alertMsg(e) { var m = $('#pmsg') || $('#smsg'); if (m) { m.className = 'msg err'; m.textContent = errText(e); } }

  /* ---- VOICE ---- */
  var draft = null;
  function submitPage() {
    app().innerHTML = '<p>' + esc(t('loading')) + '</p>';
    me().then(function (j) {
      var m = j.me;
      if (!m.open && !m.is_admin && !m.tester) { app().innerHTML = '<div class="box"><h2>' + esc(t('closed')) + '</h2></div>'; return; }
      if (m.status !== 'active') { try { sessionStorage.setItem('evm-next', 'submit'); } catch (e) {} app().innerHTML = '<div class="box"><h2>' + esc(t('need_profile')) + '</h2><div class="acts"><a class="pill" href="' + BASE + 'profile/">' + esc(t('go_profile')) + '</a></div></div>'; return; }
      form();
    }).catch(function (e) { app().innerHTML = e.status === 401 ? '<p class="lead">' + esc(t('v_intro')) + '</p>' + loginBox('submit') : '<p class="msg err">' + esc(errText(e)) + '</p>'; });
  }
  function form() {
    var d = draft || { category: '', kind: '', title: '', target: '', body: '', desired: '', external_use_consent: false };
    var theme = ''; try { theme = (new URLSearchParams(location.search).get('theme') || '').slice(0, 120); } catch (e) {}
    if (!draft && theme) d.target = theme;
    var qc = ''; try { qc = new URLSearchParams(location.search).get('cat') || ''; } catch (e) {}
    if (!draft && CAT_KEYS.indexOf(qc) >= 0) d.category = qc;
    app().innerHTML = '<p class="lead">' + esc(t('v_intro')) + '</p><p class="warn">' + esc(t('warn_pii')) + '</p>' + (theme ? '<p class="themebar">CASES：' + esc(theme) + '</p>' : '') +
      '<form id="sf" novalidate>' +
      '<div class="f">' + lbl('f_cat', 1) + catGrid(d.category) + '</div>' +
      '<div class="f">' + lbl('f_kind', 1) + seg('kind', ['opinion', 'proposal', 'good'], 'k_', d.kind) + '</div>' +
      '<div class="f">' + lbl('f_ttl', 1) + '<input type="text" name="title" maxlength="80" required value="' + esc(d.title) + '"></div>' +
      '<div class="f">' + lbl('f_target', 0) + '<input type="text" name="target" maxlength="120" value="' + esc(d.target) + '"></div>' +
      '<div class="f">' + lbl('f_body', 1) + '<textarea name="body" maxlength="4000" required>' + esc(d.body) + '</textarea><div class="count"><span id="cnt">0</span> / 4000</div></div>' +
      '<div class="f">' + lbl('f_desired', 0) + '<textarea name="desired" maxlength="2000" style="min-height:100px">' + esc(d.desired) + '</textarea></div>' +
      '<div class="f agree"><label><input type="checkbox" name="external_use_consent"' + (d.external_use_consent ? ' checked' : '') + '><span>' + esc(t('f_ext')) + '</span></label></div>' +
      '<div class="acts"><button class="pill" type="submit">' + esc(t('confirm')) + '</button></div><p class="msg" id="smsg" role="status"></p></form>';
    var f = $('#sf');
    var upd = function () { $('#cnt').textContent = f.body.value.length; }; f.body.oninput = upd; upd();
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var cat = f.querySelector('input[name=category]:checked'), kind = f.querySelector('input[name=kind]:checked');
      draft = { category: cat ? cat.value : '', kind: kind ? kind.value : '', title: f.title.value.trim(), target: f.target.value.trim(), body: f.body.value.trim(), desired: f.desired.value.trim(), external_use_consent: f.external_use_consent.checked, idem_key: (draft && draft.idem_key) || ((self.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random()) };
      if (!draft.category || !draft.kind || !draft.title || !draft.body) { var m = $('#smsg'); m.className = 'msg err'; m.textContent = t('e_required'); return; }
      confirmView();
    };
  }
  function confirmView() {
    var d = draft;
    var row = function (k, v) { return '<div><dt>' + esc(t(k)) + '</dt><dd>' + esc(v || '—') + '</dd></div>'; };
    app().innerHTML = '<div class="box"><h2>' + esc(t('confirm')) + '</h2><dl class="confirm">' +
      row('f_cat', t('cat_' + d.category)) + row('f_kind', t('k_' + d.kind)) + row('f_ttl', d.title) + row('f_target', d.target) + row('f_body', d.body) + row('f_desired', d.desired) + row('f_ext', d.external_use_consent ? '✓' : '—') +
      '</dl><div class="acts"><button class="pill ghost" id="bk" type="button">' + esc(t('back')) + '</button><button class="pill" id="go" type="button">' + esc(t('send')) + '</button></div><p class="msg" id="smsg" role="status"></p></div>';
    $('#bk').onclick = form;
    $('#go').onclick = function () {
      var b = this; b.disabled = true;
      var body = Object.assign({}, d, { lang: LANG });
      api('/api/submissions', { method: 'POST', body: body }).then(function (r) { draft = null; done(r.receipt_no); })
        .catch(function (e) { b.disabled = false; var m = $('#smsg'); m.className = 'msg err'; m.textContent = errText(e); });
    };
  }
  function done(receipt) {
    app().innerHTML = '<div class="box"><h2>' + esc(t('done_title')) + '</h2><p>' + esc(t('receipt')) + '</p><p class="receipt">' + esc(receipt) + '</p><p>' + esc(t('done_note')) + '</p><div class="acts"><button class="pill ghost" id="again" type="button">' + esc(t('new_post')) + '</button></div></div><h2 style="font:900 20px var(--jp);margin:40px 0 12px">' + esc(t('history')) + '</h2><div id="hist"></div>';
    $('#again').onclick = form;
    history();
  }
  function history() {
    api('/api/submissions/me').then(function (j) {
      var h = $('#hist'); if (!h) return;
      h.innerHTML = j.submissions.length ? '<div class="list">' + j.submissions.map(function (s) { return '<div class="it"><small>' + esc(s.receipt_no) + '<br>' + esc((s.created_at || '').slice(0, 10)) + '</small><span>' + esc(s.title) + '</span><span class="tag' + (s.status === 'improved' ? ' on' : '') + '">' + esc(t('st_' + s.status)) + '</span></div>'; }).join('') + '</div>' : '';
    }).catch(function () {});
  }

  /* ---- REPORT / ACTIVITY ---- */
  function reportPage() {
    app().innerHTML = '<p>' + esc(t('loading')) + '</p>';
    api('/api/reports').then(function (j) {
      app().innerHTML = j.reports.length ? j.reports.map(function (r) { return '<article class="report"><div class="per">' + esc(r.period) + '</div><h2>' + esc(r.title) + '</h2><div class="body">' + esc(r.body) + '</div></article>'; }).join('') : '<p class="empty">' + esc(t('r_none')) + '</p>';
    }).catch(function () { app().innerHTML = '<p class="empty">' + esc(t('r_none')) + '</p>'; });
  }
  function activityPage() {
    app().innerHTML = '<p>' + esc(t('loading')) + '</p>';
    api('/api/activities').then(function (j) {
      app().innerHTML = j.activities.length ? '<div class="list">' + j.activities.map(function (a) { return '<div class="it"><small>' + esc(a.date) + '</small><span>' + esc(a.summary) + '</span><span class="tag">' + esc(a.status || '') + '</span></div>'; }).join('') + '</div>' : '<p class="empty">' + esc(t('a_none')) + '</p>';
    }).catch(function () { app().innerHTML = '<p class="empty">' + esc(t('a_none')) + '</p>'; });
  }

  /* ---- CONTACT ---- */
  function contactPage() {
    app().innerHTML = '<p class="lead">' + esc(t('c_intro')) + '</p>' +
      '<form id="cf" novalidate><div class="f">' + lbl('c_kind', 1) + '<select name="kind" required>' + opt(['system', 'privacy', 'rights', 'other'], 'ck_', '') + '</select></div>' +
      '<div class="f">' + lbl('c_body', 1) + '<textarea name="body" maxlength="2000" required></textarea></div>' +
      '<div class="f">' + lbl('c_reply', 0) + '<input type="email" name="reply_to" maxlength="200" autocomplete="email"></div>' +
      '<div class="acts"><button class="pill" type="submit">' + esc(t('send')) + '</button></div><p class="msg" id="cmsg" role="status"></p></form>';
    var f = $('#cf');
    f.onsubmit = function (ev) {
      ev.preventDefault(); var m = $('#cmsg'); m.className = 'msg';
      if (!f.kind.value || !f.body.value.trim()) { m.className = 'msg err'; m.textContent = t('e_required'); return; }
      var btn = f.querySelector('button'); btn.disabled = true;
      api('/api/contact', { method: 'POST', body: { kind: f.kind.value, body: f.body.value, reply_to: f.reply_to.value.trim() } })
        .then(function () { app().innerHTML = '<div class="box"><h2>' + esc(t('c_sent')) + '</h2></div>'; })
        .catch(function (e) { btn.disabled = false; m.className = 'msg err'; m.textContent = errText(e); });
    };
  }

  /* ---- ログインの戻り ---- */
  function loginReturn() {
    var h = new URLSearchParams(location.hash.slice(1)); history_clean();
    var r = ['profile', 'submit', 'admin'].indexOf(h.get('r')) >= 0 ? h.get('r') : 'profile';
    if (!h.get('e')) { location.replace(BASE + r + '/'); return; }
    app().innerHTML = '<div class="box"><h2>' + esc(t('e_login')) + '</h2><div class="acts"><a class="pill line" href="' + loginUrl(r) + '">' + esc(t('login_btn')) + '</a></div></div>';
  }
  function history_clean() { try { window.history.replaceState(null, '', location.pathname); } catch (e) {} }

  function render() {
    header();
    if (PAGE === 'profile') profile();
    else if (PAGE === 'submit') { if (draft) form(); else submitPage(); }
    else if (PAGE === 'report') reportPage();
    else if (PAGE === 'activity') activityPage();
    else if (PAGE === 'contact') contactPage();
  }
  document.documentElement.lang = LANG;
  if (PAGE === 'login') { header(); loginReturn(); } else render();
  window.EVM = { api: api, token: token, setToken: setToken, clearToken: clearToken, loginUrl: loginUrl, API: API, header: header };
})();
