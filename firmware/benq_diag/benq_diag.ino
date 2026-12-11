// UART diagnostic: sends "*pow=?#\r" on UART1 (TX=GPIO17/D7, RX=GPIO16/D6) at several speeds
// and prints the received bytes. With DB9 pins 2 and 3 bridged, the pattern must come back.
// "reset" variant: gpio_reset_pin + release UART0 before configuring UART1.

#include "driver/gpio.h"

static const int PIN_RX = 16;
static const int PIN_TX = 17;
static const uint32_t BAUDS[] = {9600, 115200};

HardwareSerial U(1);

void testOnce(uint32_t baud, bool reset) {
  if (reset) {
    Serial0.end();
    gpio_reset_pin((gpio_num_t)PIN_RX);
    gpio_reset_pin((gpio_num_t)PIN_TX);
  }
  U.begin(baud, SERIAL_8N1, PIN_RX, PIN_TX);
  delay(20);
  while (U.available()) U.read();
  const char *msg = "*pow=?#\r";
  U.print(msg);
  U.flush();
  delay(60);
  char buf[64];
  int n = 0;
  while (U.available() && n < 63) buf[n++] = U.read();
  buf[n] = 0;
  Serial.printf("%-6s %6lu baud: %2d bytes  ", reset ? "reset" : "simple", (unsigned long)baud, n);
  for (int i = 0; i < n && i < 10; i++) Serial.printf("%02X ", (uint8_t)buf[i]);
  Serial.println(strcmp(buf, msg) == 0 ? " ECHO OK" : "");
  U.end();
}

void setup() {
  Serial.begin(115200);
  delay(1500);
}

void loop() {
  for (uint32_t b : BAUDS) testOnce(b, false);
  for (uint32_t b : BAUDS) testOnce(b, true);
  pinMode(PIN_RX, INPUT);
  pinMode(PIN_TX, OUTPUT);
  digitalWrite(PIN_TX, LOW);
  delay(5);
  int a = digitalRead(PIN_RX);
  digitalWrite(PIN_TX, HIGH);
  delay(5);
  int b = digitalRead(PIN_RX);
  Serial.printf("gpio: D7=0->D6=%d D7=1->D6=%d %s\n---\n", a, b, (a == 0 && b == 1) ? "LOOP" : "open");
  delay(800);
}
