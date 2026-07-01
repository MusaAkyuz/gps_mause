// Basit tray ikonu ureticisi (bagimliliksiz PNG encoder).
// Yesil daire + beyaz arti (GPS + cursor temsili). 32x32 RGBA.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const SIZE = 32;

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// RGBA piksel tamponu
const px = Buffer.alloc(SIZE * SIZE * 4, 0);
const cx = (SIZE - 1) / 2;
const cy = (SIZE - 1) / 2;
const r = 14;
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    const d = Math.hypot(x - cx, y - cy);
    if (d <= r) {
      // daire: yesil
      px[i] = 0x2e;
      px[i + 1] = 0xcc;
      px[i + 2] = 0x71;
      px[i + 3] = 0xff;
    }
    // beyaz arti (crosshair)
    const onCross =
      (Math.abs(x - cx) <= 0.6 && d <= r - 3) ||
      (Math.abs(y - cy) <= 0.6 && d <= r - 3);
    if (onCross) {
      px[i] = 0xff;
      px[i + 1] = 0xff;
      px[i + 2] = 0xff;
      px[i + 3] = 0xff;
    }
  }
}

// Filtre baytlari (her satir basi 0 = None)
const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0;
  px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // color type RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw)),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = path.join(__dirname, "..", "assets");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "tray.png"), png);
console.log("assets/tray.png yazildi (" + png.length + " bytes)");
