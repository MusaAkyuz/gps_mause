#include <TinyGPSPlus.h>

TinyGPSPlus gps;

// Cihaz bilgileri
const char* DEVICE_ID = "MUSA-GPSMOUSE";
const char* VERSION   = "1.0.0";
const char* MODEL     = "Arduino Leonardo";
const char* SERIAL_NO = "0001";

String command = "";

void setup()
{
  Serial.begin(9600);      // PC
  Serial1.begin(9600);     // GPS
}

void loop()
{
  // GPS verisini sürekli işle
  while (Serial1.available())
  {
    gps.encode(Serial1.read());
  }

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
  else
  {
    Serial.println("{\"error\":\"UNKNOWN_COMMAND\"}");
  }
}