FROM nodered/node-red:latest
USER root
RUN apk add --no-cache su-exec
COPY node-red/settings.cjs node-red/flows_simoa_invernaderos.json /opt/simoa-nodered/
COPY docker/nodered-entrypoint.sh /usr/local/bin/nodered-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/nodered-entrypoint.sh \
 && chmod +x /usr/local/bin/nodered-entrypoint.sh \
 && sed -i '/module.exports = {/a\  disableEditor: true,' /opt/simoa-nodered/settings.cjs
EXPOSE 1880
ENTRYPOINT ["/bin/sh", "-c", "chown node-red:node-red /data && exec su-exec node-red /usr/local/bin/nodered-entrypoint.sh"]
