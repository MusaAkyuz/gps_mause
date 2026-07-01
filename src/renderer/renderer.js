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
};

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

async function init() {
  const s = await window.api.getState();
  applyState(s);

  el.toggleBtn.addEventListener("click", async () => {
    const s = await window.api.getState();
    const next = await window.api.setRunning(!s.running);
    applyState({ running: next });
  });

  el.rescanBtn.addEventListener("click", () => {
    setStatus("Cihaz taramasi bir sonraki adimda baglanacak.");
  });

  // Main'den gelen durum degisikliklerini dinle (tray'den ac/kapat vs.)
  window.api.onStateChanged((data) => applyState(data));

  setStatus("Hazir.");
}

init();
