"use strict";

// Renderer'a guvenli, sinirli bir API acar (contextIsolation ile).
const { contextBridge, ipcRenderer } = require("electron");

// Basit olay abonelik yardimcisi.
function on(channel, cb) {
  const listener = (_e, data) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("api", {
  // Durum
  getState: () => ipcRenderer.invoke("app:getState"),
  setRunning: (next) => ipcRenderer.invoke("app:setRunning", next),

  // Cihaz
  scanDevices: () => ipcRenderer.invoke("devices:scan"),
  selectDevice: (path) => ipcRenderer.invoke("devices:select", path),
  deselectDevice: () => ipcRenderer.invoke("devices:deselect"),

  // Ekran & alan
  getScreen: () => ipcRenderer.invoke("app:getScreen"),
  setArea: (area) => ipcRenderer.invoke("area:set", area),

  // Main -> renderer olaylari
  onStateChanged: (cb) => on("state:changed", cb),
  onDevicesList: (cb) => on("devices:list", cb),
  onScanning: (cb) => on("devices:scanning", cb),
  onDeviceSelected: (cb) => on("device:selected", cb),
  onDeviceDisconnected: (cb) => on("device:disconnected", cb),
  onGps: (cb) => on("gps:update", cb),
  onButton: (cb) => on("button:event", cb),
  onLog: (cb) => on("log", cb),
});
