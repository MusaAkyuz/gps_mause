"use strict";

// Cihaz yonetimi: COM portlarini tarar, WHOAREYOU? ile cihazimizi bulur,
// secilen cihaza WHEREAMI gonderip konum akisi uretir.
//
// Firmware JSON'u satir satir bastigi icin ({ ... } arasi), gelen satirlari
// biriktirip tam bir JSON nesnesi olusunca parse ediyoruz.

const { EventEmitter } = require("events");
const { SerialPort, ReadlineParser } = require("serialport");

const BAUD = 9600;
const PROBE_OPEN_DELAY = 1200; // Leonardo USB CDC hazir olsun diye bekleme (ms)
const PROBE_TIMEOUT = 1800; // WHOAREYOU? cevabi icin bekleme (ms)
const POLL_INTERVAL = 250; // WHEREAMI sorgu araligi (ms)
const AUTOSCAN_INTERVAL = 5000; // cihaz secili degilken otomatik tarama (ms)

// Gelen satirlardan tam JSON nesneleri ayiklayan yardimci.
function attachJsonReader(port, onObject) {
  const parser = port.pipe(new ReadlineParser({ delimiter: "\n" }));
  let buf = [];
  let collecting = false;
  parser.on("data", (line) => {
    const t = String(line).trim();
    if (t === "") return;
    if (t.startsWith("{")) {
      collecting = true;
      buf = [];
    }
    if (collecting) buf.push(t);
    if (t.endsWith("}") && collecting) {
      collecting = false;
      const text = buf.join("");
      buf = [];
      try {
        onObject(JSON.parse(text));
      } catch (_e) {
        /* eksik/bozuk cerceve, yoksay */
      }
    }
  });
  return parser;
}

// Bir portu acip WHOAREYOU? sorup cihaz bilgisini dondurur (yoksa null).
function probe(path) {
  return new Promise((resolve) => {
    let done = false;
    let port;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        if (port && port.isOpen) port.close(() => {});
      } catch (_e) {}
      resolve(result);
    };

    try {
      port = new SerialPort({ path, baudRate: BAUD, autoOpen: false });
    } catch (_e) {
      return resolve(null);
    }

    const timer = setTimeout(() => finish(null), PROBE_OPEN_DELAY + PROBE_TIMEOUT);

    port.on("error", () => finish(null));

    attachJsonReader(port, (obj) => {
      // Bizim cihaz WHOAREYOU?'ya device+serial iceren JSON ile cevap verir.
      if (obj && obj.device && obj.serial) {
        finish({ path, info: obj });
      }
    });

    port.open((err) => {
      if (err) return finish(null);
      // Leonardo'nun USB serisi hazir olsun diye bekle, sonra sor.
      setTimeout(() => {
        try {
          port.write("WHOAREYOU?\n");
        } catch (_e) {
          finish(null);
        }
      }, PROBE_OPEN_DELAY);
    });
  });
}

class DeviceManager extends EventEmitter {
  constructor() {
    super();
    this.devices = []; // [{ path, info }]
    this.selectedPort = null;
    this.port = null; // acik SerialPort (secili cihaz)
    this.pollTimer = null;
    this.autoScanTimer = null;
    this.scanning = false;
  }

  log(msg) {
    this.emit("log", msg);
  }

  // Tum portlari sirayla tara. Secili cihaz varken tarama yapma.
  async scanOnce() {
    if (this.scanning || this.selectedPort) return this.devices;
    this.scanning = true;
    this.emit("scanning", true);
    try {
      let ports = [];
      try {
        ports = await SerialPort.list();
      } catch (e) {
        this.log("Port listesi alinamadi: " + e.message);
      }

      const found = [];
      for (const p of ports) {
        // Zaten secili portu tekrar yoklama.
        if (this.selectedPort === p.path) continue;
        const res = await probe(p.path);
        if (res) {
          found.push(res);
          this.log("Cihaz bulundu: " + res.info.device + " @ " + p.path);
        }
      }

      this.devices = found;
      this.emit("devices", this.devices);
      return this.devices;
    } finally {
      this.scanning = false;
      this.emit("scanning", false);
    }
  }

  startAutoScan() {
    if (this.autoScanTimer) return;
    this.scanOnce();
    this.autoScanTimer = setInterval(() => {
      if (!this.selectedPort) this.scanOnce();
    }, AUTOSCAN_INTERVAL);
  }

  stopAutoScan() {
    if (this.autoScanTimer) {
      clearInterval(this.autoScanTimer);
      this.autoScanTimer = null;
    }
  }

  // Bir cihaz sec: portu acik tut, WHEREAMI ile konum sorgulamaya basla.
  async select(path) {
    await this.deselect();
    return new Promise((resolve, reject) => {
      const port = new SerialPort({ path, baudRate: BAUD, autoOpen: false });
      port.on("error", (e) => {
        this.log("Port hatasi: " + e.message);
        this.emit("disconnected", path);
      });
      port.on("close", () => {
        if (this.selectedPort === path) {
          this.selectedPort = null;
          this.port = null;
          this._stopPolling();
          this.emit("disconnected", path);
        }
      });

      attachJsonReader(port, (obj) => {
        // Kendiliginden gelen buton event'i (down/up).
        if (obj.event === "button" && obj.button) {
          this.emit("button", {
            button: obj.button,
            down: obj.state === "down",
          });
          return;
        }
        if (obj.error) {
          this.emit("gps", { valid: false, error: obj.error });
        } else if (typeof obj.lat === "number" && typeof obj.lng === "number") {
          this.emit("gps", { valid: true, ...obj });
        }
      });

      port.open((err) => {
        if (err) {
          this.log("Cihaz acilamadi (" + path + "): " + err.message);
          return reject(err);
        }
        this.port = port;
        this.selectedPort = path;
        this.stopAutoScan();
        this.emit("selected", path);
        // Konum sorgu dongusunu baslat (kisa bekleme sonrasi).
        setTimeout(() => this._startPolling(), PROBE_OPEN_DELAY);
        resolve(path);
      });
    });
  }

  async deselect() {
    this._stopPolling();
    const p = this.port;
    this.port = null;
    this.selectedPort = null;
    if (p && p.isOpen) {
      await new Promise((res) => p.close(() => res()));
    }
  }

  _startPolling() {
    this._stopPolling();
    const ask = () => {
      if (this.port && this.port.isOpen) {
        try {
          this.port.write("WHEREAMI\n");
        } catch (_e) {}
      }
    };
    ask();
    this.pollTimer = setInterval(ask, POLL_INTERVAL);
  }

  _stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async dispose() {
    this.stopAutoScan();
    await this.deselect();
  }
}

module.exports = { DeviceManager };
