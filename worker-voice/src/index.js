// EVERY VOICE MATTERS. — voice-api (Cloudflare Worker + D1)
// 秘密情報はすべて wrangler secret で設定する。コードやGitに値を書かない。
//   LINE_LOGIN_CHANNEL_SECRET / LINE_MESSAGING_CHANNEL_SECRET / LINE_MESSAGING_ACCESS_TOKEN(任意)
//   SUB_PEPPER（識別子ハッシュ用） / DATA_KEY（本文暗号化用・base64の32バイト） / ADMIN_SETUP_TOKEN（管理者の初回登録用）

const PRIVACY_VERSION = '2026-12-10';
const TERMS_VERSION = '2026-12-10';
const SESSION_TTL = 7 * 24 * 3600;          // 秒
const MFA_TTL = 8 * 3600;                   // 管理操作の再認証間隔
const STATE_TTL = 600;                      // ログイン開始〜戻りの猶予
const COOKIE = '__Host-evm';                // HttpOnly・Secure・SameSite=Lax のセッションCookie

const CATEGORIES = ['medical', 'care', 'work', 'beauty', 'build', 'trade', 'intl', 'consumer', 'edu', 'community', 'digital', 'finance', 'idea', 'other', 'company'];   // company は旧分類（互換用）
const KINDS = ['opinion', 'proposal', 'good'];
const SUB_STATUS = ['received', 'reviewing', 'classified', 'proposal_review', 'proposed', 'awaiting', 'improved', 'closed', 'rejected', 'hold'];
const PUBLIC_STATUS = { received: 'received', reviewing: 'reviewing', classified: 'reviewing', proposal_review: 'reviewing', proposed: 'proposed', awaiting: 'proposed', improved: 'improved', closed: 'closed', rejected: 'closed', hold: 'reviewing' };
const LOCALES = ['ja', 'en', 'zh-Hans', 'zh-Hant', 'ko', 'vi', 'fil', 'ne', 'id', 'th', 'other'];
const AGE = ['10s', '20s', '30s', '40s', '50s', '60s', '70s', '80s+', 'na'];
const GENDER = ['male', 'female', 'other', 'na'];
const WORK = ['employed', 'self', 'student', 'retired', 'none', 'other'];

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    try {
      if (req.method === 'OPTIONS') return cors(new Response(null, { status: 204 }), env, origin);
      let res;
      const p = url.pathname;
      if (p === '/auth/line/start' && req.method === 'GET') res = await authStart(req, env, url);
      else if (p === '/auth/line/callback' && req.method === 'GET') res = await authCallback(req, env, url);
      else if (p === '/api/line/webhook' && req.method === 'POST') res = await webhook(req, env, ctx);
      else if (p.startsWith('/api/')) {
        if (req.method !== 'GET' && !allowed(env).includes(origin)) fail(403, 'origin');   // CSRF対策：許可したサイト以外からの更新を拒否
        res = await api(req, env, url, ctx);
      }
      else res = json({ ok: true, service: 'EVERY VOICE MATTERS.' });
      return cors(res, env, origin);
    } catch (e) {
      if (e instanceof HttpError) return cors(json({ error: e.code }, e.status), env, origin);
      console.log('error', e && e.name);   // 本文・秘密はログに出さない
      return cors(json({ error: 'server_error' }, 500), env, origin);
    }
  },
  async scheduled(ev, env) {
    const now = nowSec();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM auth_states WHERE created_at < ?').bind(now - STATE_TTL),
      env.DB.prepare('DELETE FROM login_codes'),
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
      env.DB.prepare('DELETE FROM rate WHERE window_start < ?').bind(now - 86400 * 2),
      env.DB.prepare('DELETE FROM webhook_events WHERE received_at < ?').bind(now - 86400 * 30),
      // 保存期間（プライバシーポリシー第9項）
      env.DB.prepare("UPDATE submissions SET target_enc=NULL, body_enc=NULL, desired_enc=NULL, translation_enc=NULL, memo_enc=NULL, member_id=NULL WHERE created_at < ? AND body_enc IS NOT NULL").bind(ago(365 * 3)),
      env.DB.prepare('DELETE FROM contacts WHERE created_at < ?').bind(ago(365)),
      env.DB.prepare('DELETE FROM audit_logs WHERE at < ?').bind(ago(365)),
    ]);
    // 退会申請から30日たったものは自動で完了（投稿は会員との紐付けだけ外す）
    const due = (await env.DB.prepare("SELECT * FROM privacy_requests WHERE status='requested' AND requested_at < ?").bind(ago(30)).all()).results;
    for (const r of due) { await eraseMember(env, r, false); await audit(env, 'system', 'privacy.auto_complete', r.id); }
  },
};

class HttpError extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }
const fail = (s, c) => { throw new HttpError(s, c); };
const nowSec = () => Math.floor(Date.now() / 1000);
const ago = days => new Date(Date.now() - days * 86400000).toISOString();
const iso = () => new Date().toISOString();

function json(o, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
const allowed = env => (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
function cors(res, env, origin) {
  const h = new Headers(res.headers);
  if (allowed(env).includes(origin)) {
    h.set('Access-Control-Allow-Origin', origin);
    h.set('Access-Control-Allow-Credentials', 'true');
    h.set('Vary', 'Origin');
    h.set('Access-Control-Allow-Headers', 'content-type');
    h.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    h.set('Access-Control-Max-Age', '600');
  }
  h.set('Referrer-Policy', 'no-referrer');
  return new Response(res.body, { status: res.status, headers: h });
}

/* ---------- crypto ---------- */
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
const randId = (n = 16) => b64u(rand(n));
async function sha256hex(s) { const d = await crypto.subtle.digest('SHA-256', enc.encode(s)); return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function hmac(keyStr, data, algo = 'SHA-256') {
  const k = await crypto.subtle.importKey('raw', typeof keyStr === 'string' ? enc.encode(keyStr) : keyStr, { name: 'HMAC', hash: algo }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof data === 'string' ? enc.encode(data) : data));
}
const hex = u8 => [...u8].map(x => x.toString(16).padStart(2, '0')).join('');
function safeEq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function dataKey(env) {
  if (!env.DATA_KEY) fail(500, 'not_configured');
  return crypto.subtle.importKey('raw', unb64(env.DATA_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  if (text == null || text === '') return null;
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await dataKey(env), enc.encode(String(text)));
  const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12);
  return 'v1:' + b64(out);
}
async function open(env, s) {
  if (!s) return '';
  const raw = unb64(s.slice(3));
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await dataKey(env), raw.slice(12));
  return dec.decode(pt);
}
const subHash = async (env, sub) => hex(await hmac(env.SUB_PEPPER || fail(500, 'not_configured'), 'line:' + sub));

/* TOTP (RFC 6238, SHA-1, 30秒, 6桁) */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32enc(u8) { let bits = 0, v = 0, out = ''; for (const x of u8) { v = (v << 8) | x; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(v << (5 - bits)) & 31]; return out; }
function b32dec(s) { s = s.replace(/=+$/, '').toUpperCase(); let bits = 0, v = 0; const out = []; for (const c of s) { const i = B32.indexOf(c); if (i < 0) continue; v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(out); }
async function totp(secretB32, step) {
  const msg = new Uint8Array(8); let s = step; for (let i = 7; i >= 0; i--) { msg[i] = s & 255; s = Math.floor(s / 256); }
  const h = await hmac(b32dec(secretB32), msg, 'SHA-1'); const o = h[19] & 15;
  const n = ((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6;
  return String(n).padStart(6, '0');
}
async function totpOk(secret, code) {
  if (!/^\d{6}$/.test(code || '')) return false;
  const t = Math.floor(Date.now() / 30000);
  for (const d of [-1, 0, 1]) if (safeEq(await totp(secret, t + d), code)) return true;
  return false;
}

/* ---------- helpers ---------- */
async function body(req, max = 20000) {
  const t = await req.text(); if (t.length > max) fail(413, 'too_large');
  try { return t ? JSON.parse(t) : {}; } catch { fail(400, 'bad_json'); }
}
const str = (v, max, req = false) => { v = (v == null ? '' : String(v)).trim(); if (req && !v) fail(400, 'required'); if (v.length > max) fail(400, 'too_long'); return v; };
const pick = (v, list, req = false) => { if (!v && !req) return ''; if (!list.includes(v)) fail(400, 'invalid'); return v; };
async function setting(env, k, d = '') { const r = await env.DB.prepare('SELECT v FROM settings WHERE k=?').bind(k).first(); return r ? r.v : d; }
async function setSetting(env, k, v) { await env.DB.prepare('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k, v).run(); }
async function audit(env, actor, action, objectId, result = 'ok') { await env.DB.prepare('INSERT INTO audit_logs(actor,action,object_id,at,result) VALUES(?,?,?,?,?)').bind(actor, action, objectId || '', iso(), result).run(); }
async function limit(env, key, max, windowSec) {
  const now = nowSec(); const r = await env.DB.prepare('SELECT n, window_start FROM rate WHERE k=?').bind(key).first();
  if (!r || now - r.window_start > windowSec) { await env.DB.prepare('INSERT INTO rate(k,n,window_start) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=1, window_start=excluded.window_start').bind(key, now).run(); return; }
  if (r.n >= max) fail(429, 'rate_limited');
  await env.DB.prepare('UPDATE rate SET n=n+1 WHERE k=?').bind(key).run();
}
const site = env => (env.SITE_URL || 'https://115en.com/voice/').replace(/\/?$/, '/');
const callbackUrl = (env, url) => env.CALLBACK_URL || (url.origin + '/auth/line/callback');
const RETURNS = ['profile', 'submit', 'admin'];

/* ---------- LINE Login ---------- */
async function authStart(req, env, url) {
  if (!env.LINE_LOGIN_CHANNEL_ID) fail(500, 'not_configured');
  const ip = req.headers.get('CF-Connecting-IP') || '';
  await limit(env, 'start:' + await sha256hex(ip), 30, 600);
  const r = RETURNS.includes(url.searchParams.get('r')) ? url.searchParams.get('r') : 'profile';
  const lang = LOCALES.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : '';
  const state = randId(24), nonce = randId(24), verifier = randId(48);
  const challenge = b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
  await env.DB.prepare('INSERT INTO auth_states(state,nonce,verifier,return_to,created_at) VALUES(?,?,?,?,?)').bind(state, nonce, verifier, r, nowSec()).run();
  const q = new URLSearchParams({ response_type: 'code', client_id: env.LINE_LOGIN_CHANNEL_ID, redirect_uri: callbackUrl(env, url), state, scope: 'openid', nonce, code_challenge: challenge, code_challenge_method: 'S256', bot_prompt: 'normal' });
  if (lang && lang !== 'other') q.set('ui_locales', lang === 'zh-Hans' ? 'zh-CN' : lang === 'zh-Hant' ? 'zh-TW' : lang);
  return Response.redirect('https://access.line.me/oauth2/v2.1/authorize?' + q.toString(), 302);
}
function back(env, hash) { return Response.redirect(site(env) + 'login.html#' + new URLSearchParams(hash).toString(), 302); }
async function authCallback(req, env, url) {
  const state = url.searchParams.get('state') || '', code = url.searchParams.get('code') || '';
  const st = state ? await env.DB.prepare('SELECT * FROM auth_states WHERE state=?').bind(state).first() : null;
  if (st) await env.DB.prepare('DELETE FROM auth_states WHERE state=?').bind(state).run();   // 一回限り
  if (!st || nowSec() - st.created_at > STATE_TTL) return back(env, { e: 'state' });
  if (url.searchParams.get('error') || !code) return back(env, { e: 'denied', r: st.return_to });
  const tok = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(env, url), client_id: env.LINE_LOGIN_CHANNEL_ID, client_secret: env.LINE_LOGIN_CHANNEL_SECRET || '', code_verifier: st.verifier }),
  });
  if (!tok.ok) return back(env, { e: 'token', r: st.return_to });
  const t = await tok.json();
  // IDトークンは LINE の検証エンドポイントで署名・iss・aud・exp・nonce を確認する
  const vr = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: t.id_token || '', client_id: env.LINE_LOGIN_CHANNEL_ID, nonce: st.nonce }),
  });
  if (!vr.ok) return back(env, { e: 'verify', r: st.return_to });
  const p = await vr.json();
  if (p.iss !== 'https://access.line.me' || String(p.aud) !== String(env.LINE_LOGIN_CHANNEL_ID) || p.nonce !== st.nonce || !p.sub || p.exp * 1000 < Date.now()) return back(env, { e: 'verify', r: st.return_to });
  const sh = await subHash(env, p.sub);
  let m = await env.DB.prepare('SELECT id, status FROM members WHERE sub_hash=?').bind(sh).first();
  if (!m) {
    const id = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO members(id, sub_hash, status, created_at, updated_at) VALUES(?,?,?,?,?)').bind(id, sh, 'pending', iso(), iso()).run();
    m = { id, status: 'pending' };
  } else if (m.status === 'withdrawn') {
    await env.DB.prepare("UPDATE members SET status='pending', updated_at=? WHERE id=?").bind(iso(), m.id).run();
  }
  // ログインごとに新しいセッションを発行し、HttpOnly Cookie で渡す（画面のJavaScriptからは読めない）
  const token = randId(32);
  await env.DB.prepare('INSERT INTO sessions(token_hash, member_id, created_at, expires_at) VALUES(?,?,?,?)').bind(await sha256hex(token), m.id, nowSec(), nowSec() + SESSION_TTL).run();
  return new Response(null, { status: 302, headers: { Location: site(env) + st.return_to + '/', 'Set-Cookie': cookie(token, SESSION_TTL), 'Cache-Control': 'no-store' } });
}
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
function readCookie(req) {
  for (const part of (req.headers.get('Cookie') || '').split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim(); }
  return '';
}

/* ---------- session ---------- */
async function session(req, env) {
  const tk = readCookie(req);
  if (!/^[A-Za-z0-9_-]{20,}$/.test(tk)) return null;
  const th = await sha256hex(tk);
  const s = await env.DB.prepare('SELECT s.token_hash, s.mfa_at, s.expires_at, m.* FROM sessions s JOIN members m ON m.id=s.member_id WHERE s.token_hash=?').bind(th).first();
  if (!s || s.expires_at < nowSec()) return null;
  return s;
}
const need = s => s || fail(401, 'login_required');

/* ---------- API ---------- */
async function api(req, env, url, ctx) {
  const p = url.pathname, M = req.method;
  if (p === '/api/status' && M === 'GET') return json({ open: (await setting(env, 'receipt_open', '0')) === '1', privacy_version: PRIVACY_VERSION, terms_version: TERMS_VERSION });
  if (p === '/api/reports' && M === 'GET') {
    const r = await env.DB.prepare("SELECT id, period, locale, title, body, stats_json, published_at FROM reports WHERE state='published' ORDER BY period DESC LIMIT 60").all();
    return json({ reports: r.results });
  }
  if (p === '/api/activities' && M === 'GET') {
    const r = await env.DB.prepare("SELECT id, date, target_type, summary, status, published_at FROM activities WHERE state='published' ORDER BY date DESC LIMIT 200").all();
    return json({ activities: r.results });
  }
  if (p === '/api/contact' && M === 'POST') return contact(req, env);

  const s = await session(req, env);
  if (p === '/api/logout' && M === 'POST') { if (s) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(s.token_hash).run(); return clearCookie(json({ ok: true })); }
  if (p === '/api/me' && M === 'GET') return json({ me: await meView(env, need(s)) });
  if (p === '/api/profile' && (M === 'POST' || M === 'PATCH')) return saveProfile(req, env, need(s));
  if (p === '/api/me/deletion-request' && M === 'POST') return withdraw(env, need(s));
  if (p === '/api/submissions' && M === 'POST') return submit(req, env, need(s));
  if (p === '/api/submissions/me' && M === 'GET') {
    const r = await env.DB.prepare('SELECT receipt_no, category, kind, title, status, created_at FROM submissions WHERE member_id=? ORDER BY created_at DESC LIMIT 100').bind(need(s).id).all();
    return json({ submissions: r.results.map(x => ({ ...x, status: PUBLIC_STATUS[x.status] || 'received' })) });
  }
  if (p.startsWith('/api/admin/')) return admin(req, env, url, need(s));
  fail(404, 'not_found');
}


function clearCookie(res) { const h = new Headers(res.headers); h.append('Set-Cookie', cookie('', 0)); return new Response(res.body, { status: res.status, headers: h }); }

async function profileDates(env, id) {
  const h = (await env.DB.prepare('SELECT kind, fields, changed_at FROM profile_history WHERE member_id=? ORDER BY id DESC LIMIT 50').bind(id).all()).results;
  const firstCons = await env.DB.prepare('SELECT MIN(accepted_at) t FROM consents WHERE member_id=?').bind(id).first();
  const reg = h.filter(x => x.kind === 'create').map(x => x.changed_at).sort()[0] || (firstCons && firstCons.t) || '';
  return { registered_at: reg, profile_updated_at: h.length ? h[0].changed_at : reg, history: h.map(x => ({ kind: x.kind, fields: x.fields ? x.fields.split(',') : [], at: x.changed_at })) };
}
async function meView(env, s) {
  return {
    ...(await profileDates(env, s.id)),
    status: s.status, nickname: s.nickname || '', age_band: s.age_band || '', nationality: s.nationality || '', gender: s.gender || '',
    prefecture: s.prefecture || '', municipality: s.municipality || '', live_nerima: !!s.live_nerima, work_nerima: !!s.work_nerima,
    work_status: s.work_status || '', affiliations: affsOf(await open(env, s.employer_enc), s), work_municipality: s.work_municipality || '', occupation: s.occupation || '',
    locale: s.locale || 'ja', is_admin: !!s.is_admin, tester: await isTester(env, s), open: (await setting(env, 'receipt_open', '0')) === '1',
  };
}

async function saveProfile(req, env, s) {
  if (s.status === 'withdrawn') fail(403, 'withdrawn');
  const b = await body(req, 5000);
  const first = s.status !== 'active';
  if (first && !(b.agree_privacy && b.agree_terms)) fail(400, 'consent_required');
  if (first && (await setting(env, 'receipt_open', '0')) !== '1' && !s.is_admin && !(await isTester(env, s))) fail(403, 'closed');
  const v = {
    nickname: str(b.nickname, 30, true), age_band: pick(b.age_band, AGE, true), nationality: str(b.nationality, 60, true), gender: pick(b.gender, GENDER, true),
    prefecture: str(b.prefecture, 20, true), municipality: str(b.municipality, 40, true),
    live_nerima: b.live_nerima ? 1 : 0, work_nerima: b.work_nerima ? 1 : 0,
    work_status: pick(b.work_status, WORK, true),
    locale: pick(b.locale || 'ja', LOCALES, true),
  };
  if (!v.live_nerima && !v.work_nerima) fail(400, 'not_eligible');
  // 勤務先・所属先は3つまで。入力した行は3項目そろっていること
  const rawAffs = Array.isArray(b.affiliations) ? b.affiliations : (b.employer || b.occupation || b.work_municipality ? [{ employer: b.employer, municipality: b.work_municipality, occupation: b.occupation }] : []);
  if (rawAffs.length > 3) fail(400, 'invalid');
  const affs = rawAffs.map(a => ({ employer: str(a && a.employer, 100), municipality: str(a && a.municipality, 40), occupation: str(a && a.occupation, 60) })).filter(a => a.employer || a.municipality || a.occupation);
  if (affs.some(a => !a.employer || !a.municipality || !a.occupation)) fail(400, 'work_required');
  if (v.work_status === 'employed' && !affs.length) fail(400, 'work_required');
  if (v.age_band === '10s' && !b.minor_ok) fail(400, 'minor_consent');
  const isNerima = x => x === '練馬区' || /nerima/i.test(x);
  if (v.live_nerima && !isNerima(v.municipality)) fail(400, 'residence_mismatch');
  if (v.work_nerima && affs.length && !affs.some(a => isNerima(a.municipality))) fail(400, 'work_mismatch');
  v.employer = affs.length ? JSON.stringify(affs) : '';
  v.work_municipality = affs.map(a => a.municipality).join(' / ');
  v.occupation = affs.map(a => a.occupation).join(' / ');
  // 変更履歴：前回の内容と比べて変わった項目名と、保存後の内容（暗号化）を残す
  const prevAffs = affsOf(await open(env, s.employer_enc), s);
  const prev = { nickname: s.nickname || '', age_band: s.age_band || '', gender: s.gender || '', nationality: s.nationality || '', prefecture: s.prefecture || '', municipality: s.municipality || '', live_nerima: s.live_nerima ? 1 : 0, work_nerima: s.work_nerima ? 1 : 0, work_status: s.work_status || '', affiliations: JSON.stringify(prevAffs), locale: s.locale || 'ja' };
  const next = { nickname: v.nickname, age_band: v.age_band, gender: v.gender, nationality: v.nationality, prefecture: v.prefecture, municipality: v.municipality, live_nerima: v.live_nerima, work_nerima: v.work_nerima, work_status: v.work_status, affiliations: JSON.stringify(affs), locale: v.locale };
  const changed = first ? Object.keys(next) : Object.keys(next).filter(k => String(prev[k]) !== String(next[k]));
  if (!first && !changed.length) return json({ ok: true, unchanged: true });
  const stmts = [env.DB.prepare(`UPDATE members SET nickname=?, age_band=?, nationality=?, gender=?, prefecture=?, municipality=?, live_nerima=?, work_nerima=?, work_status=?, employer_enc=?, work_municipality=?, occupation=?, locale=?, status='active', updated_at=? WHERE id=?`)
    .bind(v.nickname, v.age_band, v.nationality, v.gender, v.prefecture, v.municipality, v.live_nerima, v.work_nerima, v.work_status, await seal(env, v.employer), v.work_municipality, v.occupation, v.locale, iso(), s.id)];
  stmts.push(env.DB.prepare('INSERT INTO profile_history(member_id, kind, fields, snapshot_enc, changed_at) VALUES(?,?,?,?,?)').bind(s.id, first ? 'create' : 'update', changed.join(','), await seal(env, JSON.stringify({ ...next, affiliations: affs })), iso()));
  if (b.agree_privacy && b.agree_terms) stmts.push(env.DB.prepare('INSERT INTO consents(member_id, privacy_version, terms_version, locale, accepted_at) VALUES(?,?,?,?,?)').bind(s.id, PRIVACY_VERSION, TERMS_VERSION, v.locale, iso()));
  await env.DB.batch(stmts);
  return json({ ok: true });
}
// 退会・削除の完了処理（管理画面から、または申請から30日で自動）
async function eraseMember(env, r, deleteSubmissions) {
  const DB = env.DB;
  const st = [
    DB.prepare("UPDATE members SET nickname=NULL, age_band=NULL, nationality=NULL, gender=NULL, prefecture=NULL, municipality=NULL, employer_enc=NULL, work_municipality=NULL, occupation=NULL, sub_hash=?, status='withdrawn', updated_at=? WHERE id=?").bind('deleted:' + r.member_id, iso(), r.member_id),
    DB.prepare('DELETE FROM sessions WHERE member_id=?').bind(r.member_id),
    DB.prepare('DELETE FROM profile_history WHERE member_id=?').bind(r.member_id),
    DB.prepare("UPDATE privacy_requests SET status='done', completed_at=? WHERE id=?").bind(iso(), r.id),
  ];
  if (deleteSubmissions) st.push(DB.prepare('DELETE FROM submissions WHERE member_id=?').bind(r.member_id));
  else st.push(DB.prepare('UPDATE submissions SET member_id=NULL WHERE member_id=?').bind(r.member_id));
  await DB.batch(st);
}
function affsOf(plain, row) {   // 旧形式（勤務先1つの文字列）も読めるようにする
  if (!plain) return [];
  try { const a = JSON.parse(plain); if (Array.isArray(a)) return a; } catch {}
  return [{ employer: plain, municipality: row.work_municipality || '', occupation: row.occupation || '' }];
}
async function isTester(env, s) { const t = await setting(env, 'testers', ''); return t.split(',').includes(s.id); }

async function withdraw(env, s) {
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO privacy_requests(id, member_id, type, requested_at) VALUES(?,?,?,?)').bind(id, s.id, 'delete', iso()),
    env.DB.prepare("UPDATE members SET status='withdrawn', updated_at=? WHERE id=?").bind(iso(), s.id),
    env.DB.prepare('DELETE FROM sessions WHERE member_id=?').bind(s.id),
  ]);
  return clearCookie(json({ ok: true }));
}

async function submit(req, env, s) {
  if (s.status !== 'active') fail(403, 'profile_required');
  if (!s.live_nerima && !s.work_nerima) fail(403, 'not_eligible');
  if ((await setting(env, 'receipt_open', '0')) !== '1' && !s.is_admin && !(await isTester(env, s))) fail(403, 'closed');
  const cons = await env.DB.prepare('SELECT 1 FROM consents WHERE member_id=? AND privacy_version=? AND terms_version=?').bind(s.id, PRIVACY_VERSION, TERMS_VERSION).first();
  if (!cons) fail(403, 'consent_required');
  const b = await body(req, 20000);
  const idem = str(b.idem_key, 64, true);
  const dup = await env.DB.prepare('SELECT receipt_no, created_at FROM submissions WHERE idem_key=? AND member_id=?').bind(idem, s.id).first();
  if (dup) return json({ receipt_no: dup.receipt_no, created_at: dup.created_at, duplicate: true });
  await limit(env, 'sub:' + s.id, 10, 86400);
  const v = {
    category: pick(b.category, CATEGORIES, true), kind: pick(b.kind, KINDS, true), title: str(b.title, 80, true),
    target: str(b.target, 120), body: str(b.body, 4000, true), desired: str(b.desired, 2000), lang: pick(b.lang || s.locale || 'ja', LOCALES, true),
    consent: b.external_use_consent ? 1 : 0,
  };
  const id = crypto.randomUUID();
  const receipt = 'EV-' + new Date().toISOString().slice(2, 7).replace('-', '') + '-' + b32enc(rand(5)).slice(0, 8);
  await env.DB.prepare(`INSERT INTO submissions(id, member_id, receipt_no, idem_key, category, kind, title, target_enc, body_enc, desired_enc, original_lang, external_use_consent, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(id, s.id, receipt, idem, v.category, v.kind, v.title, await seal(env, v.target), await seal(env, v.body), await seal(env, v.desired), v.lang, v.consent, iso(), iso()).run();
  return json({ receipt_no: receipt, created_at: iso() });
}

async function contact(req, env) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  await limit(env, 'contact:' + await sha256hex((env.SUB_PEPPER || '') + ip), 5, 3600);
  const b = await body(req, 8000);
  const s = await session(req, env);
  const kind = pick(b.kind, ['system', 'privacy', 'rights', 'other'], true);
  const text = str(b.body, 2000, true);
  const reply = str(b.reply_to, 200);
  if (reply && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply)) fail(400, 'invalid_email');
  await env.DB.prepare('INSERT INTO contacts(id, member_id, kind, body_enc, reply_to_enc, created_at) VALUES(?,?,?,?,?,?)')
    .bind(crypto.randomUUID(), s ? s.id : null, kind, await seal(env, text), await seal(env, reply), iso()).run();
  return json({ ok: true });
}

/* ---------- Webhook ---------- */
async function webhook(req, env, ctx) {
  const raw = await req.text();
  const sig = req.headers.get('x-line-signature') || '';
  if (!env.LINE_MESSAGING_CHANNEL_SECRET) fail(500, 'not_configured');
  const calc = b64(await hmac(env.LINE_MESSAGING_CHANNEL_SECRET, raw));
  if (!safeEq(calc, sig)) return json({ error: 'bad_signature' }, 401);
  let data; try { data = JSON.parse(raw); } catch { return json({ ok: true }); }
  const events = Array.isArray(data.events) ? data.events : [];
  const work = [];
  for (const ev of events) {
    const id = ev.webhookEventId; if (!id) continue;
    const r = await env.DB.prepare('INSERT OR IGNORE INTO webhook_events(event_id, type, received_at) VALUES(?,?,?)').bind(id, ev.type || '', nowSec()).run();
    if (!r.meta.changes) continue;                         // 再送の重複は処理しない
    if (env.BOT_REPLY === 'on' && env.LINE_MESSAGING_ACCESS_TOKEN && ev.replyToken && (ev.type === 'follow' || ev.type === 'message')) work.push(reply(env, ev));
    // メッセージ本文は保存しない・ログにも残さない
  }
  if (work.length) ctx.waitUntil(Promise.allSettled(work));
  return json({ ok: true });
}
async function reply(env, ev) {
  const u = site(env);
  const text = ev.type === 'follow'
    ? `EVERY VOICE MATTERS.\nすべての声に価値がある。\n\nご意見・ご提案はWebから受け付けています。\nVoices are accepted on the web.\n${u}submit/\n\n言語の選択 / Language:\n${u}`
    : `このトークでは意見を受け付けていません。\nPlease send your voice from the web form.\n${u}submit/`;
  await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.LINE_MESSAGING_ACCESS_TOKEN },
    body: JSON.stringify({ replyToken: ev.replyToken, messages: [{ type: 'text', text }] }),
  });
}

/* ---------- 管理 ---------- */
async function admin(req, env, url, s) {
  const p = url.pathname.slice('/api/admin'.length), M = req.method;
  const actor = 'admin';
  if (p === '/claim' && M === 'POST') {
    const b = await body(req, 500);
    if (await setting(env, 'admin_totp')) fail(403, 'already_claimed');
    if (!env.ADMIN_SETUP_TOKEN || !safeEq(str(b.setup_token, 200, true), env.ADMIN_SETUP_TOKEN)) { await audit(env, s.id, 'admin.claim', '', 'denied'); fail(403, 'denied'); }
    const secret = b32enc(rand(20));
    await setSetting(env, 'admin_pending', JSON.stringify({ member: s.id, secret: await seal(env, secret), at: nowSec() }));
    return json({ otpauth: `otpauth://totp/EVERY%20VOICE%20MATTERS.:admin?secret=${secret}&issuer=EVERY%20VOICE%20MATTERS.&digits=6&period=30`, secret });
  }
  if (p === '/mfa' && M === 'POST') {
    const b = await body(req, 200);
    const cur = await setting(env, 'admin_totp');
    if (!cur) {
      const pend = JSON.parse((await setting(env, 'admin_pending')) || 'null');
      if (!pend || pend.member !== s.id || nowSec() - pend.at > 900) fail(403, 'denied');
      if (!(await totpOk(await open(env, pend.secret), b.code))) { await audit(env, s.id, 'admin.mfa', '', 'fail'); fail(403, 'mfa_failed'); }
      await env.DB.batch([
        env.DB.prepare('UPDATE members SET is_admin=1 WHERE id=?').bind(s.id),
        env.DB.prepare("INSERT INTO settings(k,v) VALUES('admin_totp',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(pend.secret),
        env.DB.prepare("DELETE FROM settings WHERE k='admin_pending'"),
        env.DB.prepare('UPDATE sessions SET mfa_at=? WHERE token_hash=?').bind(nowSec(), s.token_hash),
      ]);
      await audit(env, s.id, 'admin.enroll', '');
      return json({ ok: true });
    }
    if (!s.is_admin) fail(403, 'denied');
    await limit(env, 'mfa:' + s.id, 8, 900);
    if (!(await totpOk(await open(env, cur), b.code))) { await audit(env, s.id, 'admin.mfa', '', 'fail'); fail(403, 'mfa_failed'); }
    await env.DB.prepare('UPDATE sessions SET mfa_at=? WHERE token_hash=?').bind(nowSec(), s.token_hash).run();
    await audit(env, s.id, 'admin.mfa', '');
    return json({ ok: true });
  }
  if (p === '/state' && M === 'GET') return json({ claimed: !!(await setting(env, 'admin_totp')), is_admin: !!s.is_admin, mfa: !!(s.is_admin && nowSec() - s.mfa_at < MFA_TTL) });
  if (!s.is_admin) fail(403, 'denied');
  if (nowSec() - s.mfa_at > MFA_TTL) fail(401, 'mfa_required');

  const DB = env.DB;
  const one = async (sql, ...a) => DB.prepare(sql).bind(...a).first();
  const all = async (sql, ...a) => (await DB.prepare(sql).bind(...a).all()).results;
  const m = p.match(/^\/([a-z_]+)(?:\/([A-Za-z0-9-]+))?(?:\/([a-z]+))?$/) || [];
  const [, res, id, sub] = m;

  if (res === 'dashboard' && M === 'GET') {
    const mon = new Date().toISOString().slice(0, 7);
    const q = async (sql, ...a) => (await one(sql, ...a)).n;
    return json({
      members: await q("SELECT COUNT(*) n FROM members WHERE status='active'"),
      pending: await q("SELECT COUNT(*) n FROM members WHERE status='pending'"),
      submissions: await q('SELECT COUNT(*) n FROM submissions'),
      this_month: await q('SELECT COUNT(*) n FROM submissions WHERE substr(created_at,1,7)=?', mon),
      unreviewed: await q("SELECT COUNT(*) n FROM submissions WHERE status='received'"),
      important: await q("SELECT COUNT(*) n FROM submissions WHERE priority='high' AND status NOT IN ('closed','rejected','improved')"),
      proposed: await q("SELECT COUNT(*) n FROM submissions WHERE status IN ('proposed','awaiting')"),
      improved: await q("SELECT COUNT(*) n FROM submissions WHERE status='improved'"),
      contacts: await q("SELECT COUNT(*) n FROM contacts WHERE status='new'"),
      deletions: await q("SELECT COUNT(*) n FROM privacy_requests WHERE status='requested'"),
      open: (await setting(env, 'receipt_open', '0')) === '1',
    });
  }
  if (res === 'members' && M === 'GET' && !id) {
    const f = url.searchParams; const w = ['1=1'], a = [];
    for (const k of ['age_band', 'nationality', 'gender', 'occupation', 'locale', 'status', 'municipality']) if (f.get(k)) { w.push(k + '=?'); a.push(f.get(k)); }
    if (f.get('q')) { w.push('(nickname LIKE ? OR occupation LIKE ? OR municipality LIKE ?)'); const q = '%' + f.get('q') + '%'; a.push(q, q, q); }
    return json({ members: await all(`SELECT id, nickname, age_band, nationality, gender, prefecture, municipality, live_nerima, work_nerima, work_status, work_municipality, occupation, locale, status, created_at FROM members WHERE ${w.join(' AND ')} ORDER BY created_at DESC LIMIT 500`, ...a) });
  }
  if (res === 'members' && id && M === 'GET') {
    const r = await one('SELECT * FROM members WHERE id=?', id); if (!r) fail(404, 'not_found');
    await audit(env, actor, 'member.view', id);
    const cons = await all('SELECT privacy_version, terms_version, locale, accepted_at FROM consents WHERE member_id=? ORDER BY accepted_at DESC', id);
    delete r.sub_hash; r.affiliations = affsOf(await open(env, r.employer_enc), r); delete r.employer_enc;
    const hist = await Promise.all((await all('SELECT kind, fields, snapshot_enc, changed_at FROM profile_history WHERE member_id=? ORDER BY id DESC LIMIT 100', id)).map(async x => ({ kind: x.kind, fields: x.fields ? x.fields.split(',') : [], at: x.changed_at, snapshot: JSON.parse((await open(env, x.snapshot_enc)) || '{}') })));
    const dates = await profileDates(env, id);
    return json({ member: { ...r, registered_at: dates.registered_at, profile_updated_at: dates.profile_updated_at }, history: hist, consents: cons, submissions: await all('SELECT id, receipt_no, title, status, created_at FROM submissions WHERE member_id=? ORDER BY created_at DESC', id) });
  }
  if (res === 'testers' && M === 'POST') { const b = await body(req, 2000); await setSetting(env, 'testers', (b.ids || []).filter(x => /^[0-9a-f-]{36}$/.test(x)).join(',')); await audit(env, actor, 'testers.set', ''); return json({ ok: true }); }

  if (res === 'submissions' && M === 'GET' && !id) {
    const f = url.searchParams; const w = ['1=1'], a = [];
    for (const k of ['status', 'category', 'priority', 'kind']) if (f.get(k)) { w.push('s.' + k + '=?'); a.push(f.get(k)); }
    if (f.get('month')) { w.push('substr(s.created_at,1,7)=?'); a.push(f.get('month')); }
    return json({ submissions: await all(`SELECT s.id, s.receipt_no, s.category, s.kind, s.title, s.status, s.priority, s.original_lang, s.external_use_consent, s.created_at, m.nickname, m.age_band, m.occupation FROM submissions s LEFT JOIN members m ON m.id=s.member_id WHERE ${w.join(' AND ')} ORDER BY s.created_at DESC LIMIT 500`, ...a) });
  }
  if (res === 'submissions' && id && M === 'GET') {
    const r = await one('SELECT * FROM submissions WHERE id=?', id); if (!r) fail(404, 'not_found');
    await audit(env, actor, 'submission.view', id);
    const mem = r.member_id ? await one('SELECT id, nickname, age_band, nationality, occupation, municipality, work_municipality, locale FROM members WHERE id=?', r.member_id) : null;
    return json({ submission: { ...r, target: await open(env, r.target_enc), body: await open(env, r.body_enc), desired: await open(env, r.desired_enc), translation: await open(env, r.translation_enc), memo: await open(env, r.memo_enc), target_enc: undefined, body_enc: undefined, desired_enc: undefined, translation_enc: undefined, memo_enc: undefined }, member: mem });
  }
  if (res === 'submissions' && id && M === 'PATCH') {
    const b = await body(req, 30000);
    const sets = [], a = [];
    if (b.status !== undefined) { sets.push('status=?'); a.push(pick(b.status, SUB_STATUS, true)); }
    if (b.priority !== undefined) { sets.push('priority=?'); a.push(pick(b.priority, ['low', 'normal', 'high'], true)); }
    if (b.category !== undefined) { sets.push('category=?'); a.push(pick(b.category, CATEGORIES, true)); }
    if (b.redacted !== undefined) { sets.push('redacted=?'); a.push(str(b.redacted, 4000)); }
    if (b.translation !== undefined) { sets.push('translation_enc=?'); a.push(await seal(env, str(b.translation, 8000))); }
    if (b.memo !== undefined) { sets.push('memo_enc=?'); a.push(await seal(env, str(b.memo, 4000))); }
    if (!sets.length) fail(400, 'nothing');
    sets.push('updated_at=?'); a.push(iso());
    await DB.prepare(`UPDATE submissions SET ${sets.join(',')} WHERE id=?`).bind(...a, id).run();
    await audit(env, actor, 'submission.update', id);
    return json({ ok: true });
  }

  const simple = {
    proposals: { cols: ['title', 'target_type', 'target_name', 'summary', 'proposal', 'submission_ids', 'status', 'sent_at', 'response', 'outcome'], order: 'updated_at DESC' },
    reports: { cols: ['period', 'locale', 'title', 'body', 'stats_json', 'state'], order: 'period DESC' },
    activities: { cols: ['date', 'target_type', 'summary', 'status', 'state'], order: 'date DESC' },
  }[res];
  if (simple) {
    if (M === 'GET' && !id) return json({ items: await all(`SELECT * FROM ${res} ORDER BY ${simple.order} LIMIT 500`) });
    if (M === 'DELETE' && id) { await DB.prepare(`DELETE FROM ${res} WHERE id=?`).bind(id).run(); await audit(env, actor, res + '.delete', id); return json({ ok: true }); }
    if (M === 'POST' || M === 'PATCH') {
      const b = await body(req, 60000); const v = {};
      for (const c of simple.cols) if (b[c] !== undefined) v[c] = str(b[c], 20000);
      if (v.state && !['draft', 'published'].includes(v.state)) fail(400, 'invalid');
      if (v.status && res === 'proposals' && !['draft', 'approved', 'sent', 'answered', 'improved', 'closed'].includes(v.status)) fail(400, 'invalid');
      if (res === 'proposals' && ['sent'].includes(v.status) && !b.approved) fail(400, 'approval_required');   // 送付は本人承認後のみ
      const k = Object.keys(v);
      if (M === 'POST') {
        const nid = crypto.randomUUID(); const extra = res === 'proposals' ? ['created_at', 'updated_at'] : ['updated_at'];
        const cols = [...k, ...extra, 'id']; const vals = [...k.map(x => v[x]), ...extra.map(() => iso()), nid];
        if (v.state === 'published') { cols.push('published_at'); vals.push(iso()); }
        await DB.prepare(`INSERT INTO ${res}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`).bind(...vals).run();
        await audit(env, actor, res + '.create', nid);
        return json({ id: nid });
      }
      if (!id || !k.length) fail(400, 'nothing');
      const sets = k.map(x => x + '=?'), vals = k.map(x => v[x]);
      sets.push('updated_at=?'); vals.push(iso());
      if (v.state === 'published') { sets.push("published_at=COALESCE(published_at, ?)"); vals.push(iso()); }
      await DB.prepare(`UPDATE ${res} SET ${sets.join(',')} WHERE id=?`).bind(...vals, id).run();
      await audit(env, actor, res + '.update', id);
      return json({ ok: true });
    }
  }

  if (res === 'contacts' && M === 'GET') {
    const r = await all('SELECT * FROM contacts ORDER BY created_at DESC LIMIT 300');
    await audit(env, actor, 'contacts.view', '');
    return json({ items: await Promise.all(r.map(async x => ({ id: x.id, kind: x.kind, status: x.status, created_at: x.created_at, member_id: x.member_id, body: await open(env, x.body_enc), reply_to: await open(env, x.reply_to_enc) }))) });
  }
  if (res === 'contacts' && id && M === 'PATCH') { const b = await body(req, 200); await DB.prepare('UPDATE contacts SET status=? WHERE id=?').bind(pick(b.status, ['new', 'done'], true), id).run(); return json({ ok: true }); }

  if (res === 'privacy' && M === 'GET') return json({ items: await all('SELECT r.*, m.nickname FROM privacy_requests r LEFT JOIN members m ON m.id=r.member_id ORDER BY requested_at DESC LIMIT 300') });
  if (res === 'privacy' && id && sub === 'complete' && M === 'POST') {
    const r = await one('SELECT * FROM privacy_requests WHERE id=?', id); if (!r) fail(404, 'not_found');
    const b = await body(req, 200);
    await eraseMember(env, r, !!b.delete_submissions);
    await audit(env, actor, 'privacy.complete', id);
    return json({ ok: true });
  }

  if (res === 'settings' && M === 'GET') return json({ receipt_open: (await setting(env, 'receipt_open', '0')) === '1', testers: (await setting(env, 'testers', '')).split(',').filter(Boolean) });
  if (res === 'settings' && M === 'PATCH') {
    const b = await body(req, 500);
    if (b.receipt_open !== undefined) { await setSetting(env, 'receipt_open', b.receipt_open ? '1' : '0'); await audit(env, actor, 'settings.receipt', b.receipt_open ? 'open' : 'closed'); }
    return json({ ok: true });
  }
  if (res === 'stats' && M === 'GET') {
    const mon = url.searchParams.get('month') || new Date().toISOString().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(mon)) fail(400, 'invalid');
    const grp = async col => (await all(`SELECT ${col} k, COUNT(*) n FROM submissions s LEFT JOIN members m ON m.id=s.member_id WHERE substr(s.created_at,1,7)=? GROUP BY ${col}`, mon)).map(x => ({ k: x.k || 'na', n: x.n < 5 ? '<5' : x.n }));   // 少数は秘匿
    return json({
      month: mon,
      total: (await one('SELECT COUNT(*) n FROM submissions WHERE substr(created_at,1,7)=?', mon)).n,
      members: (await one("SELECT COUNT(*) n FROM members WHERE status='active'")).n,
      by_category: await grp('s.category'), by_kind: await grp('s.kind'), by_status: await grp('s.status'),
      by_age: await grp('m.age_band'), by_occupation: await grp('m.occupation'), by_lang: await grp('s.original_lang'),
      proposals: (await one("SELECT COUNT(*) n FROM proposals WHERE substr(COALESCE(sent_at,''),1,7)=?", mon)).n,
    });
  }
  if (res === 'audit' && M === 'GET') return json({ items: await all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 300') });
  fail(404, 'not_found');
}
