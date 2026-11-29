const { contextBridge, ipcRenderer } = require('electron');

if (process.platform === 'win32') {
  contextBridge.exposeInMainWorld('geoappLocation', {
    current: () => ipcRenderer.invoke('location:current'),
  });
}
