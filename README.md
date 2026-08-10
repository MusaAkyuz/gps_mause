# GPS Mouse

A tray-resident Windows desktop app that moves the mouse cursor based on the
position reported by an Arduino Leonardo + GPS module.

You pick a real-world area (e.g. a park) on a map; that area is mapped to the
screen. Walking around inside the area moves the cursor on screen in the same
proportion.

## Requirements

- **Windows 10/11**
- **Node.js 18+** (for development)
- **Arduino Leonardo** (or another ATmega32u4-based board) + a GPS module
- **Arduino IDE** and the **TinyGPSPlus** library, for the firmware

## Tech stack

- **Electron** — background window + tray + global hotkey
- **serialport** — JSON communication with the Arduino over COM (`WHOAREYOU?` / `WHEREAMI`)
- **Leaflet + OpenStreetMap** — free map and area selection
- **@nut-tree-fork/nut-js** — moves the mouse cursor (native, N-API — no rebuild needed)

All native modules (serialport, nut.js) use N-API, so no extra
`electron-rebuild` step is needed under Electron.

## Setup and running

```bash
npm install     # dependencies + leaflet vendor files + tray icon (postinstall)
npm start       # launch the app
npm run dev     # launch with DevTools open
```

## Usage

1. Plug in the Arduino over USB. The app automatically scans active COM
   ports and lists any device that responds to `WHOAREYOU?` in the
   **Device** list.
2. Select the device. Its position (`WHEREAMI`) is shown live in the left
   panel and as a red dot on the map.
3. Drag the green **area rectangle** on the map onto the real-world area you
   want to use (a park, etc.). Resize it with the **width** slider — height
   is derived automatically from the screen's aspect ratio. Rotate it with
   the **angle** slider to match the real area's orientation (the park
   doesn't need to be north-south aligned). The dashed yellow line shows
   which direction the **top of the screen** faces. The `⌖` button centers
   the rectangle on the current position.
4. Press **Start** (or use the hotkey). Your physical position inside the
   area is now mapped to the cursor on screen.

Closing the window doesn't quit the app; it minimizes to the tray. Click the
tray icon to reopen the settings window, or use the right-click menu to
start/stop/quit.

## Mouse buttons (optional hardware)

Two physical buttons can be wired up for real left/right clicks.

**Wiring (no external resistor needed, `INPUT_PULLUP`):**

| Button | Pin | Other leg |
|---|---|---|
| Left click | D3 | GND |
| Right click | D2 | GND |

> The GPS module uses the Leonardo's hardware UART (`Serial1`, D0/D1), which
> is why the buttons are wired to D2/D3 instead. Change `LEFT_BTN_PIN` /
> `RIGHT_BTN_PIN` in the firmware if you need different pins.

The firmware debounces press/release and **spontaneously** emits a one-line
JSON event (it doesn't wait to be polled):

```json
{"event":"button","button":"left","state":"down"}
{"event":"button","button":"left","state":"up"}
```

The app picks these up and, **while tracking mode is active**, turns them
into real mouse clicks (down = press, up = release — so drag and
double-click work too). If tracking mode is stopped while a button is held,
it's released automatically. The `BUTTONS` command returns the current
state on demand.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Alt + S` | **Start / stop** tracking mode (global — works while the app is in the background) |

## Notes

- **GPS jitter:** standard GPS accuracy is roughly ~2-5 m. Mapping a small
  area onto a large screen amplifies that jitter into cursor jumps. The app
  smooths it with an exponential moving average (EMA) (`src/main/cursor.js`,
  `alpha`). A larger area means less visible jitter.
- **DPI scaling:** the cursor mapping uses the screen's physical pixel size
  (`size × scaleFactor`). It's exact at 100% scaling; other scale factors
  may need calibration.
- **Preconditions to start:** a device must be selected and the map area
  must be set.

## Project structure

```
src/
  main/        Electron main process
    main.js      window, tray, IPC, hotkey, GPS -> cursor mapping
    serial.js    COM port discovery, WHOAREYOU?/WHEREAMI, JSON parsing
    cursor.js    nut.js cursor control + EMA smoothing
    preload.js   secure IPC bridge
  renderer/    UI (map + settings)
scripts/       tray icon and Leaflet vendor file generators
GPS_MAUSE_ARDUINO_SRC/  Arduino firmware
```

## License

MIT — see [LICENSE](LICENSE).
