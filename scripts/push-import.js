// Надсилає в платформу файл із даними реклами (знято конектором Meta) або з пропозиціями.
// node scripts/push-import.js <import/meta|proposals> <файл.json>
// node scripts/push-import.js get <proposals|experiments>   — прочитати з платформи
// Ключ проєкту: змінна ADS_PROJECT_KEY або файл .ads-project-key у корені репозиторію (у git не потрапляє).
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const [what, file] = process.argv.slice(2);
  const read = what === 'get' && ['proposals', 'experiments'].includes(file);
  if (!read && (!['import/meta', 'proposals'].includes(what) || !file)) throw new Error('Вживання: node scripts/push-import.js <import/meta|proposals> <файл.json>');
  const keyFile = path.join(__dirname, '../.ads-project-key');
  const key = (process.env.ADS_PROJECT_KEY || (fs.existsSync(keyFile) ? fs.readFileSync(keyFile, 'utf8') : '')).trim();
  if (!key) throw new Error('Нема ключа проєкту');
  const base = process.env.ADS_URL || 'https://ads.fineko.space';
  const res = await fetch(`${base}/api/${read ? file : what}`, { method: read ? 'GET' : 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: read ? undefined : fs.readFileSync(file, 'utf8'), signal: AbortSignal.timeout(60_000) });
  const text = await res.text();
  console.log(res.status, text.slice(0, read ? 60_000 : 2000));
  if (!res.ok) process.exitCode = 1;
})().catch((e) => { console.error(e.message); process.exitCode = 1; });
