#!/bin/sh
set -eu

cp /opt/simoa-nodered/settings.cjs /data/settings.cjs
cp /opt/simoa-nodered/flows_simoa_invernaderos.json /data/flows.json

node -e "
const fs = require('fs');
const flowPath = '/data/flows.json';
const credPath = '/data/flows_cred.json';
const flows = JSON.parse(fs.readFileSync(flowPath, 'utf8'));
const brokerHost = process.env.MQTT_BROKER_HOST || 'mosquitto';
const brokerPort = String(process.env.MQTT_BROKER_PORT || '1883');
for (const n of flows) {
  if (n.id === 'simoa-mqtt-broker' && n.type === 'mqtt-broker') {
    n.broker = brokerHost;
    n.port = brokerPort;
  }
}
fs.writeFileSync(flowPath, JSON.stringify(flows, null, 2));
const creds = {
  'simoa-mqtt-broker': {
    user: process.env.NODERED_MQTT_USER || '',
    password: process.env.NODERED_MQTT_PASS || ''
  }
};
fs.writeFileSync(credPath, JSON.stringify(creds, null, 2), { mode: 0o600 });
"

exec node /usr/src/node-red/node_modules/node-red/red.js --userDir /data --settings /data/settings.cjs /data/flows.json
