#!/bin/sh
# Sends a command to the projector over MQTT, from the Home Assistant host (SSH add-on).
# MQTT credentials are read from the Zigbee2MQTT configuration and never printed.
#   ./scripts/benq.sh set '{"power":"ON"}'
#   ./scripts/benq.sh get '{"volume":""}'
#   ./scripts/benq.sh watch
HA_HOST=${HA_HOST:-homeassistant.local}
DEVICE=${DEVICE:-Projector}
MQTT_HOST=${MQTT_HOST:-core-mosquitto}
SSH_OPTS=${SSH_OPTS:--m hmac-sha2-512-etm@openssh.com}

case "$1" in
    set|get) [ -n "$2" ] || { echo "missing JSON payload" >&2; exit 1; } ;;
    watch) ;;
    *) echo "usage: $0 set|get '<json>' | watch" >&2; exit 1 ;;
esac

# ssh joins the arguments: quote the JSON payload.
PAYLOAD="'$(printf '%s' "$2" | sed "s/'/'\\\\''/g")'"
ssh $SSH_OPTS root@"$HA_HOST" sh -s -- "$1" "$DEVICE" "$MQTT_HOST" "$PAYLOAD" <<'REMOTE'
C=/config/zigbee2mqtt/configuration.yaml
U=$(awk '/^mqtt:/{f=1} f&&/user:/{print $2; exit}' $C)
P=$(awk '/^mqtt:/{f=1} f&&/password:/{print $2; exit}' $C)
T=zigbee2mqtt/$2
if [ "$1" = watch ]; then
    exec mosquitto_sub -h "$3" -u "$U" -P "$P" -t "$T"
fi
# Subscribe before sending so the response is not missed.
timeout 5 mosquitto_sub -h "$3" -u "$U" -P "$P" -t "$T" -C 1 </dev/null &
sleep 1
mosquitto_pub -h "$3" -u "$U" -P "$P" -t "$T/$1" -m "$4" </dev/null
wait
REMOTE
