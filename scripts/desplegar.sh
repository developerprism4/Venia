#!/usr/bin/env bash
# Publica la versión actual de Venia en el VPS (https://venia.erp.prism4.io).
# Uso (desde la carpeta del proyecto, en Git Bash): bash scripts/desplegar.sh
#
# En el servidor Venia es el servicio «venia» del proyecto «prism4-venia» de Easypanel.
# El script construye la imagen, la guarda en el almacén privado del VPS (127.0.0.1:5000)
# y reinicia el servicio de Easypanel con ella.
# Necesita la clave SSH ~/.ssh/venia_vps autorizada en root@VPS. No toca /opt/venia/.env.
set -euo pipefail

VPS="root@72.62.178.147"
CLAVE="$HOME/.ssh/venia_vps"
SSH=(ssh -i "$CLAVE" -o BatchMode=yes "$VPS")

cd "$(dirname "$0")/.."
echo "Empaquetando…"
tar czf /tmp/venia.tgz --exclude='plantillas/*.doc' --exclude='plantillas/*.pdf' Dockerfile .dockerignore package.json package-lock.json server public plantillas

echo "Subiendo…"
scp -i "$CLAVE" -o BatchMode=yes /tmp/venia.tgz "$VPS:/tmp/venia.tgz"

echo "Construyendo y desplegando en Easypanel…"
"${SSH[@]}" bash -s <<'EOF'
set -euo pipefail
mkdir -p /opt/venia/app
cd /opt/venia/app
find . -mindepth 1 -delete
tar xzf /tmp/venia.tgz
rm /tmp/venia.tgz
docker build -q -t 127.0.0.1:5000/venia:latest . >/dev/null
docker push -q 127.0.0.1:5000/venia:latest >/dev/null
# Easypanel ya tiene el servicio apuntando a 127.0.0.1:5000/venia:latest: se reinicia con la imagen nueva.
# «stop-first»: primero se para la versión vieja (unos segundos de corte), porque las dos no pueden
# usar a la vez el puerto 3001 y, si no, la nueva se quedaría esperando para siempre.
timeout 180 docker service update --quiet --update-order stop-first --force --image 127.0.0.1:5000/venia:latest prism4-venia_venia >/dev/null
docker image prune -f >/dev/null
sleep 5
for i in $(seq 1 60); do
  if curl -fs http://127.0.0.1:3001/api/auth/config >/dev/null; then echo "Venia en marcha"; exit 0; fi
  sleep 1
done
echo "Venia no ha arrancado. Últimas líneas del registro:"
docker service logs --tail 30 prism4-venia_venia
exit 1
EOF
rm -f /tmp/venia.tgz
echo "Listo: https://venia.erp.prism4.io"
