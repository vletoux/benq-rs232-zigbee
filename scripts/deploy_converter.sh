#!/bin/sh
# Copies the external converter to Home Assistant and restarts Zigbee2MQTT.
# Requires the SSH add-on with root access.
#   HA_HOST=homeassistant.local Z2M_SLUG=45df7312_zigbee2mqtt ./scripts/deploy_converter.sh
set -e
HA_HOST=${HA_HOST:-homeassistant.local}
Z2M_SLUG=${Z2M_SLUG:-45df7312_zigbee2mqtt}
SSH_OPTS=${SSH_OPTS:--m hmac-sha2-512-etm@openssh.com}
DIR=$(dirname "$0")/../homeassistant/zigbee2mqtt

ssh $SSH_OPTS root@"$HA_HOST" 'mkdir -p /config/zigbee2mqtt/external_converters && cat > /config/zigbee2mqtt/external_converters/benq_rs232_bridge.mjs' \
    < "$DIR/benq_rs232_bridge.mjs"
# Device icon: official BenQ picture, fetched on the host (not included in the repository).
ssh $SSH_OPTS root@"$HA_HOST" 'mkdir -p /config/zigbee2mqtt/device_icons && curl -fsS -o /config/zigbee2mqtt/device_icons/benq_mh560c.png "https://image.benq.com/is/image/benqco/MH560C-product%20photo-front?wid=300&fmt=png-alpha"'
# A full restart keeps old converter instances from polling.
ssh $SSH_OPTS root@"$HA_HOST" "ha apps restart $Z2M_SLUG 2>/dev/null || ha addons restart $Z2M_SLUG"
