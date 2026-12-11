# Wiring

![Wiring](wiring.svg)

## XIAO ESP32-C6 → Joy-IT (TTL side)

| XIAO | GPIO | Joy-IT | Direction |
|---|---|---|---|
| 3V3 | – | VCC | power |
| GND | – | GND | ground |
| D7 | GPIO17 (TX) | TXD | ESP → projector |
| D6 | GPIO16 (RX) | RXD | projector → ESP |

Power the Joy-IT with 3.3 V, not 5 V: its RXD output drives a 3.3 V GPIO directly.

## Joy-IT (RS232 side) → female DB9

| Joy-IT | DB9 | Wire (my build) | Direction |
|---|---|---|---|
| RX | 2 | green | ESP → projector |
| TX | 3 | orange | projector → ESP |
| GND | 5 | – | ground |

The other DB9 pins are unused. The female DB9 plugs directly into the projector's male RS232 port, no null-modem cable.

## Power

USB-C cable to the XIAO, about 100 mA. The projector's USB port only provides power. If it is switched off in standby, the module cannot turn the projector back on: use a separate USB charger instead.

## Checking

1. Flash `firmware/benq_diag`, bridge DB9 pins 2 and 3 with a piece of wire, open the USB console at 115200 baud: each speed should print `ECHO OK`.
2. If nothing comes back, watch the Joy-IT LEDs: green blinks when the ESP transmits, blue when a signal comes back on the RS232 side.
3. Connected to the projector, if the green LED blinks but never the blue one, swap the wires on pins 2 and 3.
