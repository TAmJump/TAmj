-- EVERY VOICE MATTERS. / voice-db
CREATE TABLE IF NOT EXISTS members(
  id TEXT PRIMARY KEY,
  sub_hash TEXT UNIQUE NOT NULL,
  nickname TEXT, age_band TEXT, nationality TEXT, gender TEXT,
  prefecture TEXT, municipality TEXT,
  live_nerima INTEGER DEFAULT 0, work_nerima INTEGER DEFAULT 0,
  work_status TEXT, employer_enc TEXT, work_municipality TEXT, occupation TEXT,
  locale TEXT DEFAULT 'ja',
  status TEXT DEFAULT 'pending',          -- pending / active / withdrawn
  is_admin INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS consents(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT, privacy_version TEXT, terms_version TEXT, locale TEXT, accepted_at TEXT
);
CREATE TABLE IF NOT EXISTS auth_states(
  state TEXT PRIMARY KEY, nonce TEXT, verifier TEXT, return_to TEXT, created_at INTEGER
);
CREATE TABLE IF NOT EXISTS login_codes(
  code_hash TEXT PRIMARY KEY, member_id TEXT, created_at INTEGER
);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY, member_id TEXT, mfa_at INTEGER DEFAULT 0,
  created_at INTEGER, expires_at INTEGER
);
CREATE TABLE IF NOT EXISTS submissions(
  id TEXT PRIMARY KEY, member_id TEXT,
  receipt_no TEXT UNIQUE, idem_key TEXT UNIQUE,
  category TEXT, kind TEXT, title TEXT,
  target_enc TEXT, body_enc TEXT, desired_enc TEXT,
  original_lang TEXT, translation_enc TEXT, redacted TEXT, memo_enc TEXT,
  status TEXT DEFAULT 'received', priority TEXT DEFAULT 'normal',
  external_use_consent INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT
);
CREATE INDEX IF NOT EXISTS sub_member ON submissions(member_id);
CREATE TABLE IF NOT EXISTS proposals(
  id TEXT PRIMARY KEY, title TEXT, target_type TEXT, target_name TEXT,
  summary TEXT, proposal TEXT, submission_ids TEXT,
  status TEXT DEFAULT 'draft', sent_at TEXT, response TEXT, outcome TEXT,
  created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS reports(
  id TEXT PRIMARY KEY, period TEXT, locale TEXT DEFAULT 'ja', title TEXT, body TEXT,
  stats_json TEXT, state TEXT DEFAULT 'draft', published_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS activities(
  id TEXT PRIMARY KEY, date TEXT, target_type TEXT, summary TEXT, status TEXT,
  state TEXT DEFAULT 'draft', published_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS contacts(
  id TEXT PRIMARY KEY, member_id TEXT, kind TEXT, body_enc TEXT, reply_to_enc TEXT,
  status TEXT DEFAULT 'new', created_at TEXT
);
CREATE TABLE IF NOT EXISTS privacy_requests(
  id TEXT PRIMARY KEY, member_id TEXT, type TEXT, status TEXT DEFAULT 'requested',
  requested_at TEXT, completed_at TEXT
);
CREATE TABLE IF NOT EXISTS webhook_events(event_id TEXT PRIMARY KEY, type TEXT, received_at INTEGER);
CREATE TABLE IF NOT EXISTS audit_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, action TEXT, object_id TEXT, at TEXT, result TEXT
);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS rate(k TEXT PRIMARY KEY, n INTEGER, window_start INTEGER);
INSERT OR IGNORE INTO settings(k,v) VALUES('receipt_open','0');
-- プロフィールの登録・変更履歴（内容は暗号化して保存）
CREATE TABLE IF NOT EXISTS profile_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL, kind TEXT, fields TEXT, snapshot_enc TEXT, changed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_profile_history_member ON profile_history(member_id, changed_at);
