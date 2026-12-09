// SUB_PEPPER / DATA_KEY / ADMIN_SETUP_TOKEN を作って Cloudflare に登録し、控えをデスクトップに保存する
import crypto from 'crypto'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { execSync } from 'child_process';
const keys = {}; for (const n of ['SUB_PEPPER', 'DATA_KEY', 'ADMIN_SETUP_TOKEN']) keys[n] = crypto.randomBytes(32).toString('base64');
const home = os.homedir();
const dir = [path.join(home, 'OneDrive', 'デスクトップ'), path.join(home, 'OneDrive', 'Desktop'), path.join(home, 'Desktop'), home].find(d => fs.existsSync(d));
const memo = path.join(dir, 'voice-api-keys.txt');
fs.writeFileSync(memo, 'EVERY VOICE MATTERS. voice-api の鍵（' + new Date().toLocaleString('ja-JP') + ' 作成）\r\nパスワード管理アプリに移したら、このファイルは削除してください。\r\n\r\n' + Object.entries(keys).map(([k, v]) => k + ' = ' + v).join('\r\n') + '\r\n');
const tmp = path.join(os.tmpdir(), 'voice-keys-' + Date.now() + '.json');
fs.writeFileSync(tmp, JSON.stringify(keys));
try { execSync('npx wrangler secret bulk "' + tmp + '"', { stdio: 'inherit' }); }
finally { fs.unlinkSync(tmp); }
console.log('\n3つの鍵を登録しました。控えの保存先: ' + memo);
