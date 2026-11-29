import assert from 'node:assert/strict';
import test from 'node:test';
import { requestCurrentLocation } from '../currentLocation.js';

test('Electron sử dụng tọa độ do Windows cung cấp', async () => {
  const position = { latitude: 21.03, longitude: 105.85, accuracy: 25 };
  const result = await requestCurrentLocation({ native: { current: async () => ({ ok: true, ...position }) } });
  assert.deepEqual(result, { position });
});

test('Windows từ chối quyền thì hiển thị hướng dẫn bật định vị', async () => {
  const result = await requestCurrentLocation({
    native: { current: async () => ({ ok: false, reason: 'permission' }) },
  });
  assert.match(result.message, /Dịch vụ vị trí.*Windows/);
});

test('Bản Web dùng quyền trình duyệt và từ chối tọa độ ngoài phạm vi', async () => {
  const position = { latitude: 21.03, longitude: 105.85, accuracy: 25 };
  const browser = { getCurrentPosition: resolve => resolve({ coords: position }) };
  assert.deepEqual(await requestCurrentLocation({ browser }), { position });

  const invalidBrowser = { getCurrentPosition: resolve => resolve({ coords: { ...position, latitude: 91 } }) };
  assert.match((await requestCurrentLocation({ browser: invalidBrowser })).message, /tọa độ hợp lệ/);

  const deniedBrowser = { getCurrentPosition: (_, reject) => reject({ code: 1 }) };
  assert.match((await requestCurrentLocation({ browser: deniedBrowser })).message, /cài đặt trình duyệt/);
});
