#!/usr/bin/env bash
# Publica la web de presentación de Venia (carpeta web/) en https://venia.prism4.io
# Uso (desde la carpeta del proyecto, en Git Bash): bash scripts/publicar-web.sh
#
# La web es estática: la sirve el Nginx del VPS desde /var/www/venia-web.
# La primera vez crea la configuración de Nginx y, si el dominio ya apunta al VPS, el certificado HTTPS.
set -euo pipefail

VPS="root@72.62.178.147"
CLAVE="$HOME/.ssh/venia_vps"
DOMINIO="venia.prism4.io"
SSH=(ssh -i "$CLAVE" -o BatchMode=yes "$VPS")

cd "$(dirname "$0")/.."
echo "Empaquetando la web…"
tar czf /tmp/venia-web.tgz -C web .
scp -i "$CLAVE" -o BatchMode=yes /tmp/venia-web.tgz "$VPS:/tmp/venia-web.tgz"
rm -f /tmp/venia-web.tgz

"${SSH[@]}" DOMINIO="$DOMINIO" bash -s <<'EOF'
set -euo pipefail
mkdir -p /var/www/venia-web.nueva
tar xzf /tmp/venia-web.tgz -C /var/www/venia-web.nueva
rm /tmp/venia-web.tgz
# Cambio de versión de golpe (nunca se sirve una web a medias)
rm -rf /var/www/venia-web.vieja
[ -d /var/www/venia-web ] && mv /var/www/venia-web /var/www/venia-web.vieja
mv /var/www/venia-web.nueva /var/www/venia-web
rm -rf /var/www/venia-web.vieja
chmod -R a+rX /var/www/venia-web

CONF=/etc/nginx/sites-available/$DOMINIO
if [ ! -f "$CONF" ]; then
  cat > "$CONF" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;
    root /var/www/venia-web;
    index index.html;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header X-Frame-Options SAMEORIGIN always;
    # «Solicitar demo»: la web envía la solicitud a Venia (puerto 3001) sin salir de la página
    location /api/publico/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        client_max_body_size 64k;
    }
    location / { try_files \$uri \$uri/ /index.html; }
    location ~* \.(jpg|png|svg|webp)\$ { expires 7d; add_header Cache-Control "public"; }
}
NGINX
  ln -sf "$CONF" /etc/nginx/sites-enabled/$DOMINIO
  nginx -t && systemctl reload nginx
  echo "Nginx configurado para $DOMINIO"
fi

# HTTPS: si aún no hay certificado y el dominio ya apunta a este servidor, se pide
if ! grep -q "ssl_certificate" "$CONF"; then
  IP=$(curl -fs https://api.ipify.org || true)
  if [ -n "$IP" ] && getent hosts "$DOMINIO" | grep -q "$IP"; then
    certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos --redirect -m venia@prism4.io && echo "HTTPS activado"
  else
    echo "AVISO: $DOMINIO todavía no apunta a este servidor ($IP). Crea el registro DNS A y vuelve a ejecutar el script para activar HTTPS."
  fi
fi
EOF
echo "Listo: http(s)://$DOMINIO"
