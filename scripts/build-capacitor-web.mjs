// Capacitor용 www/ 폴더에 웹 앱 파일만 깔끔하게 복사합니다.
// (index.html, manifest.json, sw.js, css/, js/, assets/)
// 실행: 저장소(또는 이 폴더) 루트에서 `npm run build:web`
import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const scriptPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const root = scriptPath ? path.resolve(path.dirname(scriptPath), '..') : process.cwd();
const out = path.join(root, 'www');
const items = ['index.html', 'manifest.json', 'sw.js', 'css', 'js', 'assets'];

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  for (const item of items) {
    const src = path.join(root, item);
    if (!existsSync(src)) {
      console.warn('[build:web] skip (missing):', item);
      continue;
    }
    await cp(src, path.join(out, item), { recursive: true });
    console.log('[build:web] copied:', item);
  }

  console.log('[build:web] Capacitor web assets are ready in ./www');
}

main().catch((err) => {
  console.error('[build:web] failed:', err);
  process.exit(1);
});
