# EVERY VOICE MATTERS. — voice-api

Cloudflare Worker + D1（カスタムドメイン voice-api.115en.com）。ログインは HttpOnly Cookie（__Host-evm、SameSite=Lax）。画面は `../voice/`（115en.com/voice/、GitHub Pages）。

- API: https://voice-api.115en.com
- LINE Login callback: https://voice-api.115en.com/auth/line/callback
- Webhook: https://voice-api.115en.com/api/line/webhook

## 秘密情報（wrangler secret でのみ設定。ここ・Git・チャットに書かない）

LINE_LOGIN_CHANNEL_SECRET / LINE_MESSAGING_CHANNEL_SECRET / LINE_MESSAGING_ACCESS_TOKEN（任意）/ SUB_PEPPER / DATA_KEY（32バイトのbase64）/ ADMIN_SETUP_TOKEN（必須は5つ。LINE_MESSAGING_ACCESS_TOKEN はBot返信を使うときだけ）

DATA_KEY と SUB_PEPPER は失うと既存データを復号・照合できなくなる。安全な場所に控えを保管。

## デプロイ

```
npx wrangler d1 create voice-db        # 出力の database_id を wrangler.toml へ
npx wrangler d1 execute voice-db --remote --file=schema.sql
npx wrangler secret put <NAME>         # 必須5つ
npx wrangler deploy
```

ロールバック: `npx wrangler rollback`。緊急停止: 管理画面「受付設定」で停止、または LINE Developers で Webhook をOFF。
バックアップ: D1 Time Travel（`npx wrangler d1 time-travel info voice-db`）で30日以内の任意時点に復元可。
