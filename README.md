# benq-rs232-zigbee

Zigbee ↔ RS232 bridge to control a BenQ projector from Home Assistant through Zigbee2MQTT.

Tested with a BenQ MH560C (it reports itself as `TH575i` on the serial port), Zigbee2MQTT 2.14 and Arduino-ESP32 core 4.0.0.

## How it works

The module plugs into the projector's RS232 port and joins the Zigbee network as a router. It knows nothing about BenQ commands: it passes strings in both directions.

- The firmware exposes a manufacturer-specific cluster `0xFC00` on endpoint 10:
  - attribute `0x0000` (string, write): command sent to the projector, for example `*pow=?#`;
  - attribute `0x0001` (string, read and report): last line received from the projector, for example `*POW=ON#`.
- The Zigbee2MQTT external converter maps each RS232 command from the BenQ manual to a Home Assistant entity (switch, select, number, sensor), and nothing more.
- State (power, source, mute, picture mode, blank, menu, light mode, light hours) is polled every 30 s.

## Wiring

![Wiring diagram](docs/wiring.svg)

Pin-by-pin tables and checks: [docs/wiring.md](docs/wiring.md).

## Contents

| Folder | Contents |
|---|---|
| [`firmware/benq_zigbee`](firmware/benq_zigbee) | Bridge firmware (XIAO ESP32-C6) |
| [`firmware/benq_diag`](firmware/benq_diag) | UART loopback test to check the wiring |
| [`homeassistant/zigbee2mqtt`](homeassistant/zigbee2mqtt) | Zigbee2MQTT external converter |
| [`homeassistant/lovelace`](homeassistant/lovelace) | Lovelace card laid out like the remote control |
| [`scripts`](scripts) | Build, deployment, sending commands |
| [`BOM.md`](BOM.md) | Bill of materials |
| [`docs/wiring.md`](docs/wiring.md) | Wiring |

## Setup

1. Wire the module ([docs/wiring.md](docs/wiring.md)).
2. Optional: flash `firmware/benq_diag`, bridge pins 2 and 3 of the DB9 and check for `ECHO OK` on the USB console.
3. Flash the firmware:
   ```powershell
   .\scripts\build_flash.ps1 -Port COM6
   ```
   Board options: `XIAO_ESP32C6`, `ZigbeeMode=zczr`, `PartitionScheme=zigbee_zczr`, `CDCOnBoot=cdc`.
4. Copy the converter to Home Assistant and restart Zigbee2MQTT:
   ```sh
   ./scripts/deploy_converter.sh
   ```
5. Permit joining in Zigbee2MQTT and power the module. It shows up as `DIY BenQ-RS232-Bridge`.
6. Rename the device `Projector` in Zigbee2MQTT (the Lovelace card uses this name), then paste `homeassistant/lovelace/remote_card.yaml` into a manual card.
7. Optional, icon: the deployment script saves a picture of the MH560C to `/config/zigbee2mqtt/device_icons/benq_mh560c.png`. In Zigbee2MQTT, set the device `icon` option to `device_icons/benq_mh560c.png`, or in `devices.yaml`:
   ```yaml
   '0x...':
     friendly_name: Projector
     icon: device_icons/benq_mh560c.png
   ```
   The picture belongs to BenQ and is not included in the repository.

On the projector: set the RS232 baud rate to 115200 in the menu.

## Commands

In Home Assistant, each command is an entity. Over MQTT:

```sh
./scripts/benq.sh set '{"power":"ON"}'
./scripts/benq.sh set '{"key":"menu"}'      # keys: up, down, left, right, enter, back, vol+, vol-, vkeystone+...
./scripts/benq.sh get '{"volume":""}'
./scripts/benq.sh watch                      # prints published states
```

On the module's USB console (115200 baud), each typed line is sent as-is to the projector, for example `*pow=?#`.

## Notes

- Power: if the projector's USB port is switched off in standby, the module goes down with it and cannot turn the projector back on. In that case, power it from a separate USB charger.
- `Zigbee.begin()` breaks UART reception on the ESP32-C6 (core 4.0.0). The firmware initializes the UART before starting Zigbee, then reinitializes it afterwards (`end()`, `gpio_reset_pin()`, `begin()`). Both steps are required.
- The TX/RX labels on the Joy-IT COM-TTL-RS232 do not follow the usual crossed convention. The wiring in [docs/wiring.md](docs/wiring.md) is the one that works.
- Joy-IT LEDs: red = power, green = transmit TTL → RS232, blue = receive RS232 → TTL. Useful to see which direction is failing.
- On the built-in Android source (smartsystem), `*vol=?#` shows the volume window and setting the volume has no effect. On HDMI it works without any window. For this reason the volume is not polled.
- Volume with a Google TV Streamer: HDMI-CEC does not control the projector's volume or mute, and the Streamer does not report that volume to Home Assistant. Rather than syncing anything, it is simpler to turn off CEC volume control in the Streamer's remote settings: it then controls its own output volume. The projector volume stays fixed (15/20 here).
- Zoom and SOUND MODE on the remote have no RS232 command, so they are missing.

## OTA updates

The firmware includes a Zigbee OTA client (manufacturer `0x1001`, image type `0xBE01`). Building the `.zigbee` image and the Zigbee2MQTT OTA index is not done yet: updates go through USB.

## License

MIT, see [LICENSE](LICENSE).
