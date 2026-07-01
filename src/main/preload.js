"use strict";

// Renderer'a guvenli, sinirli bir API acar (contextIsolation ile).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // Durum
  getState: () => ipcRenderer.invoke("app:getState"),
  setRunning: (next) => ipcRenderer.invoke("app:setRunning", next),

  // Main -> renderer olaylari
  onStateChanged: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on("state:changed", listener);
    return () => ipcRenderer.removeListener("state:changed", listener);
  },
});
