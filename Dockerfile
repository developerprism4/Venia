# Imagen de Venia para el servidor (VPS). Los datos y archivos están en Supabase:
# el contenedor no guarda nada, se puede borrar y volver a crear sin perder información.
FROM node:24-alpine
# LibreOffice (solo Writer) para convertir las plantillas a PDF, con fuentes equivalentes
# a las de Word (Carlito ≈ Calibri, Liberation ≈ Arial/Times/Courier) para que no cambie la maquetación
RUN apk add --no-cache libreoffice-writer font-liberation font-carlito font-dejavu \
  && fc-cache -f
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY public ./public
COPY plantillas ./plantillas
USER node
EXPOSE 3001
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
