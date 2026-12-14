#!/bin/sh
set -eu

PASSWD_FILE="/tmp/mosquitto.passwd"
rm -f "$PASSWD_FILE"

if [ -z "${MQTT_USERNAME:-}" ] || [ -z "${MQTT_PASSWORD:-}" ]; then
  echo "ERROR: MQTT_USERNAME y MQTT_PASSWORD son obligatorios." >&2
  exit 1
fi

mosquitto_passwd -b -c "$PASSWD_FILE" "$MQTT_USERNAME" "$MQTT_PASSWORD"

if [ -n "${NODERED_MQTT_USER:-}" ] && [ -n "${NODERED_MQTT_PASS:-}" ]; then
  mosquitto_passwd -b "$PASSWD_FILE" "$NODERED_MQTT_USER" "$NODERED_MQTT_PASS"
fi

chown mosquitto:mosquitto "$PASSWD_FILE"
chmod 600 "$PASSWD_FILE"
# Los montajes privados pueden impedir que el usuario mosquitto lea la ACL.
cp /mosquitto/config/acl /tmp/simoa.acl
chown mosquitto:mosquitto /tmp/simoa.acl
chmod 600 /tmp/simoa.acl
exec /usr/sbin/mosquitto -c /mosquitto/config/mosquitto.docker.conf
