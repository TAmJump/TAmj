/* EVERY VOICE MATTERS. 管理画面（運営責任者のみ・MFA必須） */
(function () {
  'use strict';
  var E = window.EVM, A = document.getElementById('app');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function api(p, o) { return E.api('/api/admin' + p, o); }
  var ERR = { denied: '権限がありません。', mfa_failed: '確認コードが違います。', mfa_required: 'もう一度確認コードを入力してください。', already_claimed: '管理者はすでに登録済みです。', approval_required: '送付は「本人承認済み」にチェックしてから。', invalid: '入力値が正しくありません。', nothing: '変更がありません。', not_found: '見つかりません。', rate_limited: '回数が多すぎます。少し待ってください。' };
  function em(e) { return ERR[e.code] || ('エラー：' + (e.code || '通信')); }
  function fail(e) { if (e.code === 'mfa_required') return gate(); var m = $('#amsg'); if (m) { m.className = 'msg err'; m.textContent = em(e); } else alert(em(e)); }
  function ok(t) { var m = $('#amsg'); if (m) { m.className = 'msg'; m.textContent = t || '保存しました。'; } }

  var L = {
    status: { received: '受付', reviewing: '確認中', classified: '分類済', proposal_review: '提案検討', proposed: '提案済', awaiting: '回答待ち', improved: '改善確認', closed: '終了', rejected: '対象外', hold: '保留' },
    category: { medical: '医療・救急', care: '介護・福祉', work: '雇用・職場', beauty: '理美容・サービス', build: '建築・鍵・設備', trade: '企業取引・倒産', intl: '外国人・国際', consumer: '生活・消費者', edu: '教育・子育て', community: '交通・地域環境', digital: 'デジタル・情報', finance: '金融・不動産', idea: '良い取り組み・提案', other: 'その他', company: '会社・職場（旧分類）' },
    kind: { opinion: '意見', proposal: '提案', good: '良かったこと' },
    priority: { low: '低', normal: '通常', high: '重要' },
    pstatus: { draft: '下書き', approved: '本人承認済', sent: '送付済', answered: '回答あり', improved: '改善確認', closed: '終了' },
    state: { draft: '下書き', published: '公開' },
    ckind: { system: 'システム', privacy: '個人情報', rights: '開示・訂正・削除', other: 'その他' }
  };
  var HL = { nickname: 'ニックネーム', age_band: '年代', gender: '性別', nationality: '国籍', prefecture: '都道府県', municipality: '区市町村', live_nerima: '練馬区在住', work_nerima: '練馬区在勤', work_status: '就業状況', affiliations: '勤務先・所属', locale: '言語' };
  function sel(name, map, cur, blank) { return '<select name="' + name + '">' + (blank ? '<option value="">' + blank + '</option>' : '') + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + map[k] + '</option>'; }).join('') + '</select>'; }
  function d(s) { if (!s) return ''; var x = new Date(s); if (isNaN(x) || !/T/.test(s)) return esc(s); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes()); }

  /* ---- 入口：ログイン → 管理者登録 → MFA ---- */
  function gate() {
    A.innerHTML = '<p>読み込み中…</p>';
    api('/state').then(function (s) {
      if (!E.token()) { E.setToken(); E.header(); }
      if (!s.claimed) return claim();
      if (!s.is_admin) { A.innerHTML = '<div class="box"><h2>権限がありません</h2><p>この画面は運営責任者のみ使えます。</p></div>'; return; }
      if (!s.mfa) return mfa('ログイン確認', '認証アプリの6桁のコードを入力してください（8時間有効）。');
      shell();
    }).catch(function (e) { if (e.status === 401) A.innerHTML = '<div class="box"><h2>管理画面</h2><p>運営責任者のLINEでログインしてください。</p><div class="acts"><a class="pill line" href="' + E.loginUrl('admin') + '">LINEでログイン</a></div></div>'; else A.innerHTML = '<p class="msg err">' + esc(em(e)) + '</p>'; });
  }
  function claim() {
    A.innerHTML = '<div class="box"><h2>管理者の初回登録</h2><p>サーバーに登録した ADMIN_SETUP_TOKEN を入力してください。この操作は最初の1回だけです。</p>' +
      '<form id="cl"><div class="f"><label class="t"><span>セットアップトークン</span></label><input type="password" name="t" autocomplete="off" required></div><div class="acts"><button class="pill" type="submit">次へ</button></div><p class="msg" id="amsg"></p></form></div>';
    $('#cl').onsubmit = function (ev) {
      ev.preventDefault();
      api('/claim', { method: 'POST', body: { setup_token: this.t.value } }).then(function (r) {
        var q = qrcode(0, 'M'); q.addData(r.otpauth); q.make();
        var n = q.getModuleCount(), c = 6, sz = (n + 8) * c, p = '';
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) p += 'M' + ((x + 4) * c) + ' ' + ((y + 4) * c) + 'h' + c + 'v' + c + 'h-' + c + 'z';
        mfa('認証アプリの登録', 'Google Authenticator などの認証アプリでQRコードを読み取り、表示された6桁を入力してください。QRとキーは他人に見せないでください。',
          '<div style="background:#fff;display:inline-block;border:2px solid var(--ink);margin:6px 0 10px"><svg width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '"><rect width="100%" height="100%" fill="#fff"/><path d="' + p + '" fill="#171717"/></svg></div><p class="note" style="word-break:break-all">キー：' + esc(r.secret) + '</p>');
      }).catch(fail);
    };
  }
  function mfa(title, lead, extra) {
    A.innerHTML = '<div class="box"><h2>' + title + '</h2><p>' + lead + '</p>' + (extra || '') +
      '<form id="mf"><div class="f"><label class="t"><span>確認コード（6桁）</span></label><input type="text" name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required style="max-width:200px;font:800 22px var(--en);letter-spacing:.2em"></div><div class="acts"><button class="pill" type="submit">確認</button></div><p class="msg" id="amsg"></p></form></div>';
    $('#mf').onsubmit = function (ev) { ev.preventDefault(); api('/mfa', { method: 'POST', body: { code: this.c.value.trim() } }).then(shell).catch(fail); };
    $('#mf').c.focus();
  }

  /* ---- 本体 ---- */
  var TABS = [['dash', '概要'], ['subs', '投稿'], ['members', '会員'], ['proposals', '提案'], ['reports', 'レポート'], ['activities', '活動'], ['contacts', '問い合わせ'], ['privacy', '退会・削除'], ['stats', '統計'], ['settings', '受付設定'], ['audit', '監査ログ']];
  var cur = 'dash';
  function shell() {
    A.innerHTML = '<nav class="atabs">' + TABS.map(function (t) { return '<button type="button" data-k="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</nav><p class="msg" id="amsg" role="status"></p><div id="pane"></div>';
    A.querySelectorAll('.atabs button').forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-k')); }; });
    go(cur);
  }
  function go(k) {
    cur = k; A.querySelectorAll('.atabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-k') === k); });
    var m = $('#amsg'); if (m) m.textContent = '';
    var P = $('#pane'); P.innerHTML = '<p>読み込み中…</p>';
    ({ dash: dash, subs: subs, members: members, proposals: crud, reports: crud, activities: crud, contacts: contacts, privacy: privacy, stats: stats, settings: settings, audit: audit })[k](P, k);
  }

  function dash(P) {
    api('/dashboard').then(function (x) {
      var c = [['会員（登録済）', x.members], ['登録途中', x.pending], ['投稿 累計', x.submissions], ['今月の投稿', x.this_month], ['未確認', x.unreviewed], ['重要（対応中）', x.important], ['提案済・回答待ち', x.proposed], ['改善確認', x.improved], ['未対応の問い合わせ', x.contacts], ['削除依頼', x.deletions]];
      P.innerHTML = '<p class="' + (x.open ? 'tag on' : 'tag') + '" style="display:inline-block">受付：' + (x.open ? '公開中' : '停止中（テスターのみ）') + '</p><div class="kpis">' + c.map(function (i) { return '<div><b>' + esc(i[1]) + '</b><span>' + i[0] + '</span></div>'; }).join('') + '</div>';
    }).catch(fail);
  }

  function subs(P) {
    var f = { status: '', category: '', priority: '', kind: '', month: '' };
    P.innerHTML = '<form class="filters" id="sfl">' + sel('status', L.status, '', '状態：すべて') + sel('category', L.category, '', '分類：すべて') + sel('kind', L.kind, '', '種類：すべて') + sel('priority', L.priority, '', '重要度：すべて') + '<input type="month" name="month"><button class="pill sm" type="submit">絞り込む</button></form><div id="sl"></div>';
    function load() {
      var q = Object.keys(f).filter(function (k) { return f[k]; }).map(function (k) { return k + '=' + encodeURIComponent(f[k]); }).join('&');
      api('/submissions' + (q ? '?' + q : '')).then(function (j) {
        $('#sl').innerHTML = j.submissions.length ? '<table class="at"><thead><tr><th>受付番号</th><th>日時</th><th>分類</th><th>種類</th><th>件名</th><th>投稿者</th><th>重要度</th><th>状態</th></tr></thead><tbody>' + j.submissions.map(function (s) { return '<tr data-id="' + s.id + '"><td>' + esc(s.receipt_no) + '</td><td>' + d(s.created_at) + '</td><td>' + esc(L.category[s.category]) + '</td><td>' + esc(L.kind[s.kind]) + '</td><td><a href="#">' + esc(s.title) + '</a></td><td>' + esc(s.nickname || '（退会）') + ' / ' + esc(s.age_band || '') + ' / ' + esc(s.occupation || '') + '</td><td>' + esc(L.priority[s.priority] || '') + '</td><td>' + esc(L.status[s.status]) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">該当する投稿はありません。</p>';
        $('#sl').querySelectorAll('tr[data-id]').forEach(function (tr) { tr.onclick = function (ev) { ev.preventDefault(); sub(P, tr.getAttribute('data-id')); }; });
      }).catch(fail);
    }
    $('#sfl').onsubmit = function (ev) { ev.preventDefault(); Object.keys(f).forEach(function (k) { f[k] = this[k].value; }, this); load(); };
    load();
  }
  function sub(P, id) {
    api('/submissions/' + id).then(function (j) {
      var s = j.submission, m = j.member || {};
      P.innerHTML = '<button class="pill ghost sm" id="bk" type="button">← 一覧へ</button>' +
        '<div class="box"><h2>' + esc(s.title) + '</h2><p class="note">' + esc(s.receipt_no) + '｜' + d(s.created_at) + '｜' + esc(L.kind[s.kind]) + '｜言語 ' + esc(s.original_lang) + '｜外部利用 ' + (s.external_use_consent ? '同意あり' : '同意なし') + '</p>' +
        '<dl class="confirm"><div><dt>対象</dt><dd>' + esc(s.target || '—') + '</dd></div><div><dt>内容</dt><dd>' + esc(s.body) + '</dd></div><div><dt>望む改善</dt><dd>' + esc(s.desired || '—') + '</dd></div>' +
        '<div><dt>投稿者</dt><dd>' + esc(m.nickname || '（退会）') + '｜' + esc(m.age_band || '') + '｜' + esc(m.nationality || '') + '｜' + esc(m.occupation || '') + '｜' + esc(m.municipality || '') + ' / 勤務 ' + esc(m.work_municipality || '') + '</dd></div></dl></div>' +
        '<form id="se" class="box"><h2>対応</h2><div class="grid2"><div class="f"><label class="t"><span>状態</span></label>' + sel('status', L.status, s.status) + '</div><div class="f"><label class="t"><span>重要度</span></label>' + sel('priority', L.priority, s.priority || 'normal') + '</div></div>' +
        '<div class="f"><label class="t"><span>分類</span></label>' + sel('category', L.category, s.category) + '</div>' +
        '<div class="f"><label class="t"><span>公開用要約（個人が特定できる情報を除いた文）</span></label><textarea name="redacted">' + esc(s.redacted) + '</textarea></div>' +
        '<div class="f"><label class="t"><span>日本語訳</span></label><textarea name="translation">' + esc(s.translation) + '</textarea></div>' +
        '<div class="f"><label class="t"><span>内部メモ</span></label><textarea name="memo">' + esc(s.memo) + '</textarea></div>' +
        '<div class="acts"><button class="pill" type="submit">保存</button></div></form>';
      $('#bk').onclick = function () { go('subs'); };
      $('#se').onsubmit = function (ev) { ev.preventDefault(); var f = this; api('/submissions/' + id, { method: 'PATCH', body: { status: f.status.value, priority: f.priority.value, category: f.category.value, redacted: f.redacted.value, translation: f.translation.value, memo: f.memo.value } }).then(function () { ok(); }).catch(fail); };
    }).catch(fail);
  }

  function members(P) {
    var testers = [];
    P.innerHTML = '<form class="filters" id="mfl"><input type="search" name="q" placeholder="ニックネーム・職種・区市町村"><select name="age_band"><option value="">年代：すべて</option>' + ['10s', '20s', '30s', '40s', '50s', '60s', '70s', '80s+', 'na'].map(function (a) { return '<option>' + a + '</option>'; }).join('') + '</select><select name="status"><option value="">状態：すべて</option><option value="active">登録済</option><option value="pending">登録途中</option><option value="withdrawn">退会</option></select><button class="pill sm" type="submit">検索</button></form><div id="ml"></div>';
    function load(q) {
      Promise.all([api('/members' + (q ? '?' + q : '')), api('/settings')]).then(function (r) {
        testers = r[1].testers;
        var ms = r[0].members;
        $('#ml').innerHTML = ms.length ? '<table class="at"><thead><tr><th>テスター</th><th>ニックネーム</th><th>年代</th><th>性別</th><th>国籍</th><th>居住</th><th>勤務</th><th>職種</th><th>言語</th><th>状態</th><th>登録</th></tr></thead><tbody>' + ms.map(function (m) { return '<tr data-id="' + m.id + '"><td><input type="checkbox" class="tst" value="' + m.id + '"' + (testers.indexOf(m.id) >= 0 ? ' checked' : '') + '></td><td><a href="#">' + esc(m.nickname || '—') + '</a></td><td>' + esc(m.age_band) + '</td><td>' + esc(m.gender) + '</td><td>' + esc(m.nationality) + '</td><td>' + esc(m.municipality) + (m.live_nerima ? '（区内）' : '') + '</td><td>' + esc(m.work_municipality || '') + (m.work_nerima ? '（区内）' : '') + '</td><td>' + esc(m.occupation) + '</td><td>' + esc(m.locale) + '</td><td>' + esc(m.status) + '</td><td>' + d(m.created_at) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">該当する会員はいません。</p>';
        $('#ml').querySelectorAll('.tst').forEach(function (c) { c.onclick = function (ev) { ev.stopPropagation(); var s = testers.filter(function (x) { return x !== c.value; }); if (c.checked) s.push(c.value); api('/testers', { method: 'POST', body: { ids: s } }).then(function () { testers = s; ok('テスターを更新しました。'); }).catch(fail); }; });
        $('#ml').querySelectorAll('tr[data-id] a').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); member(P, a.closest('tr').getAttribute('data-id')); }; });
      }).catch(fail);
    }
    $('#mfl').onsubmit = function (ev) { ev.preventDefault(); var p = []; ['q', 'age_band', 'status'].forEach(function (k) { if (this[k].value) p.push(k + '=' + encodeURIComponent(this[k].value)); }, this); load(p.join('&')); };
    load('');
  }
  function member(P, id) {
    api('/members/' + id).then(function (j) {
      var m = j.member, rows = [['ニックネーム', m.nickname], ['年代', m.age_band], ['性別', m.gender], ['国籍', m.nationality], ['都道府県', m.prefecture], ['区市町村', m.municipality], ['練馬区在住', m.live_nerima ? 'はい' : '—'], ['練馬区在勤', m.work_nerima ? 'はい' : '—'], ['就業状況', m.work_status], ].concat((m.affiliations || []).map(function (a, i) { return ['勤務先・所属 ' + (i + 1), a.employer + '｜' + a.municipality + '｜' + a.occupation]; })).concat([['言語', m.locale], ['状態', m.status], ['登録日', d(m.registered_at)], ['最終更新日', d(m.profile_updated_at)], ['初回ログイン', d(m.created_at)]]);
      P.innerHTML = '<button class="pill ghost sm" id="bk" type="button">← 一覧へ</button><div class="box"><h2>会員情報</h2><dl class="confirm">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1] || '—') + '</dd></div>'; }).join('') + '</dl></div>' +
        '<div class="box"><h2>変更履歴</h2>' + ((j.history || []).map(function (h) { var sn = h.snapshot || {}; return '<p><b>' + d(h.at) + '</b>｜' + (h.kind === 'create' ? '登録' : '変更') + '<br>' + h.fields.map(function (k) { var v = sn[k]; if (k === 'affiliations') v = (v || []).map(function (a) { return a.employer + '・' + a.municipality + '・' + a.occupation; }).join(' ／ '); if (k === 'live_nerima' || k === 'work_nerima') v = v ? 'はい' : 'いいえ'; return esc((HL[k] || k) + '：' + (v == null || v === '' ? '—' : v)); }).join('<br>') + '</p>'; }).join('') || '<p>—</p>') + '</div>' +
        '<div class="box"><h2>同意の記録</h2>' + (j.consents.map(function (c) { return '<p>' + d(c.accepted_at) + '｜プライバシー ' + esc(c.privacy_version) + '｜規約 ' + esc(c.terms_version) + '｜' + esc(c.locale) + '</p>'; }).join('') || '<p>—</p>') + '</div>' +
        '<div class="box"><h2>投稿</h2>' + (j.submissions.map(function (s) { return '<p>' + esc(s.receipt_no) + '｜' + esc(s.title) + '｜' + esc(L.status[s.status]) + '</p>'; }).join('') || '<p>—</p>') + '</div>';
      $('#bk').onclick = function () { go('members'); };
    }).catch(fail);
  }

  var SPEC = {
    proposals: { title: '提案', list: ['title', 'target_name', 'status', 'updated_at'], fields: [['title', '件名', 'text'], ['target_type', '提案先の種類（会社・医療機関・介護事業所・行政など）', 'text'], ['target_name', '提案先', 'text'], ['submission_ids', '元になった受付番号（カンマ区切り）', 'text'], ['summary', '要約', 'area'], ['proposal', '提案内容', 'area'], ['status', '状態', 'pstatus'], ['sent_at', '送付日', 'date'], ['response', '先方の回答', 'area'], ['outcome', '結果', 'area']] },
    reports: { title: '月次レポート', list: ['period', 'title', 'locale', 'state'], fields: [['period', '対象月（例 2027-01）', 'text'], ['locale', '言語', 'text'], ['title', 'タイトル', 'text'], ['body', '本文', 'area'], ['stats_json', '集計データ（自動）', 'area'], ['state', '公開状態', 'state']] },
    activities: { title: '活動記録', list: ['date', 'summary', 'status', 'state'], fields: [['date', '日付', 'date'], ['target_type', '対象の種類', 'text'], ['summary', '内容', 'area'], ['status', '状況（公開ページに表示）', 'text'], ['state', '公開状態', 'state']] }
  };
  function crud(P, res, edit) {
    var S = SPEC[res];
    if (edit !== undefined) return form(P, res, S, edit);
    api('/' + res).then(function (j) {
      P.innerHTML = '<div class="acts" style="margin:0 0 16px"><button class="pill sm" id="nw" type="button">＋ 新しい' + S.title + '</button></div>' +
        (j.items.length ? '<table class="at"><tbody>' + j.items.map(function (it, i) { return '<tr data-i="' + i + '">' + S.list.map(function (c) { var v = it[c]; if (c === 'status' && res === 'proposals') v = L.pstatus[v]; if (c === 'state') v = L.state[v]; if (/_at$/.test(c)) v = (v || '').slice(0, 10); return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="empty">まだありません。</p>');
      $('#nw').onclick = function () { form(P, res, S, null); };
      P.querySelectorAll('tr[data-i]').forEach(function (tr) { tr.onclick = function () { form(P, res, S, j.items[+tr.getAttribute('data-i')]); }; });
    }).catch(fail);
  }
  function form(P, res, S, it) {
    it = it || {};
    P.innerHTML = '<button class="pill ghost sm" id="bk" type="button">← 一覧へ</button><form id="cf" class="box"><h2>' + S.title + (it.id ? 'を編集' : 'を作成') + '</h2>' +
      S.fields.map(function (f) {
        var v = it[f[0]], inp;
        if (f[2] === 'area') inp = '<textarea name="' + f[0] + '">' + esc(v) + '</textarea>';
        else if (f[2] === 'pstatus') inp = sel(f[0], L.pstatus, v || 'draft');
        else if (f[2] === 'state') inp = sel(f[0], L.state, v || 'draft');
        else inp = '<input type="' + (f[2] === 'date' ? 'date' : 'text') + '" name="' + f[0] + '" value="' + esc(f[2] === 'date' ? (v || '').slice(0, 10) : v) + '">';
        return '<div class="f"><label class="t"><span>' + f[1] + '</span></label>' + inp + '</div>';
      }).join('') +
      (res === 'proposals' ? '<div class="f agree"><label><input type="checkbox" name="approved"><span>運営責任者が内容を確認し、送付を承認しました（「送付済」にするときに必要）</span></label></div>' : '') +
      '<div class="acts"><button class="pill" type="submit">保存</button>' + (it.id ? '<button class="pill ghost" id="del" type="button">削除</button>' : '') + '</div></form>';
    $('#bk').onclick = function () { go(res); };
    $('#cf').onsubmit = function (ev) {
      ev.preventDefault(); var f = this, b = {};
      S.fields.forEach(function (x) { b[x[0]] = f[x[0]].value; });
      if (f.approved) b.approved = f.approved.checked;
      api('/' + res + (it.id ? '/' + it.id : ''), { method: it.id ? 'PATCH' : 'POST', body: b }).then(function () { go(res); ok(); }).catch(fail);
    };
    if (it.id) $('#del').onclick = function () { if (confirm('削除しますか？')) api('/' + res + '/' + it.id, { method: 'DELETE' }).then(function () { go(res); }).catch(fail); };
  }

  function contacts(P) {
    api('/contacts').then(function (j) {
      P.innerHTML = j.items.length ? j.items.map(function (c) { return '<div class="box"><p class="note">' + d(c.created_at) + '｜' + esc(L.ckind[c.kind] || c.kind) + (c.member_id ? '｜会員' : '') + (c.reply_to ? '｜返信先 ' + esc(c.reply_to) : '') + '</p><p style="white-space:pre-wrap">' + esc(c.body) + '</p><div class="acts"><button class="pill sm' + (c.status === 'done' ? ' ghost' : '') + '" data-id="' + c.id + '" data-st="' + (c.status === 'done' ? 'new' : 'done') + '" type="button">' + (c.status === 'done' ? '未対応に戻す' : '対応済にする') + '</button></div></div>'; }).join('') : '<p class="empty">問い合わせはありません。</p>';
      P.querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { api('/contacts/' + b.getAttribute('data-id'), { method: 'PATCH', body: { status: b.getAttribute('data-st') } }).then(function () { go('contacts'); }).catch(fail); }; });
    }).catch(fail);
  }
  function privacy(P) {
    api('/privacy').then(function (j) {
      P.innerHTML = '<p class="note">退会・削除の依頼です。「完了」で会員の登録情報を消去し、ログインできない状態にします。投稿は「本文も削除」を選ぶと消え、選ばない場合は会員との紐付けだけを外して残します。</p>' +
        (j.items.length ? j.items.map(function (r) { return '<div class="box"><p>' + d(r.requested_at) + '｜' + esc(r.type) + '｜' + esc(r.nickname || '—') + '｜' + (r.status === 'done' ? '完了 ' + d(r.completed_at) : '<b>未対応</b>') + '</p>' + (r.status === 'done' ? '' : '<div class="acts"><label class="agree" style="margin:0"><input type="checkbox" class="ds"> 投稿本文も削除</label><button class="pill sm" data-id="' + r.id + '" type="button">完了</button></div>') + '</div>'; }).join('') : '<p class="empty">依頼はありません。</p>');
      P.querySelectorAll('button[data-id]').forEach(function (b) { b.onclick = function () { if (!confirm('登録情報を消去します。元に戻せません。')) return; api('/privacy/' + b.getAttribute('data-id') + '/complete', { method: 'POST', body: { delete_submissions: b.parentNode.querySelector('.ds').checked } }).then(function () { go('privacy'); ok('完了しました。'); }).catch(fail); }; });
    }).catch(fail);
  }
  function stats(P, k, mon) {
    mon = mon || new Date().toISOString().slice(0, 7);
    api('/stats?month=' + mon).then(function (s) {
      function tb(t, arr, map) { return '<div class="box"><h2>' + t + '</h2>' + (arr.length ? '<table class="at"><tbody>' + arr.map(function (x) { return '<tr><td>' + esc(map ? (map[x.k] || x.k) : x.k) + '</td><td style="text-align:right">' + esc(x.n) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p>—</p>') + '</div>'; }
      P.innerHTML = '<form class="filters" id="stf"><input type="month" name="m" value="' + mon + '"><button class="pill sm" type="submit">表示</button><button class="pill ghost sm" id="mk" type="button">この月のレポート下書きを作る</button></form>' +
        '<div class="kpis"><div><b>' + s.total + '</b><span>投稿</span></div><div><b>' + s.members + '</b><span>会員</span></div><div><b>' + s.proposals + '</b><span>送付した提案</span></div></div>' +
        '<p class="note">5件未満は個人の特定を防ぐため「&lt;5」と表示します。</p>' +
        tb('分類', s.by_category, L.category) + tb('種類', s.by_kind, L.kind) + tb('状態', s.by_status, L.status) + tb('年代', s.by_age) + tb('職種', s.by_occupation) + tb('言語', s.by_lang);
      $('#stf').onsubmit = function (ev) { ev.preventDefault(); stats(P, k, this.m.value); };
      $('#mk').onclick = function () {
        var body = '投稿 ' + s.total + '件\n分類：' + s.by_category.map(function (x) { return (L.category[x.k] || x.k) + ' ' + x.n; }).join('、') + '\n提案の送付：' + s.proposals + '件\n\n（主な声と対応をここに書く）';
        api('/reports', { method: 'POST', body: { period: mon, locale: 'ja', title: mon.replace('-', '年') + '月のレポート', body: body, stats_json: JSON.stringify(s), state: 'draft' } }).then(function () { go('reports'); ok('下書きを作りました。内容を確認して公開してください。'); }).catch(fail);
      };
    }).catch(fail);
  }
  function settings(P) {
    api('/settings').then(function (s) {
      P.innerHTML = '<div class="box"><h2>受付</h2><p>現在：<b>' + (s.receipt_open ? '公開中（だれでも登録・投稿できます）' : '停止中（管理者とテスターのみ）') + '</b></p><p class="note">問題が起きたときは、ここで受付を停止できます。停止中に登録・投稿できるのは管理者とテスターだけです。テスターは「会員」タブのチェックで指定できます（現在 ' + s.testers.length + '名）。</p><div class="acts"><button class="pill" id="tg" type="button">' + (s.receipt_open ? '受付を停止する' : '受付を開始する') + '</button></div></div>';
      $('#tg').onclick = function () { if (!confirm(s.receipt_open ? '受付を停止しますか？' : '受付を開始しますか？だれでも登録・投稿できるようになります。')) return; api('/settings', { method: 'PATCH', body: { receipt_open: !s.receipt_open } }).then(function () { go('settings'); ok(); }).catch(fail); };
    }).catch(fail);
  }
  function audit(P) {
    api('/audit').then(function (j) {
      P.innerHTML = j.items.length ? '<table class="at"><thead><tr><th>日時</th><th>操作者</th><th>操作</th><th>対象</th><th>結果</th></tr></thead><tbody>' + j.items.map(function (a) { return '<tr><td>' + d(a.at || a.created_at) + '</td><td>' + esc((a.actor || '').slice(0, 8)) + '</td><td>' + esc(a.action) + '</td><td>' + esc((a.object_id || '').slice(0, 12)) + '</td><td>' + esc(a.result || '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">記録はありません。</p>';
    }).catch(fail);
  }

  gate();
})();
