// Plantillas Word (.docx) con marcadores {asi} que se rellenan con datos
// del cliente, del expediente y del despacho. El resultado se guarda en la
// documentación del cliente.
import { Router } from 'express';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { db, ROOT } from './db.js';
import { ENTITIES } from './schema.js';
import { getOwned, cleanValue } from './crud.js';
import { getPerfil } from './auth.js';
import { subida, rutaUsuario, nombreAleatorio, guardarDocumentoGenerado, TIPOS } from './documentos.js';
import { guardarArchivo, leerArchivo, borrarArchivos } from './almacen.js';
import { HttpError, hoyISO, fechaLarga, fechaCorta, dinero } from './util.js';
import { docxAPdf } from './pdf.js';

const BASE_DIR = join(ROOT, 'plantillas');

export const PLANTILLAS_BASE = [
  { id: 'base:hoja-encargo', archivo: 'hoja-encargo.docx', nombre: 'Hoja de encargo profesional', descripcion: 'Contrato de servicios con objeto, honorarios, provisión de fondos y protección de datos', categoria: 'Hoja de encargo' },
  { id: 'base:consentimiento-rgpd', archivo: 'consentimiento-rgpd.docx', nombre: 'Consentimiento de protección de datos (RGPD)', descripcion: 'Información y consentimiento para el tratamiento de datos personales del cliente', categoria: 'Consentimiento RGPD' },
  { id: 'base:designacion', archivo: 'designacion.docx', nombre: 'Designación de letrado y autorización', descripcion: 'Designación para un asunto y autorización para gestiones y obtención de copias', categoria: 'Otro' },
];

export const MARCADORES = [
  ['cliente_nombre', 'Nombre o razón social del cliente'],
  ['cliente_nif', 'DNI / NIE / CIF del cliente'],
  ['cliente_direccion', 'Dirección del cliente'],
  ['cliente_email', 'Email del cliente'],
  ['cliente_telefono', 'Teléfono del cliente'],
  ['abogado_nombre', 'Tu nombre completo'],
  ['abogado_nif', 'Tu NIF'],
  ['abogado_email', 'Tu email'],
  ['num_colegiado', 'Tu número de colegiado'],
  ['colegio', 'Tu colegio de abogados'],
  ['despacho', 'Nombre del despacho'],
  ['despacho_direccion', 'Dirección del despacho'],
  ['despacho_telefono', 'Teléfono del despacho'],
  ['iban', 'IBAN para cobros'],
  ['expediente_numero', 'Número del asunto (EXP-2026-001)'],
  ['expediente_titulo', 'Título del asunto'],
  ['expediente_materia', 'Materia del asunto (Civil, Penal…)'],
  ['juzgado', 'Juzgado o tribunal'],
  ['num_procedimiento', 'Número de procedimiento'],
  ['parte_contraria', 'Parte contraria'],
  ['honorarios', 'Honorarios pactados del asunto'],
  ['fecha', 'Fecha de hoy en letra (19 de noviembre de 2026)'],
  ['fecha_corta', 'Fecha de hoy (19/11/2026)'],
].map(([tag, descripcion]) => ({ tag, descripcion }));

const HUECO = '__________';
const CATEGORIAS = ENTITIES.documentos.fields.find((f) => f.name === 'categoria');

function opcionesDocx() {
  return { paragraphLoop: true, linebreaks: true, nullGetter: () => HUECO };
}

function explicarError(e) {
  const errores = e?.properties?.errors || [e];
  return errores.slice(0, 3).map((x) => x?.properties?.explanation || x?.message).join('; ');
}

function validarDocx(buffer) {
  try {
    new Docxtemplater(new PizZip(buffer), opcionesDocx());
  } catch (e) {
    throw new HttpError(400, `La plantilla no es válida: ${explicarError(e)}`);
  }
}

// Devuelve { nombre, categoria, base, ruta } de una plantilla de serie (archivo del programa) o del usuario (almacén).
async function resolver(id, userId) {
  if (String(id).startsWith('base:')) {
    const p = PLANTILLAS_BASE.find((x) => x.id === id);
    if (!p || !existsSync(join(BASE_DIR, p.archivo))) throw new HttpError(404, 'Plantilla no encontrada');
    return { ...p, base: true, ruta: join(BASE_DIR, p.archivo) };
  }
  const row = await db.get('SELECT * FROM plantillas WHERE id = ? AND user_id = ?', Number(id) || 0, userId);
  if (!row) throw new HttpError(404, 'Plantilla no encontrada');
  return { ...row, base: false, ruta: rutaUsuario(userId, row.archivo) };
}

// Contenido .docx de una plantilla
async function contenidoPlantilla(p) {
  const buf = p.base ? readFileSync(p.ruta) : await leerArchivo(p.ruta);
  if (!buf) throw new HttpError(404, 'Archivo no encontrado');
  return buf;
}

function datosPlantilla(perfil, cliente, exp) {
  const v = {
    cliente_nombre: cliente.nombre,
    cliente_nif: cliente.nif,
    cliente_direccion: cliente.direccion,
    cliente_email: cliente.email,
    cliente_telefono: cliente.telefono,
    abogado_nombre: perfil.nombre,
    abogado_nif: perfil.nif,
    abogado_email: perfil.email,
    num_colegiado: perfil.num_colegiado,
    colegio: perfil.colegio,
    despacho: perfil.despacho || perfil.nombre,
    despacho_direccion: perfil.direccion,
    despacho_telefono: perfil.telefono,
    iban: perfil.iban,
    expediente_numero: exp?.numero,
    expediente_titulo: exp?.titulo,
    expediente_materia: exp?.materia,
    juzgado: exp?.juzgado,
    num_procedimiento: exp?.num_procedimiento,
    parte_contraria: exp?.parte_contraria,
    honorarios: exp?.honorarios != null ? dinero(exp.honorarios) : null,
    fecha: fechaLarga(hoyISO()),
    fecha_corta: fechaCorta(hoyISO()),
  };
  for (const k of Object.keys(v)) if (v[k] == null || v[k] === '') v[k] = HUECO;
  return v;
}

// ----- Datos sensibles tapados -----
// Con la opción marcada, los datos personales del cliente y los del procedimiento se sustituyen por una barra
// negra: el dato no está en el documento (no se puede recuperar copiando el texto ni quitando el fondo).
export const SENSIBLES = new Set(['cliente_nombre', 'cliente_nif', 'cliente_direccion', 'cliente_email', 'cliente_telefono', 'num_procedimiento', 'juzgado', 'parte_contraria']);
export const INI = ''; // marcas invisibles (uso privado de Unicode) alrededor de cada dato sensible
export const FIN = '';
// La barra es texto «X» en negro sobre resaltado negro: Word y LibreOffice (PDF) la pintan igual,
// y en el archivo solo queda «XXXX», nunca el dato.
const barra = (v) => 'X'.repeat(Math.min(28, Math.max(8, Math.round(String(v || '').length / 4) * 4)));
// Propiedades del texto tapado. Se conservan fuente, tamaño, negrita y cursiva; el resto se rehace en el orden
// que exige Word dentro de <w:rPr> (si no, da el archivo por dañado).
const CONSERVAR = ['w:rStyle', 'w:rFonts', 'w:b', 'w:bCs', 'w:i', 'w:iCs'];
const CONSERVAR_TAMANO = ['w:sz', 'w:szCs'];
function rPrSombreado(rPr) {
  const dentro = (rPr || '').replace(/^<w:rPr>|<\/w:rPr>$/g, '');
  const tomar = (etiquetas) => etiquetas.map((t) => (new RegExp(`<${t}(?:\\s[^>]*)?\\/>|<${t}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${t}>`).exec(dentro) || [''])[0]).join('');
  return `<w:rPr>${tomar(CONSERVAR)}<w:color w:val="000000"/>${tomar(CONSERVAR_TAMANO)}<w:highlight w:val="black"/><w:shd w:val="clear" w:color="auto" w:fill="000000"/></w:rPr>`;
}

// Parte cada <w:r> que contenga marcas en varios: el trozo marcado lleva sombreado gris
export function sombrearXml(xml) {
  if (!xml.includes(INI)) return xml;
  // Un dato con varias líneas (una dirección) ocupa varios <w:r>: el estado sigue de un run al siguiente
  let gris = false;
  return xml.replace(/<w:r(\s[^>]*)?>([\s\S]*?)<\/w:r>/g, (run, attrs = '', cuerpo) => {
    const m = /^\s*(<w:rPr>[\s\S]*?<\/w:rPr>)/.exec(cuerpo);
    const rPr = m ? m[1] : '';
    const resto = m ? cuerpo.slice(m[0].length) : cuerpo;
    if (!cuerpo.includes(INI) && !cuerpo.includes(FIN)) return gris ? `<w:r${attrs}>${rPrSombreado(rPr)}${resto}</w:r>` : run;
    const trozos = [];
    let actual = { gris, xml: '' };
    const cortar = () => { if (actual.xml) trozos.push(actual); };
    // Recorre el contenido: textos (que pueden llevar marcas) y el resto de etiquetas (saltos, tabuladores…)
    for (const p of resto.match(/<w:t(?:\s[^>]*)?\/>|<w:t(?:\s[^>/]*)?>[\s\S]*?<\/w:t>|<[^>]+>|[^<]+/g) || []) {
      const t = /^<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>$/.exec(p);
      if (!t) { actual.xml += p; continue; }
      for (const parte of t[1].split(/([])/)) {
        if (parte === INI || parte === FIN) {
          cortar();
          actual = { gris: parte === INI, xml: '' };
        } else if (parte) {
          actual.xml += `<w:t xml:space="preserve">${parte}</w:t>`;
        }
      }
    }
    cortar();
    gris = actual.gris;
    return trozos.map((x) => `<w:r${attrs}>${x.gris ? rPrSombreado(rPr) : rPr}${x.xml}</w:r>`).join('');
  });
}

function sombrearDocx(zip) {
  for (const nombre of Object.keys(zip.files)) {
    if (!/^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(nombre)) continue;
    const xml = sombrearXml(zip.file(nombre).asText());
    zip.file(nombre, xml.replace(/[]/g, ''));
  }
}

export const plantillasRouter = Router();

plantillasRouter.get('/plantillas', async (req, res) => {
  const base = PLANTILLAS_BASE.filter((p) => existsSync(join(BASE_DIR, p.archivo)))
    .map(({ id, nombre, descripcion, categoria }) => ({ id, nombre, descripcion, categoria, base: true }));
  const propias = (await db.all('SELECT id, nombre, descripcion, categoria FROM plantillas WHERE user_id = ? ORDER BY nombre COLLATE NOCASE', req.user.id)).map((p) => ({ ...p, id: String(p.id), base: false }));
  res.json([...base, ...propias]);
});

plantillasRouter.get('/plantillas/marcadores', (_req, res) => res.json(MARCADORES));

plantillasRouter.post('/plantillas', subida(['.docx']), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Falta el archivo .docx');
  validarDocx(req.file.buffer);
  const archivo = nombreAleatorio('.docx');
  const ruta = rutaUsuario(req.user.id, archivo);
  await guardarArchivo(ruta, req.file.buffer, TIPOS['.docx']);
  try {
    const nombre = String(req.body.nombre || '').trim() || String(req.body.nombre_original || req.file.originalname).replace(/\.docx$/i, '');
    const descripcion = String(req.body.descripcion || '').trim() || null;
    const categoria = cleanValue(CATEGORIAS, req.body.categoria || 'Otro');
    const r = await db.run('INSERT INTO plantillas (user_id, nombre, descripcion, categoria, archivo) VALUES (?, ?, ?, ?, ?)',
      req.user.id, nombre.slice(0, 200), descripcion, categoria, archivo);
    res.status(201).json({ id: String(r.lastInsertRowid), nombre, descripcion, categoria, base: false });
  } catch (e) {
    await borrarArchivos([ruta]);
    throw e;
  }
});

plantillasRouter.delete('/plantillas/:id', async (req, res) => {
  if (req.params.id.startsWith('base:')) throw new HttpError(400, 'Las plantillas de serie no se pueden borrar');
  const p = await resolver(req.params.id, req.user.id);
  await db.run('DELETE FROM plantillas WHERE id = ? AND user_id = ?', p.id, req.user.id);
  await borrarArchivos([p.ruta]);
  res.json({ ok: true });
});

plantillasRouter.get('/plantillas/:id/archivo', async (req, res) => {
  const p = await resolver(req.params.id, req.user.id);
  const contenido = await contenidoPlantilla(p);
  const nombre = `${p.nombre}.docx`.replace(/[\\/:*?"<>|]/g, '-');
  res.setHeader('Content-Type', TIPOS['.docx']);
  res.setHeader('Content-Disposition', `attachment; filename="${nombre.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.send(contenido);
});

plantillasRouter.post('/plantillas/:id/generar', async (req, res) => {
  const p = await resolver(req.params.id, req.user.id);
  const cliente = await getOwned('clientes', req.body?.cliente_id, req.user.id);
  const exp = req.body?.expediente_id ? await getOwned('expedientes', req.body.expediente_id, req.user.id) : null;
  if (exp && exp.cliente_id !== cliente.id) throw new HttpError(400, 'El asunto no pertenece a ese cliente');

  const sombrear = req.body?.sombrear === true;
  const plantilla = await contenidoPlantilla(p);
  const perfil = await getPerfil(req.user.id);
  let buffer;
  try {
    const doc = new Docxtemplater(new PizZip(plantilla), opcionesDocx());
    const datos = datosPlantilla(perfil, cliente, exp);
    if (sombrear) for (const k of SENSIBLES) datos[k] = `${INI}${barra(datos[k])}${FIN}`;
    doc.render(datos);
    if (sombrear) sombrearDocx(doc.getZip());
    buffer = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  } catch (e) {
    throw new HttpError(400, `No se pudo rellenar la plantilla: ${explicarError(e)}`);
  }
  // Formato (Word o PDF) y nombre del archivo elegidos por el abogado
  const pdf = req.body?.formato === 'pdf';
  if (pdf) buffer = await docxAPdf(buffer);
  const propio = String(req.body?.nombre || '').replace(/\.(docx|pdf)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim();
  // Con los datos tapados, el nombre por defecto tampoco lleva el del cliente
  const nombre = (propio || (sombrear ? `${p.nombre}${exp ? ` - ${exp.numero}` : ''} (datos tapados)` : `${p.nombre} - ${cliente.nombre}${exp ? ` - ${exp.numero}` : ''}`)).slice(0, 150);
  const documento = await guardarDocumentoGenerado(req.user.id, cliente.id, buffer, nombre, pdf ? '.pdf' : '.docx', p.categoria || 'Otro', exp?.id ?? null);
  res.status(201).json(documento);
});
