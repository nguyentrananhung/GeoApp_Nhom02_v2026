export function createWasmWorkspace({ exports: { memory, __heap_base: heapBase } }) {
  return (...sizes) => {
    let end = heapBase.value;
    const offsets = sizes.map(bytes => {
      const offset = Math.ceil(end / 8) * 8;
      end = offset + bytes;
      return offset;
    });
    const extraPages = Math.ceil((end - memory.buffer.byteLength) / 65536);
    if (extraPages > 0) memory.grow(extraPages);
    return { buffer: memory.buffer, offsets };
  };
}
