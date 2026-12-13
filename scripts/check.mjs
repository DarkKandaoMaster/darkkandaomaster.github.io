// 对仓库里自己写的脚本跑 node --check（只查语法，不执行）：assets/js/、scripts/、tests/ 和根目录的脚本。
// assets/vendor/ 是第三方代码，不在检查范围。
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const isScript = (name) => /\.m?js$/.test(name);
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path);
    return isScript(entry.name) ? [path] : [];
  });

const files = [
  ...['assets/js', 'scripts', 'tests'].flatMap((dir) => walk(join(root, dir))),
  ...readdirSync(root)
    .filter(isScript)
    .map((name) => join(root, name)),
];
let failed = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failed += 1;
    console.error(`${relative(root, file)}\n${error.stderr}`);
  }
}
console.log(`node --check：${files.length} 个文件，${failed} 个有语法错误`);
if (failed) process.exit(1);
