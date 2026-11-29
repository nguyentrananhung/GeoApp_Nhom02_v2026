import { spawnSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const compiler = process.env.GEOAPP_CLANGXX || 'clang++';
const sources = ['page_warp.cpp', 'mosaic_colors.cpp'].map(name => fileURLToPath(new URL(name, import.meta.url)));
const output = fileURLToPath(new URL('../renderer/geometry_kernels.wasm', import.meta.url));
const build = spawnSync(compiler, [
  '--target=wasm32-unknown-unknown', '-std=c++20', '-O3', '-ffp-contract=off', '-nostdlib',
  '-Wall', '-Wextra', '-Werror', '-Wl,--no-entry', '-Wl,--export=warp_page',
  '-Wl,--export=color_mosaic', '-Wl,--export=__heap_base', '-Wl,--export-memory', ...sources, '-o', output,
], { stdio: 'inherit' });

if (build.error) console.error('Cần Clang và wasm-ld để tạo lại tệp Wasm.', build.error.message);
if (build.status === 0) chmodSync(output, 0o644);
process.exitCode = build.status ?? 1;
