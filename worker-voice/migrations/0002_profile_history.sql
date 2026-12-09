-- プロフィールの登録・変更履歴（内容は暗号化して保存）
CREATE TABLE IF NOT EXISTS profile_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL, kind TEXT, fields TEXT, snapshot_enc TEXT, changed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_profile_history_member ON profile_history(member_id, changed_at);
