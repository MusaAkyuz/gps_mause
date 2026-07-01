"use strict";

const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage } = require("electron");
const path = require("path");

const isDev = process.argv.includes("--dev");

// Tek instance kilidi: uygulama zaten aciksa ikincisini engelle.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;
let tray = null;
let isQuiting = false;

// Uygulama durumu (ileride serial/cursor modulleriyle dolacak).
const state = {
  running: false, // spor modu aktif mi
  selectedPort: null, // secili cihazin COM portu
};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    minWidth: 800,
    minHeight: 560,
    show: false,
    title: "GPS Mouse",
    icon: path.join(__dirname, "..", "..", "assets", "tray.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "..", "renderer", "index.html"));

  // Menu cubugunu gizle (arka plan araci gibi dursun).
  mainWindow.setMenuBarVisibility(false);

  if (isDev) {
    mainWindow.webContents.openDevTools({ mode: "detach" });
  }

  // Pencereyi kapatinca gercekten kapatma; tray'e indir.
  mainWindow.on("close", (e) => {
    if (!isQuiting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function showWindow() {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: "Ayarlar", click: showWindow },
    { type: "separator" },
    {
      label: state.running ? "Durdur" : "Baslat",
      click: () => setRunning(!state.running),
    },
    { type: "separator" },
    {
      label: "Cikis",
      click: () => {
        isQuiting = true;
        app.quit();
      },
    },
  ]);
}

function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(buildTrayMenu());
  tray.setToolTip(
    "GPS Mouse — " + (state.running ? "Spor modu AKTIF" : "Beklemede")
  );
}

function createTray() {
  const icon = nativeImage.createFromPath(
    path.join(__dirname, "..", "..", "assets", "tray.png")
  );
  tray = new Tray(icon);
  tray.setToolTip("GPS Mouse");
  refreshTray();
  // Tek tik / cift tik ile pencereyi ac.
  tray.on("click", showWindow);
  tray.on("double-click", showWindow);
}

// Spor modunu ac/kapat (ileride cursor kontrolu buraya baglanacak).
function setRunning(next) {
  state.running = next;
  refreshTray();
  if (mainWindow) {
    mainWindow.webContents.send("state:changed", { running: state.running });
  }
}

// ---- IPC: renderer <-> main ----
ipcMain.handle("app:getState", () => ({
  running: state.running,
  selectedPort: state.selectedPort,
}));

ipcMain.handle("app:setRunning", (_e, next) => {
  setRunning(Boolean(next));
  return state.running;
});

// ---- Uygulama yasam dongusu ----
app.whenReady().then(() => {
  createWindow();
  createTray();
  showWindow(); // ilk aciliste ayar penceresini goster
});

app.on("second-instance", showWindow);

// Tum pencereler kapansa bile arka planda calismaya devam et (tray araci).
app.on("window-all-closed", () => {
  // Windows'ta tray'de kaldigi icin quit etmiyoruz.
});

app.on("before-quit", () => {
  isQuiting = true;
});

module.exports = { setRunning };
