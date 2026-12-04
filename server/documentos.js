// Documentación de clientes: subida, descarga y vista previa protegidas.
// Los archivos se guardan en el almacén (Supabase Storage, bucket privado) en «<usuario>/<nombre aleatorio>»
// y solo se sirven a través de la API, comprobando el propietario.
import { Router } from 'express';
import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { extname, basename } from 'node:path';
import { guardar, getOwned, registerHooks, borrar } from './crud.js';
import { guardarArchivo, leerArchivo, borrarArchivos } from './almacen.js';
import { db } from './db.js';
import { HttpError } from './util.js';

export const MAX_MB = Number(process.env.MAX_SUBIDA_MB || 25);

export const TIPOS = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.odt': 'application/vnd.oasis.opendocument.text',
  '.rtf': 'application/rtf',
  '.txt': 'text/plain; charset=utf-8',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.eml': 'message/rfc822',
  '.msg': 'application/vnd.ms-outlook',
  '.zip': 'application/zip',
};
// Solo estos se muestran dentro del navegador; el resto se descarga.
const EN_LINEA = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif']);

// Ruta del archivo de un usuario dentro del almacén
export const rutaUsuario = (userId, archivo) => `${Number(userId)}/${basename(String(archivo || ''))}`;

export const nombreAleatorio = (ext) => randomBytes(16).toString('hex') + ext;

// Middleware de subida que acepta solo las extensiones indicadas. El archivo queda en memoria
// (req.file.buffer) y se sube al almacén cuando todo está validado.
export function subida(extensiones) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 30 },
    fileFilter: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase();
      if (!extensiones.includes(ext)) return cb(new HttpError(400, `Tipo de archivo no permitido (${ext || 'sin extensión'})`));
      cb(null, true);
    },
  }).single('archivo');
}

function contentDisposition(tipo, nombre) {
  const ascii = nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, "'");
  return `${tipo}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

// Sube el archivo y crea el documento; si el registro falla, el archivo se borra.
export async function crearDocumento(userId, buffer, ext, campos, extra) {
  const archivo = nombreAleatorio(ext);
  const ruta = rutaUsuario(userId, archivo);
  await guardarArchivo(ruta, buffer, TIPOS[ext]);
  try {
    return await guardar('documentos', userId, campos, null, { archivo, mime: TIPOS[ext], tamano: buffer.length, ...extra });
  } catch (e) {
    await borrarArchivos([ruta]);
    throw e;
  }
}

// Guarda en la documentación del cliente un archivo generado por el servidor (plantillas).
export function guardarDocumentoGenerado(userId, clienteId, buffer, nombre, ext, categoria, expedienteId = null) {
  return crearDocumento(userId, buffer, ext, { nombre, categoria, cliente_id: clienteId, expediente_id: expedienteId }, {
    nombre_original: `${nombre}${ext}`.replace(/[\\/:*?"<>|]/g, '-'),
  });
}

// ----- Documentos que son un enlace a otro sitio (OneDrive, Google Drive, Dropbox…) -----
export function urlValida(texto) {
  const s = String(texto || '').trim();
  let u;
  try { u = new URL(s); } catch { throw new HttpError(400, 'El enlace no es válido. Copia la dirección completa, empezando por https://'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new HttpError(400, 'El enlace debe empezar por https://');
  if (s.length > 2000) throw new HttpError(400, 'El enlace es demasiado largo');
  return u.toString();
}

// Al borrar un documento se borra también su archivo. Un enlace sigue siendo enlace y un archivo, archivo.
registerHooks('documentos', {
  async beforeSave(data, existing, userId, merged) {
    // Justificante de un gasto sin cliente ni asunto elegidos: toma los del gasto
    if (merged.gasto_id && merged.cliente_id == null && merged.expediente_id == null) {
      const g = await db.get('SELECT cliente_id, expediente_id FROM gastos WHERE id = ? AND user_id = ?', merged.gasto_id, userId);
      if (g) {
        data.cliente_id = merged.cliente_id = g.cliente_id;
        data.expediente_id = merged.expediente_id = g.expediente_id;
      }
    }
    const esEnlace = existing ? !!existing.url : !!merged.url;
    if (!esEnlace) { delete data.url; return; }
    if ('url' in data) {
      if (!data.url) throw new HttpError(400, 'El campo «Enlace» es obligatorio');
      data.url = merged.url = urlValida(data.url);
    }
  },
  async afterDelete(row, userId) {
    const rutas = [row.archivo, row.archivo_original].filter(Boolean).map((a) => rutaUsuario(userId, a));
    if (rutas.length) await borrarArchivos(rutas);
  },
});

// Justificantes de los gastos: siguen al gasto si cambia de cliente o asunto, y se borran con él.
registerHooks('gastos', {
  async afterSave(row, existing, userId) {
    if (!existing || (existing.cliente_id === row.cliente_id && existing.expediente_id === row.expediente_id)) return;
    await db.run('UPDATE documentos SET cliente_id = ?, expediente_id = ? WHERE gasto_id = ? AND user_id = ?',
      row.cliente_id, row.expediente_id, row.id, userId);
  },
  async beforeDelete(row, userId) {
    const docs = await db.all('SELECT id FROM documentos WHERE gasto_id = ? AND user_id = ?', row.id, userId);
    for (const d of docs) await borrar('documentos', d.id, userId);
  },
});

export const documentosRouter = Router();

documentosRouter.post('/documentos', subida(Object.keys(TIPOS)), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Falta el archivo');
  const ext = extname(req.file.originalname).toLowerCase();
  // El nombre original llega también como campo de texto para conservar tildes y eñes.
  const original = String(req.body.nombre_original || req.file.originalname).slice(0, 255);
  const body = { ...req.body };
  if (!String(body.nombre || '').trim()) body.nombre = original.replace(/\.[^.]+$/, '');
  res.status(201).json(await crearDocumento(req.user.id, req.file.buffer, ext, body, { nombre_original: original }));
});

// Añadir un enlace como documento (sin archivo)
documentosRouter.post('/documentos/enlace', async (req, res) => {
  const body = { ...(req.body || {}) };
  const url = urlValida(body.url);
  if (!String(body.nombre || '').trim()) body.nombre = new URL(url).hostname.replace(/^www\./, '');
  res.status(201).json(await guardar('documentos', req.user.id, { ...body, url }, null, { mime: 'enlace', nombre_original: null }));
});

documentosRouter.get('/documentos/:id/archivo', async (req, res) => {
  await enviarDocumento(res, await getOwned('documentos', req.params.id, req.user.id), req.user.id, req.query);
});

// Envía el archivo de un documento (del abogado `userId`); también lo usa el jefe del despacho, en solo lectura
export async function enviarDocumento(res, row, userId, query = {}) {
  if (row.url && !row.archivo) return res.redirect(row.url);
  const contenido = row.archivo ? await leerArchivo(rutaUsuario(userId, row.archivo)) : null;
  if (!contenido) throw new HttpError(404, 'Archivo no encontrado');
  const ext = extname(row.archivo).toLowerCase();
  const inline = EN_LINEA.has(ext) && !('descargar' in query);
  res.setHeader('Content-Type', TIPOS[ext] || 'application/octet-stream');
  res.setHeader('Content-Disposition', contentDisposition(inline ? 'inline' : 'attachment', row.nombre_original || `documento${ext}`));
  res.setHeader('Cache-Control', 'private, no-cache');
  res.send(contenido);
}
