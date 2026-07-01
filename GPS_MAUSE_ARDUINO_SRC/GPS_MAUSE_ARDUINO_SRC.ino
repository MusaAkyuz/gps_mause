#include <TinyGPSPlus.h>

TinyGPSPlus gps;

// Cihaz bilgileri
const char* DEVICE_ID = "MUSA-GPSMOUSE";
const char* VERSION   = "1.1.0";
const char* MODEL     = "Arduino Leonardo";
const char* SERIAL_NO = "0001";

// Fare butonlari (INPUT_PULLUP: butonun bir bacagi pine, digeri GND'ye).
// Basili = pin LOW. Harici direnc gerekmez.
const uint8_t LEFT_BTN_PIN  = 3;   // sol tik butonu (D3)
const uint8_t RIGHT_BTN_PIN = 2;   // sag tik butonu (D2)
const unsigned long DEBOUNCE_MS = 25;

struct ButtonState
{
  uint8_t pin;
  const char* name;
  bool pressed;          // debounce sonrasi kararli durum
  bool lastReading;      // son ham okuma
  unsigned long lastChange;
};

ButtonState buttons[2] = {
  { LEFT_BTN_PIN,  "left",  false, false, 0 },
  { RIGHT_BTN_PIN, "right", false, false, 0 }
};

String command = "";

void setup()
{
  Serial.begin(9600);      // PC
  Serial1.begin(9600);     // GPS

  pinMode(LEFT_BTN_PIN,  INPUT_PULLUP);
  pinMode(RIGHT_BTN_PIN, INPUT_PULLUP);
}

void loop()
{
  // GPS verisini sürekli işle
  while (Serial1.available())
  {
    gps.encode(Serial1.read());
  }

  // Butonlari sürekli tara; degisince event yayınla
  pollButtons();

  // PC'den komut geldiyse oku
  while (Serial.available())
  {
    char c = Serial.read();

    if (c == '\n' || c == '\r')
    {
      if (command.length() > 0)
      {
        processCommand(command);
        command = "";
      }
    }
    else
    {
      command += c;
    }
  }
}

// Butona basma/bırakmayı debounce ile algilar, degisimde event basar.
void pollButtons()
{
  unsigned long now = millis();

  for (uint8_t i = 0; i < 2; i++)
  {
    bool reading = (digitalRead(buttons[i].pin) == LOW); // LOW = basili

    if (reading != buttons[i].lastReading)
    {
      buttons[i].lastReading = reading;
      buttons[i].lastChange = now;
    }

    if ((now - buttons[i].lastChange) >= DEBOUNCE_MS &&
        reading != buttons[i].pressed)
    {
      buttons[i].pressed = reading;
      emitButton(buttons[i].name, reading);
    }
  }
}

// Kendiliginden yayınlanan buton event'i (tek satir JSON).
void emitButton(const char* name, bool pressed)
{
  Serial.print("{\"event\":\"button\",\"button\":\"");
  Serial.print(name);
  Serial.print("\",\"state\":\"");
  Serial.print(pressed ? "down" : "up");
  Serial.println("\"}");
}

void processCommand(String cmd)
{
  cmd.trim();
  cmd.toUpperCase();

  if (cmd == "WHOAREYOU?")
  {
    Serial.println("{");
    Serial.print("\"device\":\"");
    Serial.print(DEVICE_ID);
    Serial.println("\",");

    Serial.print("\"version\":\"");
    Serial.print(VERSION);
    Serial.println("\",");

    Serial.print("\"model\":\"");
    Serial.print(MODEL);
    Serial.println("\",");

    Serial.print("\"serial\":\"");
    Serial.print(SERIAL_NO);
    Serial.println("\"");

    Serial.println("}");
  }
  else if (cmd == "WHEREAMI")
  {
    if (gps.location.isValid())
    {
      Serial.println("{");

      Serial.print("\"lat\":");
      Serial.print(gps.location.lat(), 6);
      Serial.println(",");

      Serial.print("\"lng\":");
      Serial.print(gps.location.lng(), 6);
      Serial.println(",");

      Serial.print("\"alt\":");
      Serial.print(gps.altitude.meters());
      Serial.println(",");

      Serial.print("\"speed\":");
      Serial.print(gps.speed.kmph());
      Serial.println(",");

      Serial.print("\"satellites\":");
      Serial.println(gps.satellites.value());

      Serial.println("}");
    }
    else
    {
      Serial.println("{\"error\":\"NO_GPS_FIX\"}");
    }
  }
  else if (cmd == "BUTTONS")
  {
    // Anlik buton durumunu iste (uygulama baglanınca senkron olsun diye).
    Serial.print("{\"left\":");
    Serial.print(buttons[0].pressed ? "true" : "false");
    Serial.print(",\"right\":");
    Serial.print(buttons[1].pressed ? "true" : "false");
    Serial.println("}");
  }
  else
  {
    Serial.println("{\"error\":\"UNKNOWN_COMMAND\"}");
  }
}
