const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('geoappPlatform', process.platform);
contextBridge.exposeInMainWorld('geoappBrowserLocationEnabled', process.argv.includes('--geoapp-browser-location-enabled'));

if (process.platform === 'win32') {
  contextBridge.exposeInMainWorld('geoappLocation', {
    current: () => ipcRenderer.invoke('location:current'),
  });
}
