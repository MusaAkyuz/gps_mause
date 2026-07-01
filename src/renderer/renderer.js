"use strict";

// Renderer tarafi UI mantigi. Main ile "window.api" koprusu uzerinden konusur.

const el = {
  statusDot: document.getElementById("statusDot"),
  topStatus: document.getElementById("topStatus"),
  statusBar: document.getElementById("statusBar"),
  toggleBtn: document.getElementById("toggleBtn"),
  deviceSelect: document.getElementById("deviceSelect"),
  rescanBtn: document.getElementById("rescanBtn"),
  deviceInfo: document.getElementById("deviceInfo"),
  gpsLat: document.getElementById("gpsLat"),
  gpsLng: document.getElementById("gpsLng"),
  gpsSat: document.getElementById("gpsSat"),
  gpsSpeed: document.getElementById("gpsSpeed"),
  btnLeft: document.getElementById("btnLeft"),
  btnRight: document.getElementById("btnRight"),
};

let devices = []; // bulunan cihazlar
let selectedPath = null;

function applyState(s) {
  const running = Boolean(s.running);
  el.statusDot.classList.toggle("on", running);
  el.topStatus.textContent = running ? "Spor modu AKTIF" : "Beklemede";
  el.toggleBtn.textContent = running ? "Durdur" : "Baslat";
  el.toggleBtn.classList.toggle("active", running);
}

function setStatus(text) {
  el.statusBar.textContent = text;
}

// Cihaz listesini <select> icine yaz.
function renderDeviceList() {
  const prev = el.deviceSelect.value;
  el.deviceSelect.innerHTML = "";

  if (devices.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = selectedPath ? "" : "Cihaz araniyor...";
    el.deviceSelect.appendChild(opt);
  } else {
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = "— Cihaz sec —";
    el.deviceSelect.appendChild(ph);
    for (const d of devices) {
      const opt = document.createElement("option");
      opt.value = d.path;
      opt.textContent = d.info.device + "  (" + d.path + ")";
      el.deviceSelect.appendChild(opt);
    }
  }
  el.deviceSelect.value = selectedPath || prev || "";
}

function showDeviceInfo(info, path) {
  if (!info) {
    el.deviceInfo.textContent = "Bagli cihaz yok.";
    return;
  }
  el.deviceInfo.innerHTML =
    "<b>" + info.device + "</b> baglandi<br>" +
    "Model: " + (info.model || "—") + "<br>" +
    "Versiyon: " + (info.version || "—") + " · Seri: " + (info.serial || "—") +
    "<br>Port: " + path;
}

function showGps(gps) {
  if (!gps || !gps.valid) {
    el.gpsLat.textContent = "—";
    el.gpsLng.textContent = "—";
    el.gpsSat.textContent = gps && gps.error ? "yok" : "—";
    el.gpsSpeed.textContent = "—";
    if (gps && gps.error) setStatus("GPS: " + gps.error);
    return;
  }
  el.gpsLat.textContent = gps.lat.toFixed(6);
  el.gpsLng.textContent = gps.lng.toFixed(6);
  el.gpsSat.textContent = String(gps.satellites ?? "—");
  el.gpsSpeed.textContent = (gps.speed ?? 0).toFixed(1) + " km/s";
}

async function selectDevice(path) {
  if (!path) return;
  setStatus("Cihaza baglaniliyor: " + path + " ...");
  try {
    await window.api.selectDevice(path);
  } catch (e) {
    setStatus("Baglanti hatasi: " + (e.message || e));
  }
}

async function init() {
  const s = await window.api.getState();
  applyState(s);
  selectedPath = s.selectedPort || null;
  if (s.device) showDeviceInfo(s.device, s.selectedPort);
  if (s.lastGps) showGps(s.lastGps);

  el.toggleBtn.addEventListener("click", async () => {
    const cur = await window.api.getState();
    const next = await window.api.setRunning(!cur.running);
    applyState({ running: next });
  });

  el.rescanBtn.addEventListener("click", async () => {
    setStatus("Cihazlar taraniyor...");
    await window.api.scanDevices();
  });

  el.deviceSelect.addEventListener("change", (e) => {
    selectDevice(e.target.value);
  });

  // ---- Main olaylari ----
  window.api.onStateChanged((data) => applyState(data));

  window.api.onScanning((on) => {
    if (on) setStatus("Cihazlar taraniyor...");
    else setStatus(devices.length ? "Tarama bitti." : "Cihaz bulunamadi.");
  });

  window.api.onDevicesList((list) => {
    devices = list;
    renderDeviceList();
  });

  window.api.onDeviceSelected(({ path, info }) => {
    selectedPath = path;
    showDeviceInfo(info, path);
    renderDeviceList();
    setStatus("Cihaz baglandi: " + (info ? info.device : path));
  });

  window.api.onDeviceDisconnected(() => {
    selectedPath = null;
    showDeviceInfo(null);
    showGps(null);
    setStatus("Cihaz baglantisi kesildi.");
  });

  window.api.onGps((gps) => showGps(gps));

  window.api.onButton(({ button, down }) => {
    const node = button === "right" ? el.btnRight : el.btnLeft;
    if (node) node.classList.toggle("down", down);
  });

  window.api.onLog((msg) => setStatus(msg));

  setStatus("Hazir. Cihaz araniyor...");
}

init();
