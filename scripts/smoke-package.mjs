import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const executable = resolve(process.argv[2]);
const profile = await mkdtemp(join(tmpdir(), 'geoapp-smoke-'));
const args = ['--headless', '--remote-debugging-port=0', '--user-data-dir=' + profile];
if (process.platform === 'linux') {
  args.push('--ozone-platform=headless');
  if (process.env.GITHUB_ACTIONS === 'true') args.push('--no-sandbox');
}
const child = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
const closed = new Promise(resolveClosed => child.once('close', resolveClosed));
let spawnError;
let diagnostics = '';
child.on('error', error => { spawnError = error; });
child.stderr.setEncoding('utf8').on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-5000); });
let socket;

async function waitFor(probe) {
  const limit = Date.now() + 24_000;
  while (Date.now() < limit) {
    if (spawnError) throw spawnError;
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('GeoApp closed before the smoke test completed.');
    const value = await probe();
    if (value) return value;
    await delay(100);
  }
  throw new Error('Timed out waiting for GeoApp.');
}

try {
  const port = await waitFor(async () => {
    try {
      return Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  });
  const page = await waitFor(async () => {
    const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(2500) });
    return (await response.json()).find(target => target.url.startsWith('geoapp://') && target.webSocketDebuggerUrl);
  });
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((connected, reject) => {
    socket.addEventListener('open', connected, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let messageId = 0;
  function send(method, params = {}) {
    const id = ++messageId;
    return new Promise((accept, reject) => {
      const timeout = setTimeout(() => {
        socket.removeEventListener('message', onMessage);
        reject(new Error(method + ' timed out.'));
      }, 5000);
      function onMessage(event) {
        const message = JSON.parse(event.data);
        if (message.id !== id) return;
        socket.removeEventListener('message', onMessage);
        clearTimeout(timeout);
        if (message.error) reject(new Error(message.error.message));
        else accept(message.result);
      }
      socket.addEventListener('message', onMessage);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
    return response.result.value;
  }

  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
  await waitFor(() => evaluate('Boolean(document.querySelector(".leaflet-map"))'));
  await evaluate('location.hash = "#/hospitals"');
  await waitFor(() => evaluate(String.raw`Number(document.querySelector('#hospital-page .heading p')?.textContent.match(/(\d+) bệnh viện mẫu/)?.[1]) >= 58`));
  await evaluate(`document.querySelector('[aria-label="Tìm theo vị trí, bỏ lọc chuyên khoa"]').click()`);
  await evaluate(`[...document.querySelectorAll('#hospital-page button')]
    .find(button => button.textContent.trim() === 'Tìm bệnh viện tối ưu').click()`);
  await waitFor(() => evaluate(`Boolean(document.querySelector('.optimal-hospital-pin'))`));
  await evaluate('location.hash = "#/mosaic"');
  await waitFor(() => evaluate('document.querySelectorAll(".mosaic-preview canvas").length === 2'));
  const pixels = await waitFor(() => evaluate(`(() => {
    const c = document.querySelector('.mosaic-preview canvas');
    const pixels = Array.from(c.getContext('2d').getImageData(0, 0, 1, 1).data);
    return pixels[3] ? pixels : null;
  })()`));
  assert.equal(pixels[3], 255, 'mosaic preview was painted');
  await evaluate('location.hash = "#/flatten"');
  await waitFor(() => evaluate('Boolean(document.querySelector(\'canvas[aria-label="Trang đã làm phẳng"]\'))'));
  console.log('Packaged GeoApp opened the maps, 58 hospital locations, mosaic and page flattening.');
} catch (error) {
  if (diagnostics) console.error(diagnostics);
  throw error;
} finally {
  socket?.close();
  child.kill();
  await closed;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
