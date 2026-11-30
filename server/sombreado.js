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
import { getOwned, serialize, guardar } from './crud.js';
import { rutaUsuario, nombreAleatorio, TIPOS, MAX_MB } from './documentos.js';
import { guardarArchivo, leerArchivo, borrarArchivos } from './almacen.js';
import { sombrearXml, INI, FIN } from './plantillas.js';
import { docxAPdf } from './pdf.js';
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

// ===================== Sombrear un archivo suelto (Documentos → «Sombrear») =====================
// El archivo no se guarda en Venia mientras se sombrea: el navegador lo conserva y al terminar lo envía
// con los fragmentos. El resultado (Word o PDF) se descarga o se guarda en la documentación de un cliente.

const esDocx = (b) => b?.subarray(0, 2).toString() === 'PK';
const esPdf = (b) => b?.subarray(0, 5).toString() === '%PDF-';

// Marcas que llegan del navegador (Word: posiciones en el texto; PDF: recuadros en fracciones de página)
function limpiarMarcas(tipo, texto) {
  let lista;
  try { lista = JSON.parse(texto || '[]'); } catch { throw new HttpError(400, 'Datos mal formados'); }
  if (!Array.isArray(lista)) return [];
  if (tipo === 'docx') {
    return lista.map((m) => ({ ini: Math.trunc(Number(m.ini)), fin: Math.trunc(Number(m.fin)), texto: String(m.texto || '').slice(0, 300) }))
      .filter((m) => Number.isFinite(m.ini) && Number.isFinite(m.fin) && m.fin > m.ini && m.ini >= 0).slice(0, 2000);
  }
  return lista.map((m) => ({
    pagina: Math.trunc(Number(m.pagina)), x: Number(m.x), y: Number(m.y), w: Number(m.w), h: Number(m.h), texto: String(m.texto || '').slice(0, 300),
  })).filter((m) => m.pagina >= 1 && [m.x, m.y, m.w, m.h].every((v) => Number.isFinite(v) && v >= 0 && v <= 1.01)).slice(0, 5000);
}

// Word con una página por imagen (para pasar a Word un PDF tapado: el texto ya no existe, solo la imagen)
export function docxDeImagenes(paginas) {
  const zip = new PizZip();
  const EMU = 12700; // por punto
  const TWIP = 20; // por punto
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const seccion = (p) => `<w:sectPr><w:pgSz w:w="${Math.round(p.ancho * TWIP)}" w:h="${Math.round(p.alto * TWIP)}"${p.ancho > p.alto ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const cuerpo = paginas.map((p, i) => {
    // Un poco más pequeña que la hoja para que Word no la empuje a una página en blanco
    const cx = Math.round(p.ancho * EMU * 0.985);
    const cy = Math.round(p.alto * EMU * 0.985);
    const n = i + 1;
    return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>${i < paginas.length - 1 ? seccion(p) : ''}</w:pPr>`
      + `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Página ${n}"/>`
      + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="pagina${n}.jpg"/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="rIdP${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }).join('');
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${paginas.map((_, i) => `<Relationship Id="rIdP${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/pagina${i + 1}.jpg"/>`).join('')}</Relationships>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${cuerpo}${seccion(paginas.at(-1))}</w:body></w:document>`);
  paginas.forEach((p, i) => zip.file(`word/media/pagina${i + 1}.jpg`, p.jpg));
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

const nombreLimpio = (s, porDefecto) => String(s || '').replace(/\.(docx|pdf)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150) || porDefecto;
function adjunto(nombre) {
  const ascii = nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, "'");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

// Word suelto: su texto por párrafos para el editor
const subidaUno = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 5 } }).single('archivo');
sombreadoRouter.post('/sombrear/texto', subidaUno, async (req, res) => {
  const b = req.file?.buffer;
  if (!esDocx(b)) throw new HttpError(400, 'Solo se pueden sombrear documentos Word (.docx) y PDF');
  res.json({ tipo: 'docx', marcas: [], ...textoDocx(b) });
});

// Resultado: original + marcas (+ PDF tapado o páginas en imagen si es un PDF) → Word o PDF tapado
const subidaResultado = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 2 * 1024 * 1024, files: 502, fields: 20 } })
  .fields([{ name: 'original', maxCount: 1 }, { name: 'tapado', maxCount: 1 }, { name: 'paginas', maxCount: 500 }]);
sombreadoRouter.post('/sombrear/resultado', subidaResultado, async (req, res) => {
  const userId = req.user.id;
  const body = req.body || {};
  const tipo = body.tipo === 'pdf' ? 'pdf' : 'docx';
  const formato = body.formato === 'pdf' ? 'pdf' : 'docx';
  const original = req.files?.original?.[0]?.buffer;
  if (tipo === 'docx' ? !esDocx(original) : !esPdf(original)) throw new HttpError(400, 'Falta el documento original');
  const marcas = limpiarMarcas(tipo, body.marcas);

  let buffer;
  if (tipo === 'docx') {
    buffer = marcas.length ? sombrearDocx(original, marcas) : original;
    if (formato === 'pdf') buffer = await docxAPdf(buffer);
  } else if (formato === 'pdf') {
    buffer = marcas.length ? req.files?.tapado?.[0]?.buffer : original;
    if (!esPdf(buffer)) throw new HttpError(400, 'Falta la versión tapada del PDF');
  } else {
    // PDF → Word: cada página como imagen
    let tamanos;
    try { tamanos = JSON.parse(body.tamanos || '[]'); } catch { throw new HttpError(400, 'Datos mal formados'); }
    const imagenes = req.files?.paginas || [];
    if (!imagenes.length || !Array.isArray(tamanos) || imagenes.length !== tamanos.length) throw new HttpError(400, 'Faltan las páginas del documento');
    const paginas = imagenes.map((f, i) => {
      if (f.buffer.subarray(0, 3).toString('hex') !== 'ffd8ff') throw new HttpError(400, 'Las páginas no son válidas');
      const ancho = Number(tamanos[i]?.ancho);
      const alto = Number(tamanos[i]?.alto);
      if (!(ancho > 0 && ancho < 20000 && alto > 0 && alto < 20000)) throw new HttpError(400, 'Las páginas no son válidas');
      return { jpg: f.buffer, ancho, alto };
    });
    buffer = docxDeImagenes(paginas);
  }
  const ext = formato === 'pdf' ? '.pdf' : '.docx';
  const nombre = nombreLimpio(body.nombre, 'Documento sombreado');

  if (body.destino !== 'guardar') {
    res.setHeader('Content-Type', TIPOS[ext]);
    res.setHeader('Content-Disposition', adjunto(`${nombre}${ext}`));
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(buffer);
  }

  // Guardar en la documentación de un cliente. Si sale en el mismo formato que entró y hay algo tapado,
  // se guarda también el original y las marcas: se puede seguir cambiando con «Sombrear» desde su ficha.
  const reversible = marcas.length > 0 && tipo === formato;
  const archivo = nombreAleatorio(ext);
  const archivoOriginal = reversible ? nombreAleatorio(ext) : null;
  const rutas = [rutaUsuario(userId, archivo), archivoOriginal && rutaUsuario(userId, archivoOriginal)].filter(Boolean);
  await guardarArchivo(rutas[0], buffer, TIPOS[ext]);
  try {
    if (archivoOriginal) await guardarArchivo(rutas[1], original, TIPOS[ext]);
    const campos = { nombre, cliente_id: body.cliente_id, expediente_id: body.expediente_id || null, categoria: body.categoria || 'Otro' };
    const doc = await guardar('documentos', userId, campos, null, {
      archivo, archivo_original: archivoOriginal, tapado: reversible ? JSON.stringify({ tipo, marcas }) : null,
      mime: TIPOS[ext], tamano: buffer.length, nombre_original: `${nombre}${ext}`,
    });
    res.status(201).json(doc);
  } catch (e) {
    await borrarArchivos(rutas);
    throw e;
  }
});
