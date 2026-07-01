"use strict";

// Harita + kullanim alani dikdortgeni.
// - OSM tile'lari (ucretsiz)
// - canli GPS konum isareti
// - ekran en-boy oranina KILITLI, surukleneilebilir alan dikdortgeni
// - dikdortgenin cografi sinirlarini main'e gonderir (cursor eslemesi icin)

(function () {
  const M_PER_DEG_LAT = 111320; // 1 derece enlem ~ metre

  const areaInfoEl = document.getElementById("areaInfo");
  const widthSlider = document.getElementById("areaWidth");
  const widthValEl = document.getElementById("areaWidthVal");
  const centerBtn = document.getElementById("centerBtn");

  let screenSize = { width: 1920, height: 1080 };
  let center = { lat: 41.0082, lng: 28.9784 }; // GPS gelene kadar varsayilan (Istanbul)
  let widthM = Number(widthSlider.value); // alan genisligi (metre)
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

  let rect = null;
  let posMarker = null;

  function heightM() {
    return widthM * (screenSize.height / screenSize.width);
  }

  // Merkez + boyuttan cografi sinirlar.
  function computeBounds() {
    const dLat = heightM() / 2 / M_PER_DEG_LAT;
    const dLng =
      widthM / 2 / (M_PER_DEG_LAT * Math.cos((center.lat * Math.PI) / 180));
    return {
      latMin: center.lat - dLat,
      latMax: center.lat + dLat,
      lngMin: center.lng - dLng,
      lngMax: center.lng + dLng,
    };
  }

  function updateAreaInfo() {
    const w = Math.round(widthM);
    const h = Math.round(heightM());
    areaInfoEl.textContent =
      "Ekran: " +
      screenSize.width +
      "×" +
      screenSize.height +
      " · Alan: " +
      w +
      "×" +
      h +
      " m";
  }

  function drawRect() {
    const b = computeBounds();
    const latlngs = [
      [b.latMin, b.lngMin],
      [b.latMax, b.lngMax],
    ];
    if (!rect) {
      rect = L.rectangle(latlngs, {
        color: "#2ecc71",
        weight: 2,
        fillColor: "#2ecc71",
        fillOpacity: 0.12,
      }).addTo(map);
      attachDrag();
    } else {
      rect.setBounds(latlngs);
    }
    // Sinirlari main'e gonder (cursor eslemesi bunu kullanacak).
    window.api.setArea(b);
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
    drawRect();
    // Flex kap icinde harita boyutu gec oturabiliyor; yeniden olcumlet.
    setTimeout(() => map.invalidateSize(), 200);
    window.addEventListener("resize", () => map.invalidateSize());
  })();
})();
