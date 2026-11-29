import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const cacheDirectory = process.env.GEOAPP_ELECTRON_ZIP_DIR;
const outputDirectory = resolve(root, process.argv[2] ?? 'out');
const platform = process.argv[3] ?? 'win32';
if (platform !== 'win32' && platform !== 'linux') throw new Error('Chọn nền tảng win32 hoặc linux.');
const temporaryRoot = resolve(tmpdir());
const stage = await mkdtemp(join(temporaryRoot, 'geoapp-package-'));

try {
  await cp(join(root, 'dist'), join(stage, 'dist'), { recursive: true });
  for (const file of [manifest.main, 'electron/location.cjs', 'electron/preload.cjs', 'electron/icon.ico']) {
    await cp(join(root, file), join(stage, file));
  }
  await writeFile(join(stage, 'package.json'), JSON.stringify({
    name: manifest.name,
    productName: manifest.productName,
    description: manifest.description,
    author: manifest.author,
    version: manifest.version,
    main: manifest.main,
  }));

  const paths = await packager({
    dir: stage,
    out: outputDirectory,
    name: manifest.productName,
    ...(platform === 'win32' ? { icon: join(root, 'electron', 'icon.ico') } : {}),
    appVersion: manifest.version,
    electronVersion: manifest.devDependencies.electron,
    electronZipDir: cacheDirectory || undefined,
    platform,
    arch: 'x64',
    asar: true,
    overwrite: true,
    prune: false,
  });
  for (const path of paths) console.log(`Gói ${platform} x64 đã tạo tại ${path}`);
} finally {
  if (dirname(stage) === temporaryRoot) await rm(stage, { recursive: true, force: true });
}
