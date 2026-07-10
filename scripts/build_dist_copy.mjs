import { access, copyFile, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
const root = process.cwd();
const distDir = path.join(root, 'dist');
const vendorDir = path.resolve(root, '..', '..', 'QNotes', 'public', 'vendor', 'editorjs-collab-chat');

async function exists(target) {
  try {
    await access(target, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function safeCopy(src, dest) {
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(src, dest);
  console.log(`copied: ${path.relative(root, src)} -> ${dest}`);
}

async function main() {
  console.log('开始构建 editorjs-collab-chat...');
  await execAsync('npx --yes vite build', { cwd: root, windowsHide: true });

  if (!(await exists(path.join(distDir, 'collabChat.umd.js')))) {
    throw new Error('找不到 dist/collabChat.umd.js');
  }

  await mkdir(vendorDir, { recursive: true });
  await safeCopy(path.join(distDir, 'collabChat.umd.js'), path.join(vendorDir, 'collabChat.umd.js'));

  if (await exists(path.join(distDir, 'collabChat.mjs'))) {
    await safeCopy(path.join(distDir, 'collabChat.mjs'), path.join(vendorDir, 'collabChat.mjs'));
  }
  if (await exists(path.join(distDir, 'index.d.ts'))) {
    await safeCopy(path.join(distDir, 'index.d.ts'), path.join(vendorDir, 'index.d.ts'));
  }

  console.log('editorjs-collab-chat 构建并复制完成。');
}

main().catch((error) => {
  console.error('build_dist_copy 失败:', error && error.message ? error.message : error);
  process.exit(1);
});
