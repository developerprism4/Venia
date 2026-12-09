// Imágenes de cabecera y pie («franjas») que el abogado añade a sus plantillas: una arriba y otra abajo, con su
// alineación y su ancho, en todas las plantillas o solo en las que elija. No se tocan los archivos de las
// plantillas: las imágenes se ponen en la cabecera y el pie de cada documento al generarlo.
import { db } from './db.js';
import { HttpError } from './util.js';
import { FIRMAS } from './auth.js';

export const ZONAS = ['sup', 'inf'];
export const ALINEACIONES = ['izquierda', 'centro', 'derecha', 'completa'];
const IMAGEN_MAX = 1024 * 1024;
const ANCHO_MIN = 1;
const ANCHO_MAX = 21;
const ALTO_MAX_CM = 7;

const vacio = () => ({ sup: null, inf: null, todas: true, plantillas: [] });

// Tamaño en píxeles de una imagen PNG o JPG
export function tamanoImagen(tipo, bytes) {
  if (tipo === 'image/png') return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
  for (let i = 2; i < bytes.length - 9;) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const m = bytes[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: bytes.readUInt16BE(i + 7), h: bytes.readUInt16BE(i + 5) };
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  return { w: 400, h: 100 };
}

// Configuración tal como está guardada. Una zona es { tipo, datos, w, h, v, alinear, ancho } (imagen propia)
// o { logo: true, alinear, ancho } (el logo del despacho del perfil, que se lee al usarla).
async function leerCrudo(userId) {
  const fila = await db.get('SELECT franjas FROM usuarios WHERE id = ?', userId);
  try {
    const c = JSON.parse(fila?.franjas || 'null');
    if (c && typeof c === 'object') return { ...vacio(), ...c, plantillas: Array.isArray(c.plantillas) ? c.plantillas.map(String) : [] };
  } catch { /* configuración dañada: como si no hubiera */ }
  return vacio();
}
const guardarCrudo = (userId, c) => db.run('UPDATE usuarios SET franjas = ? WHERE id = ?',
  c.sup || c.inf || c.plantillas.length || !c.todas ? JSON.stringify(c) : null, userId);

// Logo del despacho del perfil, como imagen de franja
async function logoPerfil(userId) {
  const u = await db.get('SELECT logo, logo_v FROM usuarios WHERE id = ?', userId);
  const m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(u?.logo || '');
  if (!m) return null;
  const { w, h } = tamanoImagen(m[1], Buffer.from(m[2], 'base64'));
  return { tipo: m[1], datos: m[2], w, h, v: Number(u.logo_v) || 1 };
}

// Configuración lista para usar: las zonas con el logo del despacho llevan ya su imagen (sin logo, no salen)
export async function leerFranjas(userId) {
  const c = await leerCrudo(userId);
  if (ZONAS.some((z) => c[z]?.logo)) {
    const logo = await logoPerfil(userId);
    for (const z of ZONAS) if (c[z]?.logo) c[z] = logo && { ...logo, logo: true, alinear: c[z].alinear, ancho: c[z].ancho };
  }
  return c;
}

// Lo que ve el navegador: todo menos los bytes de las imágenes (se piden aparte, con caché)
export function franjasPublicas(c) {
  const zona = (z) => z && { alinear: z.alinear, ancho: z.ancho, w: z.w, h: z.h, v: z.v, logo: !!z.logo };
  return { sup: zona(c.sup), inf: zona(c.inf), todas: !!c.todas, plantillas: c.plantillas };
}

export function imagenFranja(c, zona) {
  const z = c[zona];
  return z ? { tipo: z.tipo, bytes: Buffer.from(z.datos, 'base64'), v: z.v } : null;
}

export const franjasEn = (c, id) => !!(c && (c.sup || c.inf) && (c.todas || c.plantillas.includes(String(id))));

// Lo que se pone en una plantilla: si ya lleva el logo del despacho arriba (las copias antiguas de las plantillas
// con membrete, que traen su hueco), no se repite cuando la imagen de arriba es ese mismo logo
export function franjasPara(c, conLogoPropio) {
  if (!c || !conLogoPropio || !c.sup?.logo) return c;
  return { ...c, sup: null };
}

// Guarda la configuración. Cada zona: null (sin imagen), { logo: true, alinear, ancho } (el logo del despacho)
// o { imagen?: dataURL, alinear, ancho }; sin «imagen» se conserva la que había.
export async function guardarFranjas(userId, body) {
  const antes = await leerCrudo(userId);
  const nueva = { todas: body?.todas !== false, plantillas: [] };
  if (Array.isArray(body?.plantillas)) nueva.plantillas = [...new Set(body.plantillas.map(String))].filter((x) => x.length <= 60).slice(0, 500);
  for (const zona of ZONAS) {
    const z = body?.[zona];
    if (!z) { nueva[zona] = null; continue; }
    const alinear = ALINEACIONES.includes(z.alinear) ? z.alinear : 'centro';
    const ancho = Math.min(ANCHO_MAX, Math.max(ANCHO_MIN, Math.round((Number(z.ancho) || 6) * 10) / 10));
    let img;
    if (z.logo === true) {
      if (!(await logoPerfil(userId))) throw new HttpError(400, 'No hay logo del despacho: súbelo en Configuración → Datos del despacho');
      img = { logo: true };
    } else if (z.imagen) {
      const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(z.imagen));
      if (!m) throw new HttpError(400, 'La imagen debe ser JPG o PNG');
      const bytes = Buffer.from(m[2], 'base64');
      if (bytes.length > IMAGEN_MAX) throw new HttpError(413, 'La imagen es demasiado grande (máximo 1 MB)');
      if (!FIRMAS[m[1]](bytes)) throw new HttpError(400, 'El archivo no es una imagen válida');
      const { w, h } = tamanoImagen(m[1], bytes);
      if (!w || !h) throw new HttpError(400, 'El archivo no es una imagen válida');
      img = { tipo: m[1], datos: m[2], w, h, v: Date.now() };
    } else if (antes[zona] && !antes[zona].logo) {
      const { tipo, datos, w, h, v } = antes[zona];
      img = { tipo, datos, w, h, v };
    } else throw new HttpError(400, zona === 'sup' ? 'Falta la imagen de la cabecera' : 'Falta la imagen del pie');
    nueva[zona] = { ...img, alinear, ancho };
  }
  await guardarCrudo(userId, nueva);
  return leerFranjas(userId);
}

// Para el administrador: el logo del despacho de una cuenta como cabecera de todas sus plantillas
// (a la izquierda y del tamaño del membrete). Conserva la imagen de abajo si la tenía.
export async function logoEnTodas(userId) {
  if (!(await logoPerfil(userId))) throw new HttpError(400, 'Esta cuenta no tiene logo del despacho: tiene que subirlo en Configuración → Datos del despacho');
  const c = await leerCrudo(userId);
  c.sup = { logo: true, alinear: 'izquierda', ancho: 8 };
  c.todas = true;
  await guardarCrudo(userId, c);
  return leerFranjas(userId);
}
export async function quitarCabecera(userId) {
  const c = await leerCrudo(userId);
  c.sup = null;
  await guardarCrudo(userId, c);
  return leerFranjas(userId);
}
export const tieneLogo = async (userId) => !!(await logoPerfil(userId));

// Una copia propia de una plantilla de serie sigue llevando las imágenes si las llevaba la original
export async function heredarFranjas(userId, origen, nuevoId) {
  const c = await leerCrudo(userId);
  if (c.todas || !c.plantillas.includes(String(origen)) || c.plantillas.includes(String(nuevoId))) return;
  c.plantillas.push(String(nuevoId));
  await guardarCrudo(userId, c);
}

// ---------- Poner las imágenes en el Word ----------
const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
};
const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const NS_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const REL = {
  header: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header',
  footer: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer',
  image: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
};
const CT = {
  header: 'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml',
  footer: 'application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml',
};
const EMU_CM = 360000;
const EMU_TWIP = 635;

const attr = (tag, nombre) => {
  const m = new RegExp(`\\s${nombre.replace(':', '\\:')}="([^"]*)"`).exec(tag);
  return m ? m[1] : null;
};
const leer = (zip, ruta) => zip.file(ruta)?.asText() ?? null;
const relsDe = (ruta) => ruta.replace(/([^/]+)$/, '_rels/$1.rels');

function relaciones(xml) {
  return (xml.match(/<Relationship\b[^>]*>/g) || []).map((t) => ({ id: attr(t, 'Id'), tipo: attr(t, 'Type'), destino: attr(t, 'Target') }));
}
// Ruta de una parte a partir del destino de una relación de word/document.xml
const rutaParte = (destino) => (destino.startsWith('/') ? destino.slice(1) : `word/${destino.replace(/^\.\//, '')}`);

// Declara en la etiqueta raíz los espacios de nombres que faltan
function conEspacios(xml, raiz) {
  return xml.replace(new RegExp(`<${raiz}\\b[^>]*>`), (t) => {
    let n = t;
    for (const [p, uri] of Object.entries(NS)) if (!new RegExp(`\\sxmlns:${p}=`).test(n)) n = n.replace(/\s*(\/?)>$/, ` xmlns:${p}="${uri}"$1>`);
    return n;
  });
}

function asegurarTipo(zip, ext, tipo) {
  let ct = leer(zip, '[Content_Types].xml');
  if (!ct || new RegExp(`<Default\\b[^>]*Extension="${ext}"`, 'i').test(ct)) return;
  ct = ct.replace('</Types>', `<Default Extension="${ext}" ContentType="${tipo}"/></Types>`);
  zip.file('[Content_Types].xml', ct);
}

function dibujo({ rid, cx, cy, id, nombre, ancla }) {
  const grafico = `<a:graphic xmlns:a="${NS_A}"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="${NS_PIC}">`
    + `<pic:nvPicPr><pic:cNvPr id="0" name="${nombre}"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
    + '</pic:pic></a:graphicData></a:graphic>';
  const comun = `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>`;
  const marco = `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${NS_A}" noChangeAspect="1"/></wp:cNvGraphicFramePr>`;
  if (!ancla) return `<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">${comun}<wp:docPr id="${id}" name="${nombre}"/>${marco}${grafico}</wp:inline></w:drawing>`;
  // De borde a borde: flotante, detrás del texto, pegada al borde de arriba o de abajo de la página
  return `<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251650000" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">`
    + '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH>'
    + `<wp:positionV relativeFrom="page"><wp:posOffset>${ancla.y}</wp:posOffset></wp:positionV>`
    + `${comun}<wp:wrapNone/><wp:docPr id="${id}" name="${nombre}"/>${marco}${grafico}</wp:anchor></w:drawing>`;
}

// Párrafo con la imagen. El de una imagen de borde a borde mide 1 pt de alto para no mover el resto.
// «ind»: la sangría del hueco que deja la plantilla para la imagen (si lo hay)
function parrafo(z, d, ind = '') {
  if (z.alinear === 'completa') {
    return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr>'
      + `<w:r><w:rPr><w:sz w:val="2"/></w:rPr>${d}</w:r></w:p>`;
  }
  const jc = { izquierda: 'left', centro: 'center', derecha: 'right' }[z.alinear] || 'center';
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>${ind || '<w:ind w:left="0" w:right="0" w:firstLine="0"/>'}<w:jc w:val="${jc}"/></w:pPr><w:r>${d}</w:r></w:p>`;
}
// Primer párrafo de la cabecera si está vacío (sin texto ni imágenes): es el hueco para la imagen de arriba
const HUECO_CABECERA = /(<w:hdr\b[^>]*>\s*)(<w:p>(?:<w:pPr>((?:(?!<\/w:pPr>)[\s\S])*)<\/w:pPr>)?<\/w:p>|<w:p\/>)/;

// Medidas de la sección (en twips): página y márgenes
function medidas(sect) {
  const pg = /<w:pgSz\b[^>]*>/.exec(sect)?.[0] || '';
  const mar = /<w:pgMar\b[^>]*>/.exec(sect)?.[0] || '';
  const n = (t, a, def) => { const v = Number(attr(t, a)); return Number.isFinite(v) && attr(t, a) != null ? Math.abs(v) : def; };
  return { w: n(pg, 'w:w', 11906), h: n(pg, 'w:h', 16838), izq: n(mar, 'w:left', 1701), dch: n(mar, 'w:right', 1701) };
}

// Pone la imagen de arriba en las cabeceras y la de abajo en los pies del documento (zip de PizZip ya rellenado)
export function ponerFranjas(zip, c) {
  const docXml = leer(zip, 'word/document.xml');
  const docRels = leer(zip, 'word/_rels/document.xml.rels');
  if (!docXml || !docRels || !(c?.sup || c?.inf)) return;
  let documento = docXml;
  let rels = docRels;
  const ajustes = leer(zip, 'word/settings.xml') || '';
  const paresImpares = /<w:evenAndOddHeaders(?![^>]*w:val="(?:0|false|off)")[^>]*\/>/.test(ajustes);

  // Identificadores de imagen libres en todo el documento
  let docPr = 0;
  for (const n of Object.keys(zip.files)) {
    if (!/^word\/[^/]+\.xml$/.test(n)) continue;
    for (const m of leer(zip, n).matchAll(/<wp:docPr\b[^>]*\sid="(\d+)"/g)) docPr = Math.max(docPr, Number(m[1]));
  }

  // Imágenes en word/media
  const media = {};
  for (const zona of ZONAS) {
    const z = c[zona];
    if (!z) continue;
    const ext = z.tipo === 'image/png' ? 'png' : 'jpeg';
    media[zona] = `venia-franja-${zona}.${ext}`;
    zip.file(`word/media/${media[zona]}`, Buffer.from(z.datos, 'base64'));
    asegurarTipo(zip, ext, z.tipo);
  }

  const hechas = new Set();
  const existentes = { header: new Set(), footer: new Set() };
  let nuevas = 0;
  const idsRels = new Set(relaciones(rels).map((r) => r.id));
  const nuevoId = (base) => { let i = 1; while (idsRels.has(`${base}${i}`)) i++; idsRels.add(`${base}${i}`); return `${base}${i}`; };

  function inyectar(ruta, tipo, z, zona, m) {
    if (hechas.has(ruta)) return;
    hechas.add(ruta);
    const raiz = tipo === 'header' ? 'w:hdr' : 'w:ftr';
    let xml = conEspacios(leer(zip, ruta), raiz);
    // Relación de la imagen en esta cabecera o pie
    const rr = relsDe(ruta);
    let relsParte = leer(zip, rr) || `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS_RELS}"></Relationships>`;
    const usados = new Set(relaciones(relsParte).map((r) => r.id));
    let rid = 'rIdVeniaFranja';
    for (let i = 2; usados.has(rid); i++) rid = `rIdVeniaFranja${i}`;
    relsParte = relsParte.replace('</Relationships>', `<Relationship Id="${rid}" Type="${REL.image}" Target="media/${media[zona]}"/></Relationships>`);
    zip.file(rr, relsParte);
    // Tamaño: el ancho elegido sin pasar del hueco entre márgenes (o la página entera) ni de 7 cm de alto
    const util = (z.alinear === 'completa' ? m.w : m.w - m.izq - m.dch) * EMU_TWIP;
    let cx = z.alinear === 'completa' ? util : Math.min(Math.round(z.ancho * EMU_CM), util);
    let cy = Math.round((cx * z.h) / z.w);
    if (z.alinear !== 'completa' && cy > ALTO_MAX_CM * EMU_CM) { cy = ALTO_MAX_CM * EMU_CM; cx = Math.round((cy * z.w) / z.h); }
    const ancla = z.alinear === 'completa' ? { y: zona === 'sup' ? 0 : Math.max(0, m.h * EMU_TWIP - cy) } : null;
    const d = dibujo({ rid, cx, cy, id: ++docPr, nombre: zona === 'sup' ? 'Imagen de cabecera' : 'Imagen de pie', ancla });
    // Arriba: si la cabecera empieza por un párrafo vacío, la imagen ocupa ese hueco (con su sangría); si no,
    // va antes de lo que ya tenga. Abajo: después de lo que tenga el pie.
    const hueco = zona === 'sup' && !ancla ? HUECO_CABECERA.exec(xml) : null;
    if (hueco) {
      const ind = /<w:ind\b[^>]*\/>/.exec(hueco[3] || '')?.[0] || '';
      xml = xml.replace(HUECO_CABECERA, (_, ini) => ini + parrafo(z, d, ind));
    } else {
      const p = parrafo(z, d);
      xml = zona === 'sup' ? xml.replace(/<w:hdr\b[^>]*>/, (t) => t + p) : xml.replace(/<\/w:ftr>\s*$/, `${p}</w:ftr>`);
    }
    zip.file(ruta, xml);
  }

  documento = conEspacios(documento, 'w:document');
  documento = documento.replace(/<w:sectPr\b[^>]*?(?:\/>|>[\s\S]*?<\/w:sectPr>)/g, (sect) => {
    let s = sect.endsWith('/>') ? `${sect.slice(0, -2)}></w:sectPr>` : sect;
    const m = medidas(s);
    const primera = /<w:titlePg(?![^>]*w:val="(?:0|false|off)")[^>]*\/>/.test(s);
    const refs = (s.match(/<w:(?:header|footer)Reference\b[^>]*\/>/g) || []).map((t) => ({
      tipo: t.startsWith('<w:header') ? 'header' : 'footer', clase: attr(t, 'w:type') || 'default', rid: attr(t, 'r:id'),
    }));
    const delDoc = relaciones(rels);
    for (const [zona, tipo] of [['sup', 'header'], ['inf', 'footer']]) {
      const z = c[zona];
      if (!z) continue;
      const clases = ['default', ...(primera ? ['first'] : []), ...(paresImpares ? ['even'] : [])];
      for (const clase of clases) {
        const ref = refs.find((r) => r.tipo === tipo && r.clase === clase);
        if (ref) {
          const destino = delDoc.find((r) => r.id === ref.rid)?.destino;
          if (destino && zip.file(rutaParte(destino))) inyectar(rutaParte(destino), tipo, z, zona, m);
          existentes[tipo].add(clase);
          continue;
        }
        // Sin cabecera (o pie) de esta clase: si una sección anterior la tiene, esta la hereda; si no, se crea
        if (existentes[tipo].has(clase)) continue;
        const nombre = `${tipo}Venia${++nuevas}.xml`;
        const raiz = tipo === 'header' ? 'w:hdr' : 'w:ftr';
        zip.file(`word/${nombre}`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<${raiz} xmlns:w="${NS.w}" xmlns:r="${NS.r}" xmlns:wp="${NS.wp}"><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p></${raiz}>`);
        const ct = leer(zip, '[Content_Types].xml');
        if (ct) zip.file('[Content_Types].xml', ct.replace('</Types>', `<Override PartName="/word/${nombre}" ContentType="${CT[tipo]}"/></Types>`));
        const rid = nuevoId('rIdVeniaParte');
        rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="${REL[tipo]}" Target="${nombre}"/></Relationships>`);
        // Las referencias van al principio de <w:sectPr>
        s = s.replace(/^<w:sectPr\b[^>]*>/, (t) => `${t}<w:${tipo}Reference w:type="${clase}" r:id="${rid}"/>`);
        existentes[tipo].add(clase);
        inyectar(`word/${nombre}`, tipo, z, zona, m);
      }
    }
    return s;
  });
  zip.file('word/document.xml', documento);
  zip.file('word/_rels/document.xml.rels', rels);
}
