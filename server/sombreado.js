// Sombreado de palabras en documentos (Word y PDF), reversible.
//
// Venia guarda el archivo original aparte (columna «archivo_original») y la lista de fragmentos
// sombreados (columna «tapado», JSON). El archivo que se abre, descarga o comparte («archivo») es
// siempre la versión tapada:
//   · Word: el texto sombreado se sustituye por «X» en negro sobre negro (como «Tapar los datos sensibles»).
//   · PDF: el navegador genera cada página como imagen con los recuadros negros y la envía; así el texto
//     tapado no queda dentro del archivo.
// Quitar todo el sombreado devuelve el original.
import { Router } from 'express';
import multer from 'multer';
import PizZip from 'pizzip';
import { extname } from 'node:path';
import { db } from './db.js';
import { getOwned, serialize } from './crud.js';
import { rutaUsuario, nombreAleatorio, TIPOS, MAX_MB } from './documentos.js';
import { guardarArchivo, leerArchivo, borrarArchivos } from './almacen.js';
import { sombrearXml, INI, FIN } from './plantillas.js';
import { HttpError } from './util.js';
import { auditar } from './soporte.js';

const desc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
const cod = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RX_T = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;

// Párrafos de un Word con la posición de su texto dentro del texto completo (todos los <w:t> seguidos)
export function textoDocx(buffer) {
  const xml = new PizZip(buffer).file('word/document.xml')?.asText();
  if (!xml) throw new HttpError(400, 'El documento Word no es válido');
  const finales = [...xml.matchAll(/<\/w:p>/g)].map((m) => m.index);
  const parrafos = [];
  let pos = 0;
  let actual = null;
  let p = 0;
  for (const m of xml.matchAll(RX_T)) {
    while (p < finales.length && finales[p] < m.index) { if (actual) { parrafos.push(actual); actual = null; } p++; }
    const t = desc(m[1]);
    if (!actual) actual = { ini: pos, texto: '' };
    actual.texto += t;
    pos += t.length;
  }
  if (actual) parrafos.push(actual);
  return { parrafos, total: pos };
}

// Aplica los fragmentos [{ini, fin}] (posiciones en el texto completo) a un Word: X en negro sobre negro
export function sombrearDocx(buffer, marcas) {
  const zip = new PizZip(buffer);
  const xml = zip.file('word/document.xml').asText();
  const orden = [...marcas].sort((a, b) => a.ini - b.ini);
  let pos = 0;
  const conMarcas = xml.replace(RX_T, (todo, contenido) => {
    const t = desc(contenido);
    const ini = pos;
    const fin = pos + t.length;
    pos = fin;
    const aqui = orden.filter((m) => m.ini < fin && m.fin > ini);
    if (!aqui.length) return todo;
    let out = '';
    let i = 0;
    for (const m of aqui) {
      const a = Math.max(0, m.ini - ini);
      const b = Math.min(t.length, m.fin - ini);
      if (a < i) continue;
      out += cod(t.slice(i, a)) + INI + t.slice(a, b).replace(/\S/g, 'X') + FIN;
      i = b;
    }
    out += cod(t.slice(i));
    const apertura = todo.slice(0, todo.indexOf('>') + 1).replace(/<w:t(?=[\s>])(?![^>]*xml:space)/, '<w:t xml:space="preserve"');
    return `${apertura}${out}</w:t>`;
  });
  zip.file('word/document.xml', sombrearXml(conMarcas).split(INI).join('').split(FIN).join(''));
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

const tipoDe = (row) => {
  const ext = extname(row.archivo_original || row.archivo || '').toLowerCase();
  return ext === '.docx' ? 'docx' : ext === '.pdf' ? 'pdf' : null;
};
const leerTapado = (row) => { try { return JSON.parse(row.tapado || 'null') || { marcas: [] }; } catch { return { marcas: [] }; } };

async function documentoEditable(req) {
  const row = await getOwned('documentos', req.params.id, req.user.id);
  if (row.url && !row.archivo) throw new HttpError(400, 'Un enlace no se puede sombrear');
  const tipo = tipoDe(row);
  if (!tipo) throw new HttpError(400, 'Solo se pueden sombrear documentos Word (.docx) y PDF');
  return { row, tipo };
}

// Guarda la versión tapada (o vuelve al original si no queda nada sombreado)
async function guardarVersion(req, row, tipo, marcas, buffer) {
  const userId = req.user.id;
  const original = row.archivo_original || row.archivo;
  const anterior = row.archivo_original ? row.archivo : null; // versión tapada anterior (se sustituye)
  let archivo = original;
  let archivoOriginal = null;
  let tamano;
  if (marcas.length) {
    archivo = nombreAleatorio(tipo === 'docx' ? '.docx' : '.pdf');
    await guardarArchivo(rutaUsuario(userId, archivo), buffer, TIPOS[tipo === 'docx' ? '.docx' : '.pdf']);
    archivoOriginal = original;
    tamano = buffer.length;
  } else {
    tamano = (await leerArchivo(rutaUsuario(userId, original)))?.length ?? row.tamano;
  }
  await db.run('UPDATE documentos SET archivo = ?, archivo_original = ?, tapado = ?, tamano = ?, mime = ? WHERE id = ? AND user_id = ?',
    archivo, archivoOriginal, marcas.length ? JSON.stringify({ tipo, marcas }) : null, tamano, TIPOS[tipo === 'docx' ? '.docx' : '.pdf'], row.id, userId);
  if (anterior && anterior !== archivo) await borrarArchivos([rutaUsuario(userId, anterior)]);
  await auditar('editar', 'documentos', row.id, marcas.length
    ? `Sombreó ${marcas.length} fragmento${marcas.length === 1 ? '' : 's'} del documento «${row.nombre}»`
    : `Quitó el sombreado del documento «${row.nombre}»`);
  return serialize('documentos', await getOwned('documentos', row.id, userId));
}

export const sombreadoRouter = Router();

// Datos para el editor: tipo, fragmentos sombreados y (Word) el texto por párrafos
sombreadoRouter.get('/documentos/:id/sombreado', async (req, res) => {
  const { row, tipo } = await documentoEditable(req);
  const out = { tipo, marcas: leerTapado(row).marcas || [] };
  if (tipo === 'docx') {
    const buf = await leerArchivo(rutaUsuario(req.user.id, row.archivo_original || row.archivo));
    if (!buf) throw new HttpError(404, 'Archivo no encontrado');
    Object.assign(out, textoDocx(buf));
  }
  res.json(out);
});

// El original sin tapar (solo para el editor del propio abogado)
sombreadoRouter.get('/documentos/:id/original', async (req, res) => {
  const { row, tipo } = await documentoEditable(req);
  const buf = await leerArchivo(rutaUsuario(req.user.id, row.archivo_original || row.archivo));
  if (!buf) throw new HttpError(404, 'Archivo no encontrado');
  res.setHeader('Content-Type', TIPOS[tipo === 'docx' ? '.docx' : '.pdf']);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
});

// Word: el servidor aplica los fragmentos { marcas: [{ini, fin, texto}] }
sombreadoRouter.put('/documentos/:id/sombreado', async (req, res) => {
  const { row, tipo } = await documentoEditable(req);
  if (tipo !== 'docx') throw new HttpError(400, 'Los PDF se guardan con su versión tapada');
  const marcas = (Array.isArray(req.body?.marcas) ? req.body.marcas : [])
    .map((m) => ({ ini: Math.trunc(Number(m.ini)), fin: Math.trunc(Number(m.fin)), texto: String(m.texto || '').slice(0, 300) }))
    .filter((m) => Number.isFinite(m.ini) && Number.isFinite(m.fin) && m.fin > m.ini && m.ini >= 0).slice(0, 2000);
  const original = await leerArchivo(rutaUsuario(req.user.id, row.archivo_original || row.archivo));
  if (!original) throw new HttpError(404, 'Archivo no encontrado');
  const buffer = marcas.length ? sombrearDocx(original, marcas) : null;
  res.json(await guardarVersion(req, row, tipo, marcas, buffer));
});

// PDF: el navegador envía la versión tapada (páginas como imagen) y la lista de recuadros
const subidaPdf = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 2 * 1024 * 1024, files: 1, fields: 5 } }).single('archivo');
sombreadoRouter.post('/documentos/:id/sombreado-pdf', subidaPdf, async (req, res) => {
  const { row, tipo } = await documentoEditable(req);
  if (tipo !== 'pdf') throw new HttpError(400, 'Este documento no es un PDF');
  let marcas;
  try { marcas = JSON.parse(req.body?.marcas || '[]'); } catch { throw new HttpError(400, 'Datos mal formados'); }
  marcas = (Array.isArray(marcas) ? marcas : []).map((m) => ({
    pagina: Math.trunc(Number(m.pagina)), x: Number(m.x), y: Number(m.y), w: Number(m.w), h: Number(m.h), texto: String(m.texto || '').slice(0, 300),
  })).filter((m) => m.pagina >= 1 && [m.x, m.y, m.w, m.h].every((v) => Number.isFinite(v) && v >= 0 && v <= 1.01)).slice(0, 5000);
  if (marcas.length) {
    const b = req.file?.buffer;
    if (!b || b.subarray(0, 5).toString() !== '%PDF-') throw new HttpError(400, 'Falta la versión tapada del PDF');
  }
  res.json(await guardarVersion(req, row, tipo, marcas, req.file?.buffer));
});
