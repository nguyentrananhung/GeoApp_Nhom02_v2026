const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { getWindowsLocation } = require('./location.cjs');

const origin = 'geoapp://local';
const browserLocationEnabled = process.platform !== 'linux' || Boolean(process.env.GOOGLE_API_KEY?.trim());
const rendererRoot = path.resolve(__dirname, '..', 'dist');
const contentPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "connect-src 'self' https://overpass-api.de",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "object-src 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([
  { scheme: 'geoapp', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function isLocal(value) {
  const url = new URL(value);
  return url.protocol === 'geoapp:' && url.host === 'local';
}

async function serveRenderer(request) {
  const url = new URL(request.url);
  if (!isLocal(url) || request.method !== 'GET') return new Response(null, { status: 403 });
  try {
    const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const filename = path.resolve(rendererRoot, '.' + pathname);
    const relative = path.relative(rendererRoot, filename);
    if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
      return new Response(null, { status: 403 });
    }
    const asset = await net.fetch(pathToFileURL(filename).href);
    const headers = new Headers(asset.headers);
    headers.set('Content-Security-Policy', contentPolicy);
    return new Response(asset.body, { status: asset.status, headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function createWindow() {
  const window = new BrowserWindow({
    title: 'GeoApp',
    width: 1440,
    height: 960,
    minWidth: 760,
    minHeight: 600,
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#181825',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: browserLocationEnabled ? ['--geoapp-browser-location-enabled'] : [],
    },
  });
  const agent = window.webContents.getUserAgent();
  if (!agent.includes('GeoApp/')) window.webContents.setUserAgent(`${agent} GeoApp/${app.getVersion()}`);
  window.webContents.on('will-navigate', (event, url) => {
    const target = event.url ?? url;
    if (!isLocal(target)) {
      event.preventDefault();
      if (target === 'https://www.openstreetmap.org/copyright') void shell.openExternal(target).catch(console.error);
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  void window.loadURL(origin + '/').catch(console.error);
}

app.whenReady().then(() => {
  protocol.handle('geoapp', serveRenderer);
  let pendingLocation;
  ipcMain.handle('location:current', event => {
    const frame = event.senderFrame;
    if (!frame || frame.parent || !isLocal(frame.url)) return { ok: false, reason: 'permission' };
    pendingLocation ??= getWindowsLocation().finally(() => { pendingLocation = undefined; });
    return pendingLocation;
  });
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
    callback(browserLocationEnabled && permission === 'geolocation' && Boolean(contents?.getURL()) && isLocal(contents.getURL()));
  });
  session.defaultSession.on('will-download', (_event, item) => {
    if (item.getFilename().endsWith('.geojson')) {
      item.setSaveDialogOptions({ title: 'Xuất dữ liệu GeoApp', filters: [{ name: 'GeoJSON', extensions: ['geojson'] }] });
    }
  });
  createWindow();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
}).catch(error => {
  console.error(error);
  app.exit(1);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
