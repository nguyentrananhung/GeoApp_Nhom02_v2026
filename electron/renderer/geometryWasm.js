import wasmUrl from './geometry_kernels.wasm?url&no-inline';

export async function loadGeometryWasm() {
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error('Không đọc được bộ xử lý hình học Wasm.');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  return instance;
}
