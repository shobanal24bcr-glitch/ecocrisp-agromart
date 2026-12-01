// Entry point so `node server.js` works exactly as specified, even though
// this backend is written in TypeScript (src/server.ts).
//
// It simply hands off to `tsx` (already a devDependency — see package.json)
// to run the real TypeScript entry point. Equivalent to `npm run dev`.
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(__dirname, 'src', 'server.ts');

const result = spawnSync('npx', ['tsx', 'watch', entry], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

process.exit(result.status ?? 1);
