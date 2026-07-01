"use strict";

const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  nativeImage,
  screen,
  globalShortcut,
} = require("electron");
const path = require("path");
const { DeviceManager } = require("./serial");
const { CursorController } = require("./cursor");

const isDev = process.argv.includes("--dev");
const TOGGLE_HOTKEY = "Control+Alt+S";

const devices = new DeviceManager();
const cursor = new CursorController();

// Tek instance kilidi: uygulama zaten aciksa ikincisini engelle.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;
let tray = null;
let isQuiting = false;

// Uygulama durumu (ileride cursor moduluyle dolacak).
const state = {
  running: false, // spor modu aktif mi
  selectedPort: null, // secili cihazin COM portu
  device: null, // secili cihaz bilgisi (WHOAREYOU? cevabi)
  lastGps: null, // son gecerli konum
  area: null, // kullanim alani cografi sinirlari { latMin, latMax, lngMin, lngMax }
};

// Renderer'a guvenli gonderim (pencere kapali olabilir).
function send(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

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

// Spor modunu ac/kapat. Baslatma icin cihaz + alan gerekli.
function setRunning(next) {
  if (next) {
    // On kosullar
    if (!state.selectedPort) {
      send("log", "Once bir cihaz secin.");
      return state.running;
    }
    if (!state.area) {
      send("log", "Once haritada kullanim alanini ayarlayin.");
      return state.running;
    }
    if (!cursor.available) {
      send("log", "Cursor kontrolu yuklenemedi: " + (cursor.loadError || "?"));
      return state.running;
    }
    // Ekran boyutunu al, gecmis yumusatmayi sifirla.
    const d = screen.getPrimaryDisplay();
    cursor.setScreen({
      width: d.size.width,
      height: d.size.height,
      scaleFactor: d.scaleFactor,
    });
    cursor.reset();
  }

  // Durdururken basili kalmis butonlari birak (takili kalmasin).
  if (!next && state.running) {
    cursor.setButton("left", false);
    cursor.setButton("right", false);
  }

  state.running = Boolean(next);
  refreshTray();
  send("state:changed", { running: state.running });
  return state.running;
}

// GPS konumunu (dondurulmus) alan icinde 0..1 ekran kesrine cevir (clamp'li).
// Nokta, alanin kendi eksenlerine (right = ekran +X, up = ekran ustu) yansitilir.
function gpsToFraction(gps, area) {
  const K = 111320; // metre / derece enlem
  const cosLat = Math.cos((area.center.lat * Math.PI) / 180);
  // Merkeze gore dogu/kuzey metre ofseti
  const east = (gps.lng - area.center.lng) * K * cosLat;
  const north = (gps.lat - area.center.lat) * K;
  // Alan eksenleri (angleDeg saat yonu): right=(cosθ,-sinθ), up=(sinθ,cosθ)
  const th = ((area.angleDeg || 0) * Math.PI) / 180;
  const s = Math.sin(th);
  const c = Math.cos(th);
  const a = east * c + north * -s; // right ekseni boyunca (genislik)
  const b = east * s + north * c; // up ekseni boyunca (yukseklik)
  const fx = 0.5 + a / area.widthM;
  const fy = 0.5 - b / area.heightM; // up pozitif = ekran ustu
  return {
    fx: Math.max(0, Math.min(1, fx)),
    fy: Math.max(0, Math.min(1, fy)),
  };
}

// ---- DeviceManager olaylarini renderer'a bagla ----
devices.on("devices", (list) => send("devices:list", list));
devices.on("scanning", (on) => send("devices:scanning", on));
devices.on("log", (msg) => send("log", msg));
devices.on("selected", (path) => {
  const dev = devices.devices.find((d) => d.path === path);
  state.selectedPort = path;
  state.device = dev ? dev.info : state.device;
  send("device:selected", { path, info: state.device });
});
devices.on("disconnected", (path) => {
  state.selectedPort = null;
  state.device = null;
  state.lastGps = null;
  if (state.running) setRunning(false);
  send("device:disconnected", { path });
});
devices.on("gps", (gps) => {
  if (gps.valid) state.lastGps = gps;
  send("gps:update", gps);
  // Spor modu aktifse fareyi konuma tasi.
  if (gps.valid && state.running && state.area) {
    const { fx, fy } = gpsToFraction(gps, state.area);
    cursor.moveToFraction(fx, fy);
  }
});

// Fiziksel buton event'i (down/up). Spor modunda gercek tiklama yap.
devices.on("button", ({ button, down }) => {
  send("button:event", { button, down });
  if (state.running) cursor.setButton(button, down);
});

// ---- IPC: renderer <-> main ----
ipcMain.handle("app:getState", () => ({
  running: state.running,
  selectedPort: state.selectedPort,
  device: state.device,
  lastGps: state.lastGps,
}));

ipcMain.handle("app:setRunning", (_e, next) => {
  setRunning(Boolean(next));
  return state.running;
});

ipcMain.handle("devices:scan", async () => {
  return devices.scanOnce();
});

ipcMain.handle("devices:select", async (_e, path) => {
  await devices.select(path);
  return state.selectedPort;
});

ipcMain.handle("devices:deselect", async () => {
  await devices.deselect();
  state.selectedPort = null;
  state.device = null;
  devices.startAutoScan();
  return true;
});

// Birincil ekranin gercek piksel boyutu (cursor eslemesi ve en-boy orani icin).
ipcMain.handle("app:getScreen", () => {
  const d = screen.getPrimaryDisplay();
  return {
    width: d.size.width,
    height: d.size.height,
    scaleFactor: d.scaleFactor,
  };
});

// Kullanim alani cografi sinirlarini kaydet (cursor eslemesinde kullanilacak).
ipcMain.handle("area:set", (_e, area) => {
  state.area = area;
  return true;
});

// ---- Uygulama yasam dongusu ----
app.whenReady().then(() => {
  createWindow();
  createTray();
  showWindow(); // ilk aciliste ayar penceresini goster
  devices.startAutoScan(); // baglanan cihazlari otomatik ara

  // Global kisayol: Ctrl+Alt+S ile spor modunu ac/kapat.
  const ok = globalShortcut.register(TOGGLE_HOTKEY, () => {
    setRunning(!state.running);
  });
  if (!ok) send("log", "Kisayol kaydedilemedi: " + TOGGLE_HOTKEY);
});

app.on("second-instance", showWindow);

// Tum pencereler kapansa bile arka planda calismaya devam et (tray araci).
app.on("window-all-closed", () => {
  // Windows'ta tray'de kaldigi icin quit etmiyoruz.
});

app.on("before-quit", () => {
  isQuiting = true;
  globalShortcut.unregisterAll();
  devices.dispose();
});

module.exports = { setRunning };
