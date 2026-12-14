FROM nodered/node-red:latest
USER root
COPY node-red/settings.cjs /opt/simoa-nodered/settings.cjs
COPY node-red/flows_simoa_invernaderos.json /opt/simoa-nodered/flows_simoa_invernaderos.json
COPY docker/nodered-entrypoint.sh /usr/local/bin/nodered-entrypoint.sh
RUN chmod +x /usr/local/bin/nodered-entrypoint.sh && chown -R node-red:node-red /opt/simoa-nodered
USER node-red
ENTRYPOINT ["/usr/local/bin/nodered-entrypoint.sh"]
