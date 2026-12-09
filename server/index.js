import express from 'express';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { ROOT, iniciarBD, ESQUEMA } from './db.js';
import { iniciarAlmacen } from './almacen.js';
import { ENTITIES, PROFILE_FIELDS, AVISOS_FIELDS, APARTADOS, META_FIELDS } from './schema.js';
import { authRouter, requireAuth } from './auth.js';
import { crudRouter } from './crud.js';
import { documentosRouter, MAX_MB } from './documentos.js';
import { plantillasRouter } from './plantillas.js';
import { avisosRouter, iniciarAvisos } from './avisos.js';
import { outlookRouter, iniciarOutlook } from './outlook.js';
import { festivosRouter } from './festivos.js';
import { adminRouter } from './admin.js';
import { soporteRouter, iniciarSoporte, iniciarTareasSoporte } from './soporte.js';
import { notasRouter, iniciarNotas } from './notas.js';
import { sombreadoRouter } from './sombreado.js';
import { publicoRouter } from './publico.js';
import { correoRouter, iniciarRecordatorios } from './correo.js';
import { enlacesRouter, subidaPublicaRouter } from './enlaces.js';
import { convertirRouter } from './convertir.js';
import { notificacionesRouter, iniciarNotificaciones } from './notificaciones.js';
import { exportarRouter } from './exportar.js';
import { firmasRouter, firmaPublicaRouter, iniciarFirmas } from './firmas.js';
import { despachosAdminRouter, despachoRouter, iniciarDespachos } from './despachos.js';
import { HttpError } from './util.js';
import { traducir } from '../public/i18n.js';

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Protección CSRF: las peticiones de escritura deben venir de la propia app.
app.use('/api', (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !req.headers.origin) return next();
  try {
    if (new URL(req.headers.origin).host === req.headers.host) return next();
  } catch { /* origen mal formado */ }
  next(new HttpError(403, 'Origen no permitido'));
});

// El texto de un PDF largo para pasarlo a Word puede ocupar más: solo esa ruta admite hasta 15 MB
const jsonNormal = express.json({ limit: '2mb' });
const jsonGrande = express.json({ limit: '15mb' });
// Las imágenes de cabecera y pie de las plantillas (dos de hasta 1 MB cada una, en base64)
const jsonImagenes = express.json({ limit: '4mb' });
app.use((req, res, next) => (req.path === '/api/convertir/a-word' ? jsonGrande : req.path === '/api/plantillas/franjas' ? jsonImagenes : jsonNormal)(req, res, next));

app.use('/api/auth', authRouter);
// Sin sesión: lo que llega desde la web de presentación (Solicitar demo)
app.use('/api/publico', publicoRouter);
// Sin sesión: el cliente sube documentos con el enlace que le ha mandado su abogado
app.use('/api/publico', subidaPublicaRouter);
app.use('/api/publico', firmaPublicaRouter);
app.use('/api', requireAuth);
app.get('/api/schema', (_req, res) => res.json({ entities: ENTITIES, profileFields: PROFILE_FIELDS, avisosFields: AVISOS_FIELDS, apartados: APARTADOS, metaFields: META_FIELDS }));
app.use('/api', documentosRouter);
app.use('/api', sombreadoRouter);
app.use('/api', plantillasRouter);
app.use('/api', avisosRouter);
app.use('/api', outlookRouter);
app.use('/api', festivosRouter);
app.use('/api', adminRouter);
app.use('/api', despachosAdminRouter);
app.use('/api', despachoRouter);
app.use('/api', soporteRouter);
app.use('/api', notasRouter);
app.use('/api', correoRouter);
app.use('/api', enlacesRouter);
app.use('/api', convertirRouter);
app.use('/api', notificacionesRouter);
app.use('/api', exportarRouter);
app.use('/api', firmasRouter);
app.use('/api', crudRouter);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada')));

app.use(express.static(join(ROOT, 'public')));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = err.status || err.statusCode || 500;
  let error = err.message;
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    error = `El archivo supera el máximo de ${MAX_MB} MB`;
  } else if (err.type === 'entity.parse.failed') {
    error = 'Datos mal formados';
  } else if (status >= 500 && !(err instanceof HttpError)) {
    // Solo se ocultan los fallos inesperados; los avisos preparados (HttpError) llegan tal cual
    console.error(err);
    error = 'Error interno del servidor';
  }
  // Mensajes en el idioma de la interfaz (el navegador lo indica en la cabecera X-Idioma)
  if (req.get('x-idioma') === 'en') error = traducir(error);
  res.status(status).json({ error });
});

function ipsLocales() {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)
    .map((i) => i.address);
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

// Antes de abrir el servidor: tablas en Supabase y almacén de archivos listos
let almacen;
try {
  await iniciarBD();
  await iniciarSoporte();
  await iniciarNotas();
  await iniciarNotificaciones();
  await iniciarFirmas();
  await iniciarDespachos();
  almacen = await iniciarAlmacen();
} catch (e) {
  console.error('\nNo se pudo conectar con Supabase:', e.message, '\nRevisa SUPABASE_DB_URL, SUPABASE_URL y SUPABASE_SERVICE_KEY en el archivo .env\n');
  process.exit(1);
}

app.listen(PORT, HOST, () => {
  console.log('\nVenia en marcha');
  console.log(`  Base de datos: Supabase (esquema «${ESQUEMA}») · Archivos: ${almacen}`);
  console.log(`  En este ordenador:            http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') {
    for (const ip of ipsLocales()) console.log(`  Desde el móvil (misma WiFi):  http://${ip}:${PORT}`);
  }
  iniciarAvisos();
  iniciarOutlook();
  iniciarTareasSoporte();
  iniciarRecordatorios();
});
