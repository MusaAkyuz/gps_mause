"use strict";

// Harita + kullanim alani dikdortgeni (dondurulebilir).
// - OSM tile'lari (ucretsiz)
// - canli GPS konum isareti
// - ekran en-boy oranina KILITLI, surukleneilebilir + DONDURULEBILIR alan
// - alanin merkez/boyut/aci bilgisini main'e gonderir (cursor eslemesi icin)

(function () {
  const M_PER_DEG_LAT = 111320; // 1 derece enlem ~ metre

  const areaInfoEl = document.getElementById("areaInfo");
  const widthSlider = document.getElementById("areaWidth");
  const widthValEl = document.getElementById("areaWidthVal");
  const angleSlider = document.getElementById("areaAngle");
  const angleValEl = document.getElementById("areaAngleVal");
  const centerBtn = document.getElementById("centerBtn");

  let screenSize = { width: 1920, height: 1080 };
  let center = { lat: 41.0082, lng: 28.9784 }; // GPS gelene kadar varsayilan (Istanbul)
  let widthM = Number(widthSlider.value); // alan genisligi (metre)
  let angleDeg = Number(angleSlider.value); // saat yonunde donme (0 = ekran ustu kuzeye bakar)
  let lastGps = null;
  let centeredOnce = false;

  // Surukleme durumu
  let dragging = false;
  let dragStart = null;
  let centerStart = null;

  // Harita
  const map = L.map("map", { zoomControl: true, attributionControl: true }).setView(
    [center.lat, center.lng],
    18
  );
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "© OpenStreetMap",
  }).addTo(map);

  let rect = null; // L.polygon (dondurulmus dikdortgen)
  let orientLine = null; // ekran-ustu yonunu gosteren cizgi
  let posMarker = null;

  function heightM() {
    return widthM * (screenSize.height / screenSize.width);
  }

  // Dikdortgen eksenleri (east/north duzleminde birim vektorler).
  // right = ekran +X (sag), up = ekran ustu (-Y). angleDeg saat yonu.
  function axes() {
    const th = (angleDeg * Math.PI) / 180;
    const s = Math.sin(th);
    const c = Math.cos(th);
    return { right: { e: c, n: -s }, up: { e: s, n: c } };
  }

  // Merkeze gore (a: right ekseni, b: up ekseni) metre ofsetini lat/lng'ye cevir.
  function offsetToLatLng(a, b) {
    const { right, up } = axes();
    const east = a * right.e + b * up.e;
    const north = a * right.n + b * up.n;
    const dLat = north / M_PER_DEG_LAT;
    const dLng = east / (M_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180));
    return [center.lat + dLat, center.lng + dLng];
  }

  function updateAreaInfo() {
    areaInfoEl.textContent =
      "Ekran: " +
      screenSize.width +
      "×" +
      screenSize.height +
      " · Alan: " +
      Math.round(widthM) +
      "×" +
      Math.round(heightM()) +
      " m · Aci: " +
      angleDeg +
      "°";
  }

  function drawRect() {
    const w = widthM / 2;
    const h = heightM() / 2;
    const corners = [
      offsetToLatLng(-w, +h), // sol-ust
      offsetToLatLng(+w, +h), // sag-ust
      offsetToLatLng(+w, -h), // sag-alt
      offsetToLatLng(-w, -h), // sol-alt
    ];

    if (!rect) {
      rect = L.polygon(corners, {
        color: "#2ecc71",
        weight: 2,
        fillColor: "#2ecc71",
        fillOpacity: 0.12,
      }).addTo(map);
      attachDrag();
    } else {
      rect.setLatLngs(corners);
    }

    // Ekran-ustu yonunu gosteren sari cizgi (merkez -> ust kenar ortasi).
    const cen = [center.lat, center.lng];
    const topMid = offsetToLatLng(0, h);
    if (!orientLine) {
      orientLine = L.polyline([cen, topMid], {
        color: "#f1c40f",
        weight: 2,
        dashArray: "4,4",
      }).addTo(map);
    } else {
      orientLine.setLatLngs([cen, topMid]);
    }

    // Merkez/boyut/aci'yi main'e gonder (cursor eslemesi bunu kullanir).
    window.api.setArea({
      center: { lat: center.lat, lng: center.lng },
      widthM: widthM,
      heightM: heightM(),
      angleDeg: angleDeg,
    });
    updateAreaInfo();
  }

  // Dikdortgeni surukleyerek tasima (Leaflet path'in yerlesik drag'i yok).
  function attachDrag() {
    rect.on("mousedown", (e) => {
      dragging = true;
      dragStart = e.latlng;
      centerStart = { lat: center.lat, lng: center.lng };
      map.dragging.disable();
      L.DomEvent.stop(e);
    });
  }

  map.on("mousemove", (e) => {
    if (!dragging) return;
    const dLat = e.latlng.lat - dragStart.lat;
    const dLng = e.latlng.lng - dragStart.lng;
    center = { lat: centerStart.lat + dLat, lng: centerStart.lng + dLng };
    drawRect();
  });

  map.on("mouseup", () => {
    if (dragging) {
      dragging = false;
      map.dragging.enable();
    }
  });

  // Canli GPS konum isareti.
  function setPosMarker(lat, lng) {
    if (!posMarker) {
      posMarker = L.circleMarker([lat, lng], {
        radius: 6,
        color: "#fff",
        weight: 2,
        fillColor: "#e74c3c",
        fillOpacity: 1,
      }).addTo(map);
    } else {
      posMarker.setLatLng([lat, lng]);
    }
  }

  // ---- Kontroller ----
  widthSlider.addEventListener("input", () => {
    widthM = Number(widthSlider.value);
    widthValEl.textContent = widthM + " m";
    drawRect();
  });

  angleSlider.addEventListener("input", () => {
    angleDeg = Number(angleSlider.value);
    angleValEl.textContent = angleDeg + "°";
    drawRect();
  });

  centerBtn.addEventListener("click", () => {
    if (lastGps) {
      center = { lat: lastGps.lat, lng: lastGps.lng };
      map.panTo([center.lat, center.lng]);
      drawRect();
    }
  });

  // ---- Main olaylari ----
  window.api.onGps((gps) => {
    if (!gps || !gps.valid) return;
    lastGps = gps;
    setPosMarker(gps.lat, gps.lng);
    // Ilk gecerli konumda haritayi ve alani konuma tasi.
    if (!centeredOnce) {
      centeredOnce = true;
      center = { lat: gps.lat, lng: gps.lng };
      map.setView([gps.lat, gps.lng], 18);
      drawRect();
    }
  });

  // ---- Baslat ----
  (async function boot() {
    try {
      const scr = await window.api.getScreen();
      if (scr && scr.width && scr.height) screenSize = scr;
    } catch (_e) {}
    widthValEl.textContent = widthM + " m";
    angleValEl.textContent = angleDeg + "°";
    drawRect();
    // Flex kap icinde harita boyutu gec oturabiliyor; yeniden olcumlet.
    setTimeout(() => map.invalidateSize(), 200);
    window.addEventListener("resize", () => map.invalidateSize());
  })();
})();
