/* 多言語の投稿例（架空）— TOP と CASES で共用 */
(function () {
  'use strict';
  var V = window.EVM_VOICES || [], root = document.getElementById('voices'); if (!root || !V.length) return;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var LANGS = []; V.forEach(function (v) { if (!LANGS.some(function (l) { return l[0] === v.lang; })) LANGS.push([v.lang, v.lname]); });
  var cur = '';
  root.innerHTML = '<div class="vchips" id="vchips"></div><div class="vlist" id="vlist"></div>';
  function chips() {
    document.getElementById('vchips').innerHTML = '<button type="button" data-l="" class="' + (cur ? '' : 'on') + '">ALL</button>' + LANGS.map(function (l) { return '<button type="button" data-l="' + l[0] + '" class="' + (cur === l[0] ? 'on' : '') + '">' + esc(l[1]) + '</button>'; }).join('');
    document.querySelectorAll('#vchips button').forEach(function (b) { b.onclick = function () { cur = b.getAttribute('data-l'); chips(); list(); }; });
  }
  function list() {
    document.getElementById('vlist').innerHTML = V.filter(function (v) { return !cur || v.lang === cur; }).map(function (v) {
      return '<article class="vcard"><p class="vmeta"><b>' + esc(v.lname) + '</b><span>' + esc(v.cat) + '</span></p>' +
        '<p class="vtext" lang="' + v.lang + '">' + esc(v.text) + '</p>' +
        (v.lang === 'ja' || !v.ja ? '' : '<details><summary>日本語訳</summary><p lang="ja">' + esc(v.ja) + '</p></details>') +
        '<p class="vex">投稿例（架空）／ Illustrative example</p></article>';
    }).join('');
  }
  chips(); list();
})();
