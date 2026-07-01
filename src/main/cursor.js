"use strict";

// Cursor kontrolu + GPS yumusatma.
// GPS titremesi (2-5 m) ekranda buyuk sicramaya donusur; bu yuzden hedef
// piksele ustel hareketli ortalama (EMA) uyguluyoruz.

let mouse = null;
let Point = null;
let Button = null;
let available = false;
let loadError = null;

try {
  const nut = require("@nut-tree-fork/nut-js");
  mouse = nut.mouse;
  Point = nut.Point;
  Button = nut.Button;
  // Aninda konumlan (animasyon yok).
  if (mouse.config) mouse.config.mouseSpeed = 999999;
  available = true;
} catch (e) {
  loadError = e.message;
}

function nutButton(name) {
  return name === "right" ? Button.RIGHT : Button.LEFT;
}

class CursorController {
  constructor() {
    this.screen = null; // { width, height, scaleFactor } (DIP + olcek)
    this.ema = null; // { x, y } yumusatilmis piksel
    this.alpha = 0.3; // yumusatma: 0=cok yumusak/yavas, 1=ham/titrek
    this._busy = false;
  }

  get available() {
    return available;
  }
  get loadError() {
    return loadError;
  }

  setScreen(screen) {
    this.screen = screen;
  }

  setSmoothing(alpha) {
    this.alpha = Math.max(0.05, Math.min(1, alpha));
  }

  // Yeni oturumda gecmis yumusatmayi sifirla (sicrama olmasin).
  reset() {
    this.ema = null;
  }

  // fx,fy: 0..1 (sol-ust = 0,0). Ekran pikseline cevirip yumusatarak tasir.
  async moveToFraction(fx, fy) {
    if (!available || !this.screen || this._busy) return;
    const phW = this.screen.width * (this.screen.scaleFactor || 1);
    const phH = this.screen.height * (this.screen.scaleFactor || 1);

    let x = fx * phW;
    let y = fy * phH;

    // EMA yumusatma
    if (!this.ema) {
      this.ema = { x, y };
    } else {
      this.ema.x += this.alpha * (x - this.ema.x);
      this.ema.y += this.alpha * (y - this.ema.y);
    }
    x = Math.round(Math.max(0, Math.min(phW - 1, this.ema.x)));
    y = Math.round(Math.max(0, Math.min(phH - 1, this.ema.y)));

    this._busy = true;
    try {
      await mouse.setPosition(new Point(x, y));
    } catch (_e) {
      /* yoksay */
    } finally {
      this._busy = false;
    }
  }

  // Fiziksel butonu fare butonuna cevir (down = bas, up = birak).
  async setButton(name, down) {
    if (!available) return;
    try {
      if (down) await mouse.pressButton(nutButton(name));
      else await mouse.releaseButton(nutButton(name));
    } catch (_e) {
      /* yoksay */
    }
  }
}

module.exports = { CursorController };
