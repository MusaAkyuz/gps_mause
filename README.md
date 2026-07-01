# GPS Mouse

Arduino Leonardo + GPS donaniminizdan gelen konuma gore Windows fare imlecini
hareket ettiren, arka planda (tray) calisan masaustu uygulamasi.

Gercek dunyada bir alan (or. bir park) secersiniz; bu alan ekrana eslenir.
Alan icinde fiziksel olarak yururken imlec ekranda ayni oranda hareket eder.

## Gereksinimler

- **Windows 10/11**
- **Node.js 18+** (gelistirme icin)
- **Arduino Leonardo** (veya ATmega32u4 tabanli bir kart) + GPS modulu
- Firmware icin **Arduino IDE** ve **TinyGPSPlus** kutuphanesi

## Teknoloji

- **Electron** — arka plan penceresi + tray + global kisayol
- **serialport** — COM uzerinden Arduino ile JSON haberlesme (`WHOAREYOU?` / `WHEREAMI`)
- **Leaflet + OpenStreetMap** — ucretsiz harita ve alan seçimi
- **@nut-tree-fork/nut-js** — fare imlecini tasima (native, N-API — rebuild gerekmez)

Tum native moduller (serialport, nut.js) N-API kullandigi icin Electron'da
ekstra `electron-rebuild` gerektirmez.

## Kurulum ve calistirma

```bash
npm install     # bagimliliklar + leaflet vendor + tray ikonu (postinstall)
npm start       # uygulamayi baslat
npm run dev     # DevTools acik gelistirme modu
```

## Kullanim

1. Arduino'yu USB ile bagla. Uygulama aktif COM'lari otomatik tarar ve
   `WHOAREYOU?`'ya cevap veren cihazi **Cihaz** listesinde gosterir.
2. Cihazi sec. Konum (`WHEREAMI`) canli olarak sol panelde ve harita uzerinde
   kirmizi nokta olarak gorunur.
3. Haritada yesil **alan dikdortgenini** surukleyerek kullanmak istedigin
   gercek alanin (park vb.) uzerine konumlandir. **Alan genisligi** kaydiriciyla
   boyutlandir — yukseklik ekranin en-boy oranindan otomatik hesaplanir.
   **Aci** kaydiricisiyla alani dondurerek gercek alanin yonelimine oturt
   (park kuzey-guney hizali olmak zorunda degil). Sari kesikli cizgi
   **ekranin ustunun** hangi yone baktigini gosterir. `⌖` dugmesi dikdortgeni
   anlik konumuna ortalar.
4. **Baslat**'a bas (veya kisayol). Artik alan icindeki fiziksel konumun
   ekrandaki imlece eslenir.

Pencereyi kapatmak uygulamayi kapatmaz; tray'e iner. Tray ikonuna tiklayarak
Ayarlar penceresini acabilir, sag menuden Baslat/Durdur/Cikis yapabilirsin.

## Fare butonlari (opsiyonel donanim)

Iki fiziksel butonla gercek sol/sag tik yapilabilir.

**Baglanti (harici direnc gerekmez, `INPUT_PULLUP`):**

| Buton | Pin | Diger bacak |
|---|---|---|
| Sol tik | D3 | GND |
| Sag tik | D2 | GND |

> GPS modulu Leonardo'nun donanim UART'ini (`Serial1`, D0/D1) kullanir; bu yuzden
> butonlar D2/D3'e baglanir. Farkli pin istersen firmware'de `LEFT_BTN_PIN` /
> `RIGHT_BTN_PIN` degistir.

Firmware butona basma/birakmayi debounce'layip **kendiliginden** tek satir JSON
yayınlar (komut beklemez):

```json
{"event":"button","button":"left","state":"down"}
{"event":"button","button":"left","state":"up"}
```

Uygulama bunlari yakalar ve **spor modu aktifken** gercek fare tiklamasina cevirir
(down = bas, up = birak — boylece surukleme ve cift tik da calisir). Spor modu
durdurulunca basili kalan buton otomatik birakilir. `BUTTONS` komutu anlik durumu
dondurur.

## Kisayollar

| Kisayol | Islev |
|---|---|
| `Ctrl + Alt + S` | Spor modunu **baslat / durdur** (global — uygulama arka plandayken de calisir) |

## Onemli notlar

- **GPS titremesi:** Standart GPS dogrulugu ~2-5 m. Kucuk bir alani buyuk ekrana
  eslerken bu titreme imlecte sicramaya yol acar. Uygulama bunu ustel hareketli
  ortalama (EMA) ile yumusatir (`src/main/cursor.js`, `alpha`). Daha buyuk alan
  = daha az titreme.
- **DPI olcegi:** Imlec eslemesi ekranin fiziksel piksel boyutunu
  (`boyut × scaleFactor`) kullanir. %100 olcekte birebir; farkli olceklerde
  kalibrasyon gerekebilir.
- **Baslatma on kosullari:** cihaz secili + harita alani ayarlanmis olmali.

## Proje yapisi

```
src/
  main/        Electron ana surec
    main.js      pencere, tray, IPC, kisayol, GPS->imlec eslemesi
    serial.js    COM tarama, WHOAREYOU?/WHEREAMI, JSON okuma
    cursor.js    nut.js imlec kontrolu + EMA yumusatma
    preload.js   guvenli IPC koprusu
  renderer/    Arayuz (harita + ayarlar)
scripts/       tray ikonu ve leaflet vendor ureticileri
GPS_MAUSE_ARDUINO_SRC/  Arduino firmware
```
