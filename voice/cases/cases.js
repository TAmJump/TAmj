/* CASES — 窓口開設前の事例カタログ（検索・分野・詳細・共有） */
(function () {
  'use strict';
  var DATA = window.EVM_CASES || [], CATS = window.EVM_CASE_CATS || [];
  var ICON = {
    '医療・救急': '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
    '介護・福祉': '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    '雇用・職場': '<rect x="3" y="7" width="18" height="13" rx="1"/><path d="M9 7V4h6v3M3 12h18"/>',
    '理美容・サービス': '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.2 16 18 3M15.8 16 6 3"/>',
    '建築・鍵・設備': '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M18 5l2 2"/>',
    '企業取引・倒産': '<path d="M6 3l6 8 6-8M12 11v10M7 13h10M7 17h10"/>',
    '外国人・国際': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    '生活・消費者': '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    '教育・子育て': '<path d="M3 5h7a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H3zM21 5h-7a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h7z"/>',
    '交通・地域環境': '<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    'デジタル・情報': '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4"/>',
    '金融・不動産': '<path d="M3 10 12 4l9 6M5 10v9M19 10v9M9 10v9M15 10v9M3 21h18"/>',
    '良い取り組み・提案': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'
  };
  var CATKEY = { '医療・救急': 'medical', '介護・福祉': 'care', '雇用・職場': 'work', '理美容・サービス': 'beauty', '建築・鍵・設備': 'build', '企業取引・倒産': 'trade', '外国人・国際': 'intl', '生活・消費者': 'consumer', '教育・子育て': 'edu', '交通・地域環境': 'community', 'デジタル・情報': 'digital', '金融・不動産': 'finance', '良い取り組み・提案': 'idea' };
  function svg(cat) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[cat] || '') + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var $ = function (s) { return document.querySelector(s); };
  var cur = '', term = '', shown = 24, last = null;

  function counts() { var c = {}; DATA.forEach(function (x) { c[x.cat] = (c[x.cat] || 0) + 1; }); return c; }
  function chips() {
    var c = counts();
    $('#cchips').innerHTML = '<button type="button" data-c="" class="' + (cur ? '' : 'on') + '">すべて<i>' + DATA.length + '</i></button>' +
      CATS.map(function (k) { return '<button type="button" data-c="' + esc(k) + '" class="' + (cur === k ? 'on' : '') + '">' + svg(k) + esc(k) + '<i>' + c[k] + '</i></button>'; }).join('');
    $('#cchips').querySelectorAll('button').forEach(function (b) { b.onclick = function () { cur = b.getAttribute('data-c'); shown = 24; chips(); list(); }; });
  }
  function filtered() {
    var t = term.toLowerCase();
    return DATA.filter(function (x) { return (!cur || x.cat === cur) && (!t || [x.id, x.cat, x.title, x.check, x.action, x.metric].join(' ').toLowerCase().indexOf(t) >= 0); });
  }
  function list() {
    var l = filtered();
    $('#ccount').textContent = l.length + ' / ' + DATA.length + ' 件（窓口開設前の事例）';
    $('#cgrid').innerHTML = l.slice(0, shown).map(function (x) {
      return '<button type="button" class="ccard" data-id="' + x.id + '"><span class="cic">' + svg(x.cat) + '</span><span class="ctx"><small>' + x.id + '｜' + esc(x.cat) + '</small><b>' + esc(x.title) + '</b></span></button>';
    }).join('') || '<p class="empty">該当する事例はありません。</p>';
    $('#cmore').hidden = l.length <= shown;
    $('#cgrid').querySelectorAll('.ccard').forEach(function (b) { b.onclick = function () { open(b.getAttribute('data-id')); }; });
  }
  function open(id) {
    var x = DATA.filter(function (y) { return y.id === id; })[0]; if (!x) return;
    last = document.activeElement;
    var theme = x.id + ' ' + x.title;
    $('#cdbody').innerHTML = '<p class="cdcat">' + svg(x.cat) + x.id + '｜' + esc(x.cat) + '</p><h2>' + esc(x.title) + '</h2>' +
      '<p class="cdnote">窓口開設前の事例。個人・企業・地域が特定されないよう整理しています。</p>' +
      '<dl><div><dt>確認すること・したこと</dt><dd>' + esc(x.check) + '</dd></div><div><dt>改善策の候補</dt><dd>' + esc(x.action) + '</dd></div><div><dt>効果の測り方</dt><dd>' + esc(x.metric) + '</dd></div></dl>' +
      '<div class="acts"><a class="pill" href="../submit/?theme=' + encodeURIComponent(theme) + '&amp;cat=' + (CATKEY[x.cat] || 'other') + '">同じような声を送る</a><button type="button" class="pill ghost" id="cdshare">リンクをコピー</button></div>';
    try { history.replaceState(null, '', '?case=' + x.id); } catch (e) {}
    $('#cdshare').onclick = function () { var u = location.origin + location.pathname + '?case=' + x.id; var b = this; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = 'コピーしました'; }).catch(function () { b.textContent = u; }); };
    var d = $('#cdlg'); if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    $('#cdclose').focus();
  }
  function init() {
    chips();
    $('#cq').oninput = function () { term = this.value.trim(); shown = 24; list(); };
    $('#cmore').onclick = function () { shown += 48; list(); };
    $('#cdclose').onclick = function () { $('#cdlg').close(); };
    $('#cdlg').addEventListener('close', function () { try { history.replaceState(null, '', location.pathname); } catch (e) {} if (last) last.focus(); });
    $('#cdlg').addEventListener('click', function (e) { if (e.target === this) this.close(); });
    list();
    var q = new URLSearchParams(location.search).get('case'); if (q) open(q);
  }
  init();
})();
