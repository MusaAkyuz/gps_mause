// Leaflet dist dosyalarini node_modules'tan renderer/vendor'a kopyalar.
// postinstall'da calisir; boylece vendor/ git'e girmez ama uygulama yereldençalisir.
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "node_modules", "leaflet", "dist");
const dest = path.join(__dirname, "..", "src", "renderer", "vendor", "leaflet");

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, entry.name);
    const d = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

if (!fs.existsSync(src)) {
  console.warn("leaflet dist bulunamadi, vendor atlandi.");
  process.exit(0);
}
copyDir(src, dest);
console.log("Leaflet vendor'a kopyalandi: " + dest);
