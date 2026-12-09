// Visor y editor de plantillas Word (.docx) en el navegador.
// Pinta el documento como una hoja (vista continua, sin cortes de página) con sus fuentes, tamaños, sangrías,
// tabulaciones, tablas e imágenes. En modo edición se puede cambiar el texto, la negrita, la cursiva, el
// subrayado y la alineación, y añadir, agrandar o quitar imágenes.
// Al guardar solo se rehacen los párrafos que se han tocado: el resto del XML se conserva tal cual, así que
// los marcadores, las tablas, los estilos, la cabecera y el pie no se estropean.

const JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const REL_IMAGEN = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const EMU_PX = 9525; // 914400 EMU por pulgada, 96 px por pulgada
const TW_PX = 15; // 1440 twips por pulgada

let cargaZip = null;
function cargarJSZip() {
  if (!cargaZip) {
    cargaZip = new Promise((ok, mal) => {
      if (window.JSZip) return ok(window.JSZip);
      const s = document.createElement('script');
      s.src = JSZIP_URL;
      s.onload = () => ok(window.JSZip);
      s.onerror = () => { cargaZip = null; mal(new Error('No se pudo cargar el visor. Comprueba la conexión.')); };
      document.head.append(s);
    });
  }
  return cargaZip;
}

// ---------- Utilidades XML ----------
const hijos = (el, n) => (el ? [...el.children].filter((c) => c.nodeName === n) : []);
const hijo = (el, n) => { if (el) for (const c of el.children) if (c.nodeName === n) return c; return null; };
const val = (el, a = 'val') => el?.getAttribute(`w:${a}`) ?? null;
const activo = (el) => !!el && !['0', 'false', 'off'].includes(val(el) ?? '');
const num = (v, d = 0) => { const n = Number(v); return v != null && Number.isFinite(n) ? n : d; };
const px = (tw) => num(tw) / TW_PX;
const r1 = (v) => Math.round(v * 10) / 10;

function parsear(texto) {
  const d = new DOMParser().parseFromString(texto, 'application/xml');
  if (d.getElementsByTagName('parsererror').length) throw new Error('El documento Word está dañado y no se puede abrir');
  return d;
}
function serializar(d) {
  const s = new XMLSerializer().serializeToString(d);
  return s.startsWith('<?xml') ? s : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${s}`;
}
function resolverRuta(parte, destino) {
  if (destino.startsWith('/')) return destino.slice(1);
  const trozos = parte.split('/').slice(0, -1);
  for (const t of destino.split('/')) {
    if (t === '..') trozos.pop();
    else if (t && t !== '.') trozos.push(t);
  }
  return trozos.join('/');
}
const rutaRels = (parte) => { const i = parte.lastIndexOf('/'); return `${parte.slice(0, i + 1)}_rels/${parte.slice(i + 1)}.rels`; };
async function leerRels(zip, parte) {
  const f = zip.file(rutaRels(parte));
  const mapa = new Map();
  if (!f) return { doc: null, mapa };
  const doc = parsear(await f.async('string'));
  for (const r of doc.getElementsByTagName('Relationship')) {
    mapa.set(r.getAttribute('Id'), { tipo: r.getAttribute('Type') || '', ruta: r.getAttribute('TargetMode') === 'External' ? null : resolverRuta(parte, r.getAttribute('Target') || '') });
  }
  return { doc, mapa };
}
const relPorTipo = (rels, fin) => [...rels.mapa.values()].find((r) => r.tipo.endsWith(fin))?.ruta || null;

// ---------- Propiedades de párrafo y de texto ----------
function unirTabs(antes, tabs) {
  const lista = (antes || []).filter((t) => !hijos(tabs, 'w:tab').some((n) => num(val(n, 'pos')) === t.pos));
  for (const n of hijos(tabs, 'w:tab')) {
    if (val(n) === 'clear') continue;
    lista.push({ pos: px(val(n, 'pos')), tipo: val(n) || 'left', relleno: val(n, 'leader') || 'none', tw: num(val(n, 'pos')) });
  }
  return lista.sort((a, b) => a.pos - b.pos);
}
function leerP(pPr, o) {
  if (!pPr) return o;
  const jc = hijo(pPr, 'w:jc');
  if (jc) o.jc = val(jc);
  const sp = hijo(pPr, 'w:spacing');
  if (sp) for (const k of ['before', 'after', 'line', 'lineRule']) { const v = val(sp, k); if (v != null) o[k] = v; }
  const ind = hijo(pPr, 'w:ind');
  if (ind) {
    const izq = val(ind, 'left') ?? val(ind, 'start');
    const dch = val(ind, 'right') ?? val(ind, 'end');
    if (izq != null) o.izq = num(izq);
    if (dch != null) o.dch = num(dch);
    if (val(ind, 'hanging') != null) { o.colgante = num(val(ind, 'hanging')); o.primera = 0; }
    if (val(ind, 'firstLine') != null) { o.primera = num(val(ind, 'firstLine')); o.colgante = 0; }
  }
  const tabs = hijo(pPr, 'w:tabs');
  if (tabs) o.tabs = unirTabs(o.tabs, tabs);
  const numPr = hijo(pPr, 'w:numPr');
  if (numPr) {
    const id = val(hijo(numPr, 'w:numId'));
    if (id != null) o.numId = id;
    const nivel = val(hijo(numPr, 'w:ilvl'));
    if (nivel != null) o.ilvl = nivel;
  }
  const salto = hijo(pPr, 'w:pageBreakBefore');
  if (salto) o.saltoAntes = activo(salto);
  const shd = hijo(pPr, 'w:shd');
  if (shd && /^[0-9a-f]{6}$/i.test(val(shd, 'fill') || '')) o.fondo = `#${val(shd, 'fill')}`;
  return o;
}
function leerR(rPr, o, tema) {
  if (!rPr) return o;
  for (const [t, k] of [['w:b', 'b'], ['w:i', 'i'], ['w:strike', 's'], ['w:dstrike', 's'], ['w:caps', 'caps'], ['w:smallCaps', 'versalitas'], ['w:vanish', 'oculto']]) {
    const e = hijo(rPr, t);
    if (e) o[k] = activo(e);
  }
  const u = hijo(rPr, 'w:u');
  if (u) o.u = (val(u) || 'single') !== 'none';
  const sz = hijo(rPr, 'w:sz');
  if (sz && num(val(sz))) o.sz = num(val(sz));
  const f = hijo(rPr, 'w:rFonts');
  if (f) {
    const v = val(f, 'ascii') || val(f, 'hAnsi');
    const t = val(f, 'asciiTheme') || val(f, 'hAnsiTheme');
    if (v) o.fuente = v;
    else if (t) o.fuente = t.startsWith('major') ? tema.mayor : tema.menor;
  }
  const c = hijo(rPr, 'w:color');
  if (c) { const v = val(c); if (/^[0-9a-f]{6}$/i.test(v || '')) o.color = `#${v}`; else if (v === 'auto') delete o.color; }
  const hl = hijo(rPr, 'w:highlight');
  if (hl) o.resalte = val(hl);
  const va = hijo(rPr, 'w:vertAlign');
  if (va) o.vert = val(va);
  const esp = hijo(rPr, 'w:spacing');
  if (esp) o.espacio = num(val(esp));
  return o;
}
const banderas = (r) => ({ b: !!r.b, i: !!r.i, u: !!r.u, s: !!r.s });

class Estilos {
  constructor(xml, tema) {
    this.tema = tema;
    this.por = new Map();
    this.cache = new Map();
    this.parrafoDef = null;
    if (!xml) return;
    const dd = xml.getElementsByTagName('w:docDefaults')[0];
    this.rDef = hijo(hijo(dd, 'w:rPrDefault'), 'w:rPr');
    this.pDef = hijo(hijo(dd, 'w:pPrDefault'), 'w:pPr');
    for (const s of xml.getElementsByTagName('w:style')) {
      const id = s.getAttribute('w:styleId');
      if (!id) continue;
      this.por.set(id, s);
      if (s.getAttribute('w:type') === 'paragraph' && ['1', 'true', 'on'].includes(s.getAttribute('w:default'))) this.parrafoDef = id;
    }
  }
  cadena(id) {
    const out = [];
    const vistos = new Set();
    let s = this.por.get(id);
    while (s && !vistos.has(s) && out.length < 20) {
      vistos.add(s);
      out.unshift(s);
      s = this.por.get(val(hijo(s, 'w:basedOn')));
    }
    return out;
  }
  // Propiedades heredadas de un estilo de párrafo (y del estilo de la tabla, dentro de una celda)
  deParrafo(id, tabla = null) {
    const k = `${id || ''}|${tabla || ''}`;
    if (!this.cache.has(k)) {
      const p = leerP(this.pDef, { sz: 20 });
      const r = leerR(this.rDef, { sz: 20, fuente: this.tema.menor }, this.tema);
      if (tabla) for (const s of this.cadena(tabla)) { leerP(hijo(s, 'w:pPr'), p); leerR(hijo(s, 'w:rPr'), r, this.tema); }
      for (const s of this.cadena(this.por.has(id) ? id : this.parrafoDef)) { leerP(hijo(s, 'w:pPr'), p); leerR(hijo(s, 'w:rPr'), r, this.tema); }
      this.cache.set(k, { p, r });
    }
    return this.cache.get(k);
  }
  deCaracter(id, base) {
    const r = { ...base };
    for (const s of this.cadena(id)) leerR(hijo(s, 'w:rPr'), r, this.tema);
    return r;
  }
  bordesTabla(id) {
    return this.cadena(id).some((s) => tieneBordes(hijo(hijo(s, 'w:tblPr'), 'w:tblBorders')));
  }
}
const tieneBordes = (b) => !!b && [...b.children].some((c) => !['none', 'nil'].includes(val(c) || 'none'));

// ---------- Numeración (listas) ----------
const ROMANOS = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
function formatearNumero(n, fmt) {
  if (fmt === 'none') return '';
  if (fmt === 'lowerLetter' || fmt === 'upperLetter') {
    const l = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.floor((n - 1) / 26) + 1);
    return fmt === 'upperLetter' ? l.toUpperCase() : l;
  }
  if (fmt === 'lowerRoman' || fmt === 'upperRoman') {
    let s = '';
    let v = n;
    for (const [k, r] of ROMANOS) while (v >= k) { s += r; v -= k; }
    return fmt === 'upperRoman' ? s.toUpperCase() : s;
  }
  if (fmt === 'decimalZero') return String(n).padStart(2, '0');
  return String(n);
}
const VINETAS = { '': '•', '': '▪', '': '➢', '': '✓', '': '❖', o: '◦', '': '◦', '-': '–' };
class Numeracion {
  constructor(xml) {
    this.abs = new Map();
    this.nums = new Map();
    this.cuentas = new Map();
    if (!xml) return;
    for (const a of xml.getElementsByTagName('w:abstractNum')) this.abs.set(a.getAttribute('w:abstractNumId'), a);
    for (const n of xml.getElementsByTagName('w:num')) this.nums.set(n.getAttribute('w:numId'), n);
  }
  nivel(numId, ilvl) {
    const n = this.nums.get(numId);
    if (!n) return null;
    for (const o of hijos(n, 'w:lvlOverride')) if (o.getAttribute('w:ilvl') === String(ilvl) && hijo(o, 'w:lvl')) return hijo(o, 'w:lvl');
    const a = this.abs.get(val(hijo(n, 'w:abstractNumId')));
    return hijos(a, 'w:lvl').find((l) => l.getAttribute('w:ilvl') === String(ilvl)) || null;
  }
  siguiente(numId, ilvl) {
    if (!numId || numId === '0') return null;
    const nivel = Number(ilvl) || 0;
    const lvl = this.nivel(numId, nivel);
    if (!lvl) return null;
    const c = this.cuentas.get(numId) || [];
    c[nivel] = c[nivel] == null ? num(val(hijo(lvl, 'w:start')), 1) : c[nivel] + 1;
    for (let k = nivel + 1; k < 9; k++) c[k] = null;
    this.cuentas.set(numId, c);
    const fmt = val(hijo(lvl, 'w:numFmt')) || 'decimal';
    const plantilla = val(hijo(lvl, 'w:lvlText')) ?? '';
    const texto = fmt === 'bullet'
      ? (VINETAS[plantilla] || (plantilla.charCodeAt(0) >= 0xf000 ? '•' : plantilla))
      : plantilla.replace(/%(\d)/g, (_, d) => {
        const i = Number(d) - 1;
        const l = this.nivel(numId, i);
        return formatearNumero(c[i] ?? num(val(hijo(l, 'w:start')), 1), val(hijo(l, 'w:numFmt')) || 'decimal');
      });
    return { texto, lvl, sufijo: val(hijo(lvl, 'w:suff')) || 'tab' };
  }
}

// ---------- CSS a partir de las propiedades ----------
const SERIF = /times|georgia|garamond|cambria|book|roman|serif|palatino|baskerville|century/i;
const RESALTES = { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff' };
function cssFuente(f) {
  const limpia = String(f || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim();
  const generica = SERIF.test(limpia) ? 'serif' : 'sans-serif';
  return limpia ? `"${limpia}", ${generica}` : generica;
}
function cssTexto(r) {
  const c = [`font-family:${cssFuente(r.fuente)}`];
  let tam = (r.sz || 20) / 2;
  if (r.vert === 'superscript' || r.vert === 'subscript') {
    tam *= 0.65;
    c.push(`vertical-align:${r.vert === 'superscript' ? 'super' : 'sub'}`);
  }
  c.push(`font-size:${tam}pt`);
  if (r.color) c.push(`color:${r.color}`);
  if (r.caps) c.push('text-transform:uppercase');
  if (r.versalitas) c.push('font-variant:small-caps');
  if (r.resalte && RESALTES[r.resalte]) c.push(`background-color:${RESALTES[r.resalte]}`);
  if (r.espacio) c.push(`letter-spacing:${r.espacio / 20}pt`);
  if (r.oculto) c.push('opacity:.45');
  return c.join(';');
}
const JC_CSS = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify', justify: 'justify' };
const CSS_JC = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', justify: 'both' };
function cssParrafo(p, marca) {
  const c = [`text-align:${JC_CSS[p.jc] || 'left'}`];
  c.push(`padding-top:${px(p.before)}px`, `padding-bottom:${px(p.after)}px`);
  if (p.izq) c.push(`margin-left:${px(p.izq)}px`);
  if (p.dch) c.push(`margin-right:${px(p.dch)}px`);
  if (p.primera) c.push(`text-indent:${px(p.primera)}px`);
  else if (p.colgante) c.push(`text-indent:${-px(p.colgante)}px`);
  const linea = num(p.line, 240);
  if (!p.lineRule || p.lineRule === 'auto') c.push(`line-height:${((linea / 240) * 1.15).toFixed(3)}`);
  else c.push(`line-height:${linea / 20}pt`);
  if (p.fondo) c.push(`background-color:${p.fondo}`);
  c.push(`font-family:${cssFuente(marca.fuente)}`, `font-size:${(marca.sz || 20) / 2}pt`);
  if (marca.color) c.push(`color:${marca.color}`);
  return c.join(';');
}
const alineacionDe = (el) => CSS_JC[el.style.textAlign] || 'left';

// Orden de los hijos de <w:rPr> y de <w:pPr> según el esquema de Word (si no, Word da el archivo por dañado)
const ORDEN_RPR = ['w:rStyle', 'w:rFonts', 'w:b', 'w:bCs', 'w:i', 'w:iCs', 'w:caps', 'w:smallCaps', 'w:strike', 'w:dstrike', 'w:outline', 'w:shadow', 'w:emboss', 'w:imprint', 'w:noProof', 'w:snapToGrid', 'w:vanish', 'w:webHidden', 'w:color', 'w:spacing', 'w:w', 'w:kern', 'w:position', 'w:sz', 'w:szCs', 'w:highlight', 'w:u', 'w:effect', 'w:bdr', 'w:shd', 'w:fitText', 'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath'];
const TRAS_JC = ['w:textDirection', 'w:textAlignment', 'w:textboxTightWrap', 'w:outlineLvl', 'w:divId', 'w:cnfStyle', 'w:rPr', 'w:sectPr', 'w:pPrChange'];
function ponerEnOrden(padre, el, orden) {
  const i = orden.indexOf(el.nodeName);
  const despues = [...padre.children].find((c) => orden.indexOf(c.nodeName) > i || (orden.indexOf(c.nodeName) === -1 && c.nodeName.endsWith('Change')));
  padre.insertBefore(el, despues || null);
}

// Párrafos que llevan campos, enlaces, controles de contenido o cambios: se ven pero no se editan aquí
const EN_PARRAFO_SIMPLE = new Set(['w:pPr', 'w:r', 'w:proofErr', 'w:bookmarkStart', 'w:bookmarkEnd', 'w:permStart', 'w:permEnd', 'w:commentRangeStart', 'w:commentRangeEnd']);
function esComplejo(p) {
  for (const c of p.children) {
    if (!EN_PARRAFO_SIMPLE.has(c.nodeName)) return true;
    if (c.nodeName === 'w:r' && (hijo(c, 'w:fldChar') || hijo(c, 'w:instrText') || hijo(c, 'w:delText'))) return true;
  }
  return false;
}

// =====================================================================================================
// abrirDocx(bytes, opciones) → controlador del visor/editor
//   opciones.contenedor     elemento donde se pinta la hoja
//   opciones.editable       true para editar
//   opciones.membrete       { logo, membrete_nombre, membrete_sub, pie_lineas, hay_logo } para ver el membrete real
//   opciones.alCambiar()    se llama al cambiar algo
//   opciones.alImagen(info) se llama al seleccionar una imagen ({ ancho, max }) o al deseleccionarla (null)
// =====================================================================================================
export async function abrirDocx(bytes, opciones = {}) {
  const JSZip = await cargarJSZip();
  let zip;
  try { zip = await JSZip.loadAsync(bytes); } catch { throw new Error('El archivo no es un documento Word (.docx) válido'); }
  const { contenedor, membrete = null, franjas = null } = opciones;

  // Partes del paquete
  const raiz = await leerRels(zip, '_rels/.rels');
  const parteDoc = relPorTipo(raiz, '/officeDocument') || 'word/document.xml';
  if (!zip.file(parteDoc)) throw new Error('El archivo no es un documento Word (.docx) válido');
  const xd = parsear(await zip.file(parteDoc).async('string'));
  const relsDoc = await leerRels(zip, parteDoc);
  const leerParte = async (ruta) => (ruta && zip.file(ruta) ? parsear(await zip.file(ruta).async('string')) : null);
  const [xEstilos, xNumeracion, xAjustes, xTema] = await Promise.all(['/styles', '/numbering', '/settings', '/theme'].map((t) => leerParte(relPorTipo(relsDoc, t))));
  const tema = { menor: 'Calibri', mayor: 'Calibri Light' };
  if (xTema) {
    const latin = (n) => xTema.getElementsByTagName(n)[0]?.getElementsByTagName('a:latin')[0]?.getAttribute('typeface');
    tema.menor = latin('a:minorFont') || tema.menor;
    tema.mayor = latin('a:majorFont') || tema.mayor;
  }
  const E = new Estilos(xEstilos, tema);
  const N = new Numeracion(xNumeracion);
  const tabDefecto = px(val(xAjustes?.getElementsByTagName('w:defaultTabStop')[0]) ?? 708) || 47.2;

  const cuerpoXml = xd.getElementsByTagName('w:body')[0];
  // Solo se edita el formato habitual de Word (prefijo «w» del espacio de nombres transicional)
  const editable = !!opciones.editable && xd.documentElement.namespaceURI === W && xd.documentElement.prefix === 'w' && !!cuerpoXml;
  if (!cuerpoXml) throw new Error('El documento Word está vacío o dañado');

  // ---------- Estado ----------
  const bloques = []; // { xml, tipo: 'p'|'tabla'|'celda'|'fijo', ... }
  const runs = []; // { rPr, ef: {b,i,u,s}, her: {b,i,u,s} }
  const objetos = []; // { xml (run con una imagen u otro objeto), ancho, ratio }
  const nuevas = new Map(); // id → { blob, ext, ratio }
  const tabsDe = new WeakMap(); // párrafo → tabulaciones
  const urls = [];
  const cargas = [];
  let sucio = false;
  let imgSel = null;
  let ultimoRango = null;
  let escala = 1;
  let docPrSiguiente = 0;

  // ---------- Pintar ----------
  const h = (tag, cls, css) => { const e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; return e; };

  function pintarImagen(ruta, ancho, alto, destino, k) {
    const img = h('img', 'dx-img');
    img.alt = '';
    img.draggable = false;
    img.style.width = `${ancho}px`;
    img.style.aspectRatio = `${ancho} / ${alto || ancho}`;
    img.dataset.ratio = String((alto || ancho) / (ancho || 1));
    if (k != null) img.dataset.o = k;
    const f = ruta && zip.file(ruta);
    if (f && /\.(png|jpe?g|gif|bmp|webp|svg)$/i.test(ruta)) {
      cargas.push(f.async('blob').then((b) => {
        const tipo = /\.svg$/i.test(ruta) ? 'image/svg+xml' : b.type;
        const u = URL.createObjectURL(tipo === b.type ? b : new Blob([b], { type: tipo }));
        urls.push(u);
        if (!img.dataset.membrete) img.src = u;
      }).catch(() => {}));
    } else img.classList.add('dx-img-rota');
    destino.append(img);
    return img;
  }

  function objeto(run, c, destino, ctx) {
    const clon = run.cloneNode(false);
    const rPr = hijo(run, 'w:rPr');
    if (rPr) clon.append(rPr.cloneNode(true));
    clon.append(c.cloneNode(true));
    const blip = c.getElementsByTagName('a:blip')[0];
    const ext = c.getElementsByTagName('wp:extent')[0];
    if (blip && ext) {
      const ancho = num(ext.getAttribute('cx')) / EMU_PX;
      const alto = num(ext.getAttribute('cy')) / EMU_PX;
      const id = blip.getAttribute('r:embed') || blip.getAttribute('r:link');
      const anc = c.getElementsByTagName('wp:anchor')[0];
      const k = objetos.push({ xml: clon, ancho, ratio: alto / (ancho || 1), libre: !!anc }) - 1;
      const img = pintarImagen(ctx.rels.mapa.get(id)?.ruta, ancho, alto, destino, k);
      if (anc) {
        // Imagen flotante: se guarda cómo la coloca Word y se sitúa en la hoja al maquetar (situarLibres)
        img.dataset.libre = '1';
        img.dataset.pendiente = '1';
        for (const [eje, d] of [['positionH', 'h'], ['positionV', 'v']]) {
          const pos = hijo(anc, `wp:${eje}`);
          img.dataset[`${d}rel`] = pos?.getAttribute('relativeFrom') || (d === 'h' ? 'column' : 'paragraph');
          const off = hijo(pos, 'wp:posOffset');
          if (off) img.dataset[`${d}off`] = String(num(off.textContent) / EMU_PX);
          else img.dataset[`${d}align`] = hijo(pos, 'wp:align')?.textContent || (d === 'h' ? 'left' : 'top');
        }
        if (anc.getAttribute('behindDoc') === '1') img.classList.add('dx-detras');
      }
      return;
    }
    const k = objetos.push({ xml: clon }) - 1;
    const chip = h('span', 'dx-obj');
    chip.dataset.o = k;
    chip.contentEditable = 'false';
    const n = c.nodeName;
    chip.textContent = n === 'w:sym' ? String.fromCharCode(parseInt(val(c, 'char') || '2022', 16) & 0xff || 0x2022)
      : n.endsWith('noteReference') ? '*'
        : n === 'w:commentReference' ? '' : '▣';
    if (n === 'w:pict' || n === 'mc:AlternateContent' || n === 'w:object') chip.title = 'Objeto de Word (se conserva tal cual)';
    destino.append(chip);
  }

  function pintarRun(run, destino, base, ctx, o) {
    const rPr = hijo(run, 'w:rPr');
    const estiloC = val(hijo(rPr, 'w:rStyle'));
    const her = estiloC ? E.deCaracter(estiloC, base.r) : base.r;
    const ef = leerR(rPr, { ...her }, tema);
    const span = h('span', '', cssTexto(ef));
    const k = runs.push({ rPr, ef: banderas(ef), her: banderas(her), sz: ef.sz, fuente: ef.fuente }) - 1;
    span.dataset.r = k;
    if (o && o.rPrimero == null) o.rPrimero = k;
    let dentro = span;
    for (const f of ['b', 'i', 'u', 's']) if (ef[f]) { const t = document.createElement(f); dentro.append(t); dentro = t; }
    for (const c of run.children) {
      switch (c.nodeName) {
        case 'w:t': if (c.textContent) dentro.append(c.textContent); break;
        case 'w:tab': case 'w:ptab': dentro.append(tab()); break;
        case 'w:br': dentro.append(val(c, 'type') === 'page' ? salto() : h('br')); break;
        case 'w:cr': dentro.append(h('br')); break;
        case 'w:noBreakHyphen': dentro.append('‑'); break;
        case 'w:softHyphen': dentro.append('­'); break;
        case 'w:rPr': case 'w:lastRenderedPageBreak': case 'w:annotationRef': case 'w:instrText': case 'w:fldChar': case 'w:delText': break;
        default: objeto(run, c, dentro, ctx);
      }
    }
    destino.append(span);
  }
  function tab() {
    const t = h('span', 'dx-tab');
    t.contentEditable = 'false';
    t.textContent = '\t';
    return t;
  }
  function salto() {
    const s = h('span', 'dx-salto');
    s.contentEditable = 'false';
    s.dataset.salto = '1';
    s.title = 'Salto de página';
    return s;
  }
  const ultimoNodo = (el) => { let n = el.lastChild; while (n && n.nodeType === 1 && n.lastChild && !n.classList?.contains('dx-tab')) n = n.lastChild; return n; };
  // ¿Ocupa sitio en la línea? (las imágenes libres no: un párrafo con solo una de ellas necesita su <br>)
  const tieneContenido = (el) => [...el.childNodes].some((n) => !(n.nodeType === 1 && (n.classList.contains('dx-num') || n.dataset.libre)) && (n.textContent || (n.nodeType === 1 && n.querySelector?.('img:not([data-libre]),br,.dx-obj,.dx-salto')) || n.nodeName === 'IMG' || n.nodeName === 'BR'));

  function pintarParrafo(pXml, destino, ctx) {
    const pPr = hijo(pXml, 'w:pPr');
    const estilo = val(hijo(pPr, 'w:pStyle'));
    const base = E.deParrafo(estilo, ctx.tablaEstilo);
    const ef = { ...base.p };
    const numPr = hijo(pPr, 'w:numPr');
    const numId = val(hijo(numPr, 'w:numId')) ?? ef.numId;
    const numero = numId ? N.siguiente(numId, val(hijo(numPr, 'w:ilvl')) ?? ef.ilvl) : null;
    if (numero) leerP(hijo(numero.lvl, 'w:pPr'), ef);
    leerP(pPr, ef);
    const marca = leerR(hijo(pPr, 'w:rPr'), { ...base.r }, tema);
    const el = h('p', 'dx-p', cssParrafo(ef, marca));
    if (ef.saltoAntes) el.classList.add('dx-salto-antes');
    const o = { xml: pXml, tipo: 'p', pPr, estilo, rPrimero: null, her: banderas(base.r), jc: CSS_JC[JC_CSS[ef.jc] || 'left'] };
    el.dataset.x = bloques.push(o) - 1;
    tabsDe.set(el, ef.tabs || []);
    if (numero?.texto) {
      const n = h('span', 'dx-num', cssTexto(leerR(hijo(numero.lvl, 'w:rPr'), { ...marca }, tema)));
      n.contentEditable = 'false';
      n.textContent = numero.texto + (numero.sufijo === 'space' ? ' ' : '');
      if (numero.sufijo === 'tab' && ef.colgante) n.style.minWidth = `${px(ef.colgante)}px`;
      el.append(n);
    }
    if (esComplejo(pXml)) {
      o.bloqueado = true;
      // Solo el texto visible: sin códigos de campo ni texto borrado
      const campos = []; // pila de campos abiertos: 'codigo' hasta «separate», luego 'resultado'
      const borrado = (n) => { for (let a = n.parentNode; a && a !== pXml; a = a.parentNode) if (a.nodeName === 'w:del' || a.nodeName === 'w:moveFrom') return true; return false; };
      for (const run of pXml.getElementsByTagName('w:r')) {
        if (borrado(run)) continue;
        const fc = hijo(run, 'w:fldChar');
        if (fc) {
          const t = val(fc, 'fldCharType');
          if (t === 'begin') campos.push('codigo');
          else if (t === 'separate' && campos.length) campos[campos.length - 1] = 'resultado';
          else if (t === 'end') campos.pop();
          continue;
        }
        if (campos.includes('codigo') || hijo(run, 'w:instrText')) continue;
        pintarRun(run, el, base, ctx, null);
      }
      if (ctx.editable) {
        el.contentEditable = 'false';
        el.classList.add('dx-bloqueado');
        el.title = 'Este párrafo tiene campos o enlaces de Word: cámbialo en Word';
      }
    } else {
      for (const c of pXml.children) if (c.nodeName === 'w:r') pintarRun(c, el, base, ctx, o);
    }
    // Como en Word, la altura de la línea la marca la letra más grande del párrafo (no la marca de párrafo)
    const conTexto = [...el.querySelectorAll('span[data-r]')].filter((sp) => sp.textContent).map((sp) => runs[sp.dataset.r]);
    if (conTexto.length) {
      el.style.fontSize = `${Math.max(...conTexto.map((r) => r.sz || 20)) / 2}pt`;
      el.style.fontFamily = cssFuente(conTexto[0].fuente);
    }
    if (!tieneContenido(el) || ultimoNodo(el)?.nodeName === 'BR') el.append(h('br'));
    destino.append(el);
    return el;
  }

  function pintarTabla(t, destino, ctx) {
    const o = { xml: t, tipo: 'tabla' };
    const tabla = h('table', 'dx-tabla');
    tabla.dataset.x = bloques.push(o) - 1;
    if (ctx.editable) tabla.contentEditable = 'false';
    const tblPr = hijo(t, 'w:tblPr');
    const estiloT = val(hijo(tblPr, 'w:tblStyle'));
    if (tieneBordes(hijo(tblPr, 'w:tblBorders')) || (estiloT && E.bordesTabla(estiloT))) tabla.classList.add('dx-bordes');
    const jc = val(hijo(tblPr, 'w:jc'));
    if (jc === 'center') tabla.style.margin = '0 auto';
    else if (jc === 'right' || jc === 'end') tabla.style.marginLeft = 'auto';
    const sangria = hijo(tblPr, 'w:tblInd');
    if (sangria && val(sangria, 'type') !== 'pct') tabla.style.marginLeft = `${px(val(sangria, 'w'))}px`;
    const cols = hijos(hijo(t, 'w:tblGrid'), 'w:gridCol').map((g) => px(val(g, 'w')));
    if (cols.length && cols.every((c) => c > 0)) {
      const cg = h('colgroup');
      for (const w of cols) { const c = h('col'); c.style.width = `${w}px`; cg.append(c); }
      tabla.append(cg);
      tabla.style.width = `${cols.reduce((a, b) => a + b, 0)}px`;
    }
    const tctx = { ...ctx, tablaEstilo: estiloT };
    const cuerpoT = h('tbody');
    for (const tr of hijos(t, 'w:tr')) {
      const fila = h('tr');
      for (const tc of hijos(tr, 'w:tc')) {
        const tcPr = hijo(tc, 'w:tcPr');
        const td = h('td');
        const span = num(val(hijo(tcPr, 'w:gridSpan')), 1);
        if (span > 1) td.colSpan = span;
        const vm = hijo(tcPr, 'w:vMerge');
        if (vm && val(vm) !== 'restart') td.classList.add('dx-vcont');
        const shd = hijo(tcPr, 'w:shd');
        if (/^[0-9a-f]{6}$/i.test(val(shd, 'fill') || '')) td.style.backgroundColor = `#${val(shd, 'fill')}`;
        const va = val(hijo(tcPr, 'w:vAlign'));
        if (va === 'center' || va === 'bottom') td.style.verticalAlign = va === 'center' ? 'middle' : 'bottom';
        const celda = h('div', 'dx-celda');
        celda.dataset.columna = '1';
        celda.dataset.c = bloques.push({ xml: tc, tipo: 'celda' }) - 1;
        if (ctx.editable) { celda.contentEditable = 'true'; celda.spellcheck = true; }
        pintarBloques(tc, celda, tctx);
        td.append(celda);
        fila.append(td);
      }
      cuerpoT.append(fila);
    }
    tabla.append(cuerpoT);
    destino.append(tabla);
  }

  function pintarBloques(xmlPadre, destino, ctx) {
    for (const c of xmlPadre.children) {
      const n = c.nodeName;
      if (n === 'w:p') pintarParrafo(c, destino, ctx);
      else if (n === 'w:tbl') pintarTabla(c, destino, ctx);
      else if (n === 'w:sectPr' || n === 'w:tcPr') continue;
      else {
        // Controles de contenido y demás: se ven (si tienen texto) y se conservan tal cual
        const d = h('div', 'dx-fijo');
        d.dataset.x = bloques.push({ xml: c, tipo: 'fijo' }) - 1;
        d.dataset.fijo = '1';
        if (ctx.editable) d.contentEditable = 'false';
        const dentro = hijo(c, 'w:sdtContent');
        if (dentro) pintarBloques(dentro, d, { ...ctx, editable: false });
        else d.hidden = true;
        destino.append(d);
      }
    }
  }

  // Membrete: en las plantillas con membrete, la cabecera y el pie se ven como saldrán (logo y datos del abogado)
  function aplicarMembrete(zona) {
    if (!membrete) return;
    const ps = [...zona.querySelectorAll('p.dx-p')];
    const marca = (p) => /^\{([#^/])([\w.]+)\}$/.exec(p.textContent.trim());
    let i = 0;
    while (i < ps.length) {
      const m = marca(ps[i]);
      if (!m || m[1] === '/') { i++; continue; }
      const fin = ps.findIndex((p, j) => j > i && marca(p)?.[1] === '/' && marca(p)[2] === m[2]);
      if (fin < 0) { i++; continue; }
      const dentro = ps.slice(i + 1, fin);
      const v = membrete[m[2]];
      if (Array.isArray(v) && m[1] === '#') {
        for (const linea of v) for (const p of dentro) {
          const c = p.cloneNode(true);
          for (const n of textos(c)) n.data = n.data.replace('{.}', linea);
          fin < ps.length && ps[fin].before(c);
        }
        dentro.forEach((p) => p.remove());
      } else if ((m[1] === '#') !== !!v) dentro.forEach((p) => p.remove());
      ps[i].remove();
      ps[fin].remove();
      i = fin + 1;
    }
    for (const n of textos(zona)) n.data = n.data.replace(/\{(\w+)\}/g, (t, k) => (typeof membrete[k] === 'string' ? membrete[k] : t));
    const logo = zona.querySelector('img.dx-img');
    if (logo && membrete.logo) {
      logo.classList.remove('dx-img-rota');
      logo.style.aspectRatio = '';
      logo.style.width = '';
      logo.style.maxWidth = `${(8 / 2.54) * 96}px`;
      logo.style.maxHeight = `${(2.4 / 2.54) * 96}px`;
      logo.dataset.membrete = '1';
      logo.src = membrete.logo;
    }
  }
  const textos = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const out = []; while (w.nextNode()) out.push(w.currentNode); return out; };

  // Imágenes de cabecera y pie del abogado (se ponen al generar el documento; aquí solo se ven).
  // franjas = { sup, inf }: { src, alinear: izquierda|centro|derecha|completa, ancho (cm), w, h }
  function pintarFranjas() {
    if (!franjas) return;
    for (const [zona, destino] of [['sup', cab], ['inf', pie]]) {
      const f = franjas[zona];
      if (!f?.src) continue;
      // La plantilla ya trae el logo del despacho (copias antiguas con membrete): no se repite
      if (f.omitirSiLogo && destino.querySelector('img[data-membrete]')) continue;
      const img = new Image();
      img.src = f.src;
      img.alt = '';
      img.draggable = false;
      img.className = 'dx-franja';
      img.dataset.franja = zona;
      const ratio = (Number(f.h) || 1) / (Number(f.w) || 1);
      if (f.alinear === 'completa') {
        // De borde a borde de la página, pegada arriba o abajo y detrás del texto
        img.classList.add('dx-franja-completa', zona === 'sup' ? 'dx-franja-arriba' : 'dx-franja-abajo');
        img.style.cssText = `width:${ancho}px;height:${r1(ancho * ratio)}px;left:${-m.izq}px`;
        destino.prepend(img);
        continue;
      }
      const util = ancho - m.izq - m.dch;
      let w = Math.min(((Number(f.ancho) || 6) / 2.54) * 96, util);
      const maxAlto = (7 / 2.54) * 96;
      if (w * ratio > maxAlto) w = maxAlto / ratio;
      img.style.cssText = `width:${r1(w)}px;height:${r1(w * ratio)}px`;
      const p = h('div', 'dx-franja-p', `text-align:${{ izquierda: 'left', derecha: 'right' }[f.alinear] || 'center'}`);
      p.append(img);
      // Arriba, si la cabecera empieza por un párrafo vacío, ese es el hueco de la imagen (con su sangría), como en Word
      const hueco = zona === 'sup' ? destino.firstElementChild : null;
      if (hueco?.matches('p.dx-p') && !hueco.textContent.trim() && !hueco.querySelector('img')) {
        p.style.marginLeft = hueco.style.marginLeft;
        hueco.replaceWith(p);
      } else if (zona === 'sup') destino.prepend(p);
      else destino.append(p);
    }
  }

  // ---------- Hoja ----------
  const sect = [...cuerpoXml.children].reverse().find((c) => c.nodeName === 'w:sectPr') || null;
  const pg = hijo(sect, 'w:pgSz');
  const mar = hijo(sect, 'w:pgMar');
  const ancho = px(val(pg, 'w') ?? 11906);
  const alto = px(val(pg, 'h') ?? 16838);
  const m = {
    arriba: Math.abs(px(val(mar, 'top') ?? 1417)), abajo: Math.abs(px(val(mar, 'bottom') ?? 1417)),
    izq: px(val(mar, 'left') ?? 1701), dch: px(val(mar, 'right') ?? 1701),
    cab: px(val(mar, 'header') ?? 708), pie: px(val(mar, 'footer') ?? 708),
  };
  const hoja = h('div', 'dx-hoja', `width:${ancho}px;min-height:${alto}px;padding:0 ${m.dch}px 0 ${m.izq}px`);
  hoja.setAttribute('translate', 'no');
  hoja.lang = 'es';
  const cab = h('div', 'dx-cabecera', `padding-top:${m.cab}px;min-height:${m.arriba}px`);
  const cuerpo = h('div', 'dx-cuerpo');
  cuerpo.dataset.columna = '1';
  const pie = h('div', 'dx-pie', `padding-bottom:${m.pie}px;min-height:${m.abajo}px`);
  cab.dataset.columna = '1';
  pie.dataset.columna = '1';
  if (editable) {
    cuerpo.contentEditable = 'true';
    cuerpo.spellcheck = true;
    cuerpo.setAttribute('role', 'textbox');
    cuerpo.setAttribute('aria-multiline', 'true');
    cuerpo.setAttribute('aria-label', 'Texto de la plantilla');
  }

  async function pintarZona(tipo, destino) {
    const refs = hijos(sect, tipo === 'cab' ? 'w:headerReference' : 'w:footerReference');
    const ref = refs.find((r) => val(r, 'type') === 'default') || refs[0];
    const ruta = ref && relsDoc.mapa.get(ref.getAttribute('r:id'))?.ruta;
    const x = await leerParte(ruta);
    if (!x) return;
    pintarBloques(x.documentElement, destino, { editable: false, rels: await leerRels(zip, ruta) });
    aplicarMembrete(destino);
  }
  await Promise.all([pintarZona('cab', cab), pintarZona('pie', pie)]);
  pintarFranjas();
  pintarBloques(cuerpoXml, cuerpo, { editable, rels: relsDoc });
  hoja.append(cab, cuerpo, pie);
  contenedor.replaceChildren(hoja);
  if (editable) for (const d of xd.getElementsByTagName('wp:docPr')) docPrSiguiente = Math.max(docPrSiguiente, num(d.getAttribute('id')));

  situarLibres();
  // Huella de cada párrafo tal como se ha pintado: si no cambia, se guarda su XML original
  for (const el of cuerpo.querySelectorAll('p.dx-p[data-x]')) {
    const o = bloques[el.dataset.x];
    if (o?.tipo === 'p') o.firma = JSON.stringify(modeloParrafo(el));
  }

  // ---------- Tabulaciones ----------
  function colocarTabs(p) {
    const tabs = p.querySelectorAll('.dx-tab');
    if (!tabs.length) return;
    const col = p.closest('[data-columna]') || cuerpo;
    const izq = col.getBoundingClientRect().left;
    const paradas = tabsDe.get(p) || [];
    for (const t of tabs) { t.style.width = '0px'; t.className = 'dx-tab'; }
    tabs.forEach((t, i) => {
      const x = (t.getBoundingClientRect().left - izq) / escala;
      const parada = paradas.find((s) => s.pos > x + 0.5);
      let w;
      if (!parada) w = (Math.floor(x / tabDefecto + 0.001) + 1) * tabDefecto - x;
      else if (['right', 'end', 'center', 'decimal'].includes(parada.tipo)) {
        const r = document.createRange();
        r.setStartAfter(t);
        if (tabs[i + 1]) r.setEndBefore(tabs[i + 1]); else r.setEnd(p, p.childNodes.length);
        const resto = r.getBoundingClientRect().width / escala;
        w = parada.pos - x - (parada.tipo === 'center' ? resto / 2 : resto);
      } else w = parada.pos - x;
      t.style.width = `${Math.max(0, w)}px`;
      if (parada && parada.relleno !== 'none') t.classList.add(`dx-relleno-${parada.relleno}`);
    });
  }
  const colocarTodo = () => { for (const p of hoja.querySelectorAll('p.dx-p')) colocarTabs(p); situarLibres(); };

  // ---------- Imágenes libres (flotantes) ----------
  // Cada una guarda su posición como en Word: x desde el borde izquierdo de la columna (data-px) e y desde
  // el principio de su párrafo (data-py), en px sin zoom. Va dentro de ese párrafo, con posición absoluta.
  function situarLibres() {
    const hr = hoja.getBoundingClientRect();
    for (const img of hoja.querySelectorAll('img.dx-img[data-libre]')) {
      const p = img.closest('p.dx-p');
      const col = img.closest('[data-columna]');
      if (!p || !col) continue;
      const pr = p.getBoundingClientRect();
      const cr = col.getBoundingClientRect();
      if (img.dataset.pendiente) {
        const d = img.dataset;
        const w = parseFloat(img.style.width) || 0;
        const hgt = w * Number(d.ratio || 1);
        const anchoCol = cr.width / escala;
        const pagina = ['page', 'leftMargin', 'outsideMargin', 'insideMargin'].includes(d.hrel);
        let x;
        if (d.hoff != null) x = Number(d.hoff) - (pagina ? m.izq : 0);
        else {
          const ref = pagina ? ancho : anchoCol;
          x = (pagina ? -m.izq : 0) + (d.halign === 'center' ? (ref - w) / 2 : d.halign === 'right' ? ref - w : 0);
        }
        const desfase = img.closest('.dx-pie') ? Math.max(0, hr.height / escala - alto) : 0;
        const pTop = (pr.top - hr.top) / escala - desfase;
        const desdePagina = d.vrel === 'page';
        const desdeMargen = d.vrel === 'margin' || d.vrel === 'topMargin';
        const base = desdePagina ? -pTop : desdeMargen ? m.arriba - pTop : 0;
        let y;
        if (d.voff != null) y = base + Number(d.voff);
        else {
          const ref = desdePagina ? alto : desdeMargen ? alto - m.arriba - m.abajo : 0;
          y = base + (d.valign === 'center' ? (ref - hgt) / 2 : d.valign === 'bottom' ? ref - hgt : 0);
        }
        d.px = String(r1(x));
        d.py = String(r1(y));
        delete d.pendiente;
        const ob = d.o != null ? objetos[d.o] : null;
        if (ob) { ob.x = Number(d.px); ob.y = Number(d.py); }
      }
      img.style.left = `${Number(img.dataset.px) - (pr.left - cr.left) / escala}px`;
      img.style.top = `${Number(img.dataset.py)}px`;
    }
  }

  // Zoom para que la hoja quepa en pantallas estrechas
  function ajustar() {
    const disponible = contenedor.clientWidth - 2;
    const z = Math.min(1, disponible / (ancho + 2));
    hoja.style.zoom = z < 1 ? String(z) : '';
    escala = hoja.getBoundingClientRect().width / ancho || 1;
    colocarTodo();
  }
  const ro = new ResizeObserver(() => requestAnimationFrame(ajustar));
  ro.observe(contenedor);
  ajustar();
  if (document.fonts?.ready) document.fonts.ready.then(colocarTodo);
  Promise.all(cargas).then(colocarTodo);

  // ---------- Marcadores resaltados ----------
  function resaltar() {
    if (!window.CSS?.highlights || !window.Highlight) return;
    const rangos = [];
    for (const p of hoja.querySelectorAll('p.dx-p')) {
      const nodos = [];
      let texto = '';
      for (const n of textos(p)) {
        if (n.parentElement.closest('.dx-tab,.dx-num,.dx-obj')) continue;
        nodos.push([n, texto.length]);
        texto += n.data;
      }
      if (!texto.includes('{')) continue;
      const lugar = (pos, fin) => {
        for (let i = nodos.length - 1; i >= 0; i--) {
          const [n, ini] = nodos[i];
          if (fin ? pos > ini : pos >= ini) return [n, Math.min(pos - ini, n.data.length)];
        }
        return null;
      };
      for (const mm of texto.matchAll(/\{[^{}\n]{1,80}\}/g)) {
        const a = lugar(mm.index, false);
        const b = lugar(mm.index + mm[0].length, true);
        if (!a || !b) continue;
        const r = new Range();
        r.setStart(...a);
        r.setEnd(...b);
        rangos.push(r);
      }
    }
    CSS.highlights.set('venia-marcador', new Highlight(...rangos));
  }
  resaltar();

  // ---------- Edición ----------
  let programado = false;
  function programar() {
    if (programado) return;
    programado = true;
    requestAnimationFrame(() => { programado = false; colocarTodo(); resaltar(); });
  }
  function marcarCambio() {
    sucio = true;
    programar();
    opciones.alCambiar?.();
  }
  const enEditor = (n) => {
    const el = n?.nodeType === 1 ? n : n?.parentElement;
    return !!el && hoja.contains(el) && !!el.isContentEditable;
  };
  // Deja el cursor en el documento: donde está ahora o, si el foco se fue a la barra, donde estaba
  const anfitrion = (n) => (n.nodeType === 1 ? n : n.parentElement).closest('[contenteditable="true"]');
  function enfocarUltimo() {
    const sel = getSelection();
    if (sel.rangeCount && enEditor(sel.anchorNode)) {
      const host = anfitrion(sel.anchorNode);
      if (host && document.activeElement !== host) {
        const r = sel.getRangeAt(0).cloneRange();
        host.focus({ preventScroll: true });
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return true;
    }
    if (ultimoRango && enEditor(ultimoRango.startContainer)) {
      const host = (ultimoRango.startContainer.nodeType === 1 ? ultimoRango.startContainer : ultimoRango.startContainer.parentElement).closest('[contenteditable="true"]');
      host?.focus({ preventScroll: true });
      sel.removeAllRanges();
      sel.addRange(ultimoRango);
      return true;
    }
    // Sin cursor: al final del documento
    cuerpo.focus({ preventScroll: true });
    const r = document.createRange();
    const ultimo = [...cuerpo.querySelectorAll(':scope > p.dx-p')].filter((p) => p.isContentEditable).at(-1);
    if (!ultimo) return false;
    r.selectNodeContents(ultimo);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
    return true;
  }
  function seleccionarImagen(img) {
    if (imgSel === img) return;
    imgSel?.classList.remove('dx-sel');
    imgSel = img;
    if (img) img.classList.add('dx-sel');
    avisarImagen();
  }
  function avisarImagen() {
    const img = imgSel;
    if (!img) return void opciones.alImagen?.(null);
    const col = img.closest('[data-columna]') || cuerpo;
    opciones.alImagen?.({
      ancho: Math.round(parseFloat(img.style.width) || img.getBoundingClientRect().width / escala),
      max: Math.max(40, Math.round(col.getBoundingClientRect().width / escala)),
      libre: !!img.dataset.libre,
      // Libre solo en el cuerpo del documento (no dentro de una tabla)
      puedeLibre: !!img.closest('.dx-cuerpo') && !img.closest('.dx-celda'),
    });
  }
  function seleccionarNodo(img) {
    const r = document.createRange();
    r.selectNode(img);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    ultimoRango = r.cloneRange();
    seleccionarImagen(img);
  }
  // Un párrafo que se queda sin nada necesita su <br> para no desaparecer
  const rellenar = (p) => { if (p?.isConnected && !tieneContenido(p) && ![...p.childNodes].some((n) => n.nodeName === 'BR')) p.append(h('br')); };

  // Pasa la imagen a libre (sin moverla de donde se ve) o a en línea (en su sitio dentro del texto)
  function modoImagen(libre) {
    const img = imgSel;
    if (!img || !!img.dataset.libre === libre) return;
    const p = img.closest('p.dx-p');
    if (libre) {
      if (!img.closest('.dx-cuerpo') || img.closest('.dx-celda') || !p) return;
      const r = img.getBoundingClientRect();
      img.dataset.px = String(r1((r.left - cuerpo.getBoundingClientRect().left) / escala));
      img.dataset.py = String(r1((r.top - p.getBoundingClientRect().top) / escala));
      img.dataset.libre = '1';
      rellenar(p);
    } else {
      for (const k of ['libre', 'px', 'py']) delete img.dataset[k];
      img.style.left = '';
      img.style.top = '';
      img.classList.remove('dx-detras');
    }
    situarLibres();
    marcarCambio();
    avisarImagen();
    seleccionarNodo(img);
  }

  // ---------- Arrastrar imágenes ----------
  // En línea: se suelta en un punto del texto (se ve una raya donde caerá). Libre: se coloca donde se suelte.
  // Con ratón se arrastra directamente; en pantallas táctiles, primero se toca para seleccionarla.
  const posDesdePunto = (x, y) => {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const c = document.caretPositionFromPoint?.(x, y);
    if (!c) return null;
    const r = document.createRange();
    r.setStart(c.offsetNode, c.offset);
    r.collapse(true);
    return r;
  };
  let arrastre = null;
  function alPulsar(ev) {
    const img = ev.target.closest?.('img.dx-img');
    if (!img || ev.button !== 0 || !img.isContentEditable) return;
    if (ev.pointerType !== 'mouse' && imgSel !== img) return; // táctil: el primer toque solo selecciona
    ev.preventDefault();
    seleccionarNodo(img);
    const r = img.getBoundingClientRect();
    arrastre = { img, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: ev.clientX - r.left, dy: ev.clientY - r.top, movido: false, libre: !!img.dataset.libre, left0: parseFloat(img.style.left) || 0, top0: parseFloat(img.style.top) || 0 };
    addEventListener('pointermove', alMover);
    addEventListener('pointerup', alSoltar);
    addEventListener('pointercancel', cancelarArrastre);
  }
  function alMover(ev) {
    const a = arrastre;
    if (!a || ev.pointerId !== a.id) return;
    if (!a.movido) {
      if (Math.hypot(ev.clientX - a.x0, ev.clientY - a.y0) < 4) return;
      a.movido = true;
      a.img.classList.add('dx-arrastrando');
      document.body.classList.add('dx-moviendo');
      if (!a.libre) {
        a.fantasma = a.img.cloneNode(false);
        a.fantasma.className = 'dx-fantasma';
        a.fantasma.removeAttribute('data-o');
        a.fantasma.removeAttribute('data-nueva');
        a.fantasma.style.width = `${a.img.getBoundingClientRect().width}px`;
        a.fantasma.style.aspectRatio = a.img.style.aspectRatio;
        a.raya = h('div', 'dx-raya');
        document.body.append(a.fantasma, a.raya);
      }
    }
    ev.preventDefault();
    if (a.libre) {
      a.img.style.left = `${a.left0 + (ev.clientX - a.x0) / escala}px`;
      a.img.style.top = `${a.top0 + (ev.clientY - a.y0) / escala}px`;
      return;
    }
    a.fantasma.style.transform = `translate(${ev.clientX - a.dx}px, ${ev.clientY - a.dy}px)`;
    const pos = posDesdePunto(ev.clientX, ev.clientY);
    const rect = pos && enEditor(pos.startContainer) && !a.img.contains(pos.startContainer) ? pos.getClientRects()[0] || pos.getBoundingClientRect() : null;
    a.destino = rect && (rect.height || rect.top) ? pos : null;
    a.raya.hidden = !a.destino;
    if (a.destino) a.raya.style.cssText = `left:${rect.left - 1}px;top:${rect.top}px;height:${Math.max(rect.height, 14)}px`;
  }
  function cancelarArrastre() {
    const a = arrastre;
    arrastre = null;
    removeEventListener('pointermove', alMover);
    removeEventListener('pointerup', alSoltar);
    removeEventListener('pointercancel', cancelarArrastre);
    if (!a) return null;
    a.img.classList.remove('dx-arrastrando');
    document.body.classList.remove('dx-moviendo');
    a.fantasma?.remove();
    a.raya?.remove();
    return a;
  }
  function alSoltar(ev) {
    if (!arrastre || ev.pointerId !== arrastre.id) return;
    const a = cancelarArrastre();
    if (!a.movido) return;
    const { img } = a;
    const antes = img.closest('p.dx-p');
    if (a.libre) soltarLibre(img);
    else if (a.destino) {
      a.destino.insertNode(img);
      rellenar(antes);
    } else return;
    marcarCambio();
    seleccionarNodo(img);
    avisarImagen();
  }
  // La imagen libre se engancha al párrafo que tiene a su altura y guarda su posición respecto a él
  function soltarLibre(img) {
    const antes = img.closest('p.dx-p');
    const r = img.getBoundingClientRect();
    const cr = cuerpo.getBoundingClientRect();
    const parrafos = [...cuerpo.children].filter((p) => p.matches('p.dx-p') && p.isContentEditable);
    const destino = parrafos.filter((p) => p.getBoundingClientRect().top <= r.top + 1).at(-1) || parrafos[0] || antes;
    if (destino !== antes) {
      destino.prepend(img);
      rellenar(antes);
    }
    // Que no se salga de la hoja
    const w = r.width / escala;
    const x = Math.min(Math.max((r.left - cr.left) / escala, -m.izq), cr.width / escala + m.dch - w);
    img.dataset.px = String(r1(x));
    img.dataset.py = String(r1((r.top - destino.getBoundingClientRect().top) / escala));
    rellenar(destino);
    situarLibres();
  }

  function guardarRango() {
    const sel = getSelection();
    if (sel.rangeCount && enEditor(sel.anchorNode)) ultimoRango = sel.getRangeAt(0).cloneRange();
  }
  const alSeleccionar = () => {
    guardarRango();
    const sel = getSelection();
    if (imgSel && !(sel.rangeCount && sel.getRangeAt(0).intersectsNode(imgSel))) seleccionarImagen(null);
  };
  if (editable) {
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false); } catch { /* navegadores antiguos */ }
    document.addEventListener('selectionchange', alSeleccionar);
    hoja.addEventListener('input', () => { guardarRango(); marcarCambio(); });
    for (const ev of ['keyup', 'mouseup', 'focusout']) hoja.addEventListener(ev, guardarRango);
    hoja.addEventListener('keydown', (ev) => {
      const flecha = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (flecha && imgSel?.dataset.libre && !ev.ctrlKey && !ev.metaKey && !ev.altKey && getSelection().rangeCount && getSelection().getRangeAt(0).intersectsNode(imgSel)) {
        ev.preventDefault();
        const paso = ev.shiftKey ? 10 : 1;
        imgSel.dataset.px = String(r1(Number(imgSel.dataset.px) + flecha[0] * paso));
        imgSel.dataset.py = String(r1(Number(imgSel.dataset.py) + flecha[1] * paso));
        situarLibres();
        marcarCambio();
        return;
      }
      if (ev.key === 'Tab' && !ev.altKey && !ev.ctrlKey && !ev.metaKey && enEditor(ev.target)) {
        ev.preventDefault();
        insertarTab();
      }
    });
    hoja.addEventListener('paste', (ev) => {
      if (!enEditor(ev.target)) return;
      ev.preventDefault();
      const img = [...(ev.clipboardData?.files || [])].find((f) => /^image\/(png|jpeg)$/.test(f.type));
      if (img) return void insertarImagen(img).catch((e) => opciones.alError?.(e));
      const texto = (ev.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n');
      if (texto) document.execCommand('insertText', false, texto);
    });
    hoja.addEventListener('dragstart', (ev) => ev.preventDefault());
    hoja.addEventListener('dragover', (ev) => { if ([...(ev.dataTransfer?.types || [])].includes('Files')) ev.preventDefault(); });
    hoja.addEventListener('drop', (ev) => {
      ev.preventDefault();
      const f = [...(ev.dataTransfer?.files || [])].find((x) => /^image\/(png|jpeg)$/.test(x.type));
      if (!f) return;
      const pos = document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
      if (pos && enEditor(pos.startContainer)) ultimoRango = pos;
      insertarImagen(f).catch((e) => opciones.alError?.(e));
    });
    hoja.addEventListener('pointerdown', alPulsar);
    hoja.addEventListener('click', (ev) => {
      const img = ev.target.closest('img.dx-img');
      if (img && img.isContentEditable && imgSel !== img) seleccionarNodo(img);
    });
  }

  // La tabulación se mete a mano en el cursor: con insertHTML el navegador la saca del párrafo
  function insertarTab() {
    const sel = getSelection();
    if (!sel.rangeCount || !enEditor(sel.anchorNode)) return;
    if (!sel.getRangeAt(0).collapsed) document.execCommand('delete', false, null);
    const rango = sel.getRangeAt(0);
    const t = tab();
    rango.insertNode(t);
    rango.setStartAfter(t);
    rango.collapse(true);
    sel.removeAllRanges();
    sel.addRange(rango);
    marcarCambio();
  }

  // Reduce la imagen (como mucho 1600 px de ancho) y la pasa a PNG o JPG
  async function prepararImagen(file) {
    if (!/^image\/(png|jpeg)$/.test(file.type)) throw new Error('La imagen tiene que ser PNG o JPG');
    if (file.size > 15 * 1024 * 1024) throw new Error('La imagen es demasiado grande (máximo 15 MB)');
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('No se pudo leer la imagen'); });
    const f = Math.min(1, 1600 / bmp.width);
    let blob = file;
    if (f < 1) {
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * f);
      c.height = Math.round(bmp.height * f);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      blob = await new Promise((ok) => c.toBlob(ok, file.type, 0.9));
    }
    const res = { blob, ext: file.type === 'image/png' ? 'png' : 'jpeg', ancho: bmp.width, ratio: bmp.height / bmp.width };
    bmp.close?.();
    return res;
  }
  async function insertarImagen(file) {
    const im = await prepararImagen(file);
    if (!enfocarUltimo()) throw new Error('Pon el cursor donde quieras la imagen');
    const id = `n${nuevas.size + 1}-${Date.now().toString(36)}`;
    nuevas.set(id, im);
    const u = URL.createObjectURL(im.blob);
    urls.push(u);
    const sel = getSelection();
    const col = (sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest('[data-columna]') || cuerpo;
    const maxAncho = col.getBoundingClientRect().width / escala;
    const w = Math.round(Math.min(maxAncho, im.ancho, Math.max(120, maxAncho / 2)));
    document.execCommand('insertHTML', false, `<img class="dx-img" data-nueva="${id}" data-ratio="${im.ratio}" src="${u}" alt="" draggable="false" style="width:${w}px">`);
    const img = hoja.querySelector(`img[data-nueva="${id}"]`);
    if (img) {
      img.style.width = `${w}px`;
      img.draggable = false;
      if (!img.classList.contains('dx-img')) img.classList.add('dx-img');
    }
    marcarCambio();
    if (img) img.click();
  }

  // ---------- Del HTML al modelo de cada párrafo ----------
  function banderasDe(el, f) {
    const g = { ...f };
    if (el.dataset?.r != null) g.r = Number(el.dataset.r);
    const t = el.nodeName;
    if (t === 'B' || t === 'STRONG') g.b = true;
    if (t === 'I' || t === 'EM') g.i = true;
    if (t === 'U' || t === 'INS') g.u = true;
    if (t === 'S' || t === 'STRIKE' || t === 'DEL') g.s = true;
    const st = el.style;
    if (st?.fontWeight) g.b = st.fontWeight === 'bold' || st.fontWeight === 'bolder' || Number(st.fontWeight) >= 600;
    if (st?.fontStyle) g.i = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
    const deco = st?.textDecorationLine || st?.textDecoration;
    if (deco) { g.u = deco.includes('underline'); g.s = deco.includes('line-through'); }
    return g;
  }
  function anchoImg(img) { return Math.round((parseFloat(img.style.width) || img.getBoundingClientRect().width / escala) * 10) / 10; }
  function modeloParrafo(p) {
    const segs = [];
    const recorrer = (nodo, f) => {
      for (const n of nodo.childNodes) {
        if (n.nodeType === 3) { if (n.data) segs.push({ t: 'x', v: n.data, ...f }); continue; }
        if (n.nodeType !== 1) continue;
        if (n.classList.contains('dx-tab')) segs.push({ t: 'tab', ...f });
        else if (n.classList.contains('dx-num')) continue;
        else if (n.dataset.salto) segs.push({ t: 'pag', ...f });
        else if (n.nodeName === 'BR') segs.push({ t: 'br', ...f });
        else if (n.nodeName === 'IMG') {
          const pos = n.dataset.libre ? { libre: true, x: Number(n.dataset.px) || 0, y: Number(n.dataset.py) || 0 } : { libre: false };
          if (n.dataset.o != null) segs.push({ t: 'obj', o: Number(n.dataset.o), w: anchoImg(n), ...pos });
          else if (n.dataset.nueva && nuevas.has(n.dataset.nueva)) segs.push({ t: 'img', id: n.dataset.nueva, w: anchoImg(n), ...pos });
        } else if (n.dataset.o != null) segs.push({ t: 'obj', o: Number(n.dataset.o) });
        else recorrer(n, banderasDe(n, f));
      }
    };
    recorrer(p, { r: null, b: false, i: false, u: false, s: false });
    if (segs.at(-1)?.t === 'br') segs.pop();
    // Se juntan los trozos seguidos con el mismo formato
    const unidos = [];
    for (const s of segs) {
      const a = unidos.at(-1);
      if (a && a.t === 'x' && s.t === 'x' && a.r === s.r && a.b === s.b && a.i === s.i && a.u === s.u && a.s === s.s) a.v += s.v;
      else unidos.push({ ...s });
    }
    return { jc: alineacionDe(p), segs: unidos };
  }

  // ---------- Del modelo al XML ----------
  const nuevo = (n) => xd.createElementNS(W, n);
  const conVal = (n, v) => { const e = nuevo(n); if (v != null) e.setAttributeNS(W, 'w:val', v); return e; };
  const ETIQUETAS = { b: ['w:b', 'w:bCs'], i: ['w:i', 'w:iCs'], u: ['w:u'], s: ['w:strike', 'w:dstrike'] };
  function rPrDe(seg, o) {
    const base = seg.r != null && runs[seg.r] ? runs[seg.r] : (o?.rPrimero != null ? runs[o.rPrimero] : null);
    const rPr = base?.rPr ? xd.importNode(base.rPr, true) : nuevo('w:rPr');
    const her = base?.her || o?.her || { b: false, i: false, u: false, s: false };
    const ef = base?.ef || her;
    for (const f of ['b', 'i', 'u', 's']) {
      if (!!seg[f] === !!ef[f]) continue;
      for (const t of ETIQUETAS[f]) for (const e of hijos(rPr, t)) e.remove();
      if (!!seg[f] === !!her[f]) continue;
      if (f === 'u') ponerEnOrden(rPr, conVal('w:u', seg.u ? 'single' : 'none'), ORDEN_RPR);
      else ponerEnOrden(rPr, conVal(ETIQUETAS[f][0], seg[f] ? null : '0'), ORDEN_RPR);
      if (f === 'b' || f === 'i') ponerEnOrden(rPr, conVal(ETIQUETAS[f][1], seg[f] ? null : '0'), ORDEN_RPR);
    }
    return rPr.children.length ? rPr : null;
  }
  function run(seg, o, ...contenido) {
    const r = nuevo('w:r');
    const rPr = rPrDe(seg, o);
    if (rPr) r.append(rPr);
    r.append(...contenido);
    return r;
  }
  const LIMPIAR = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;
  function runsDe(seg, o, extra) {
    if (seg.t === 'x') {
      const out = [];
      const trozos = seg.v.replace(LIMPIAR, '').split(/(\t|\n)/);
      for (const t of trozos) {
        if (!t) continue;
        if (t === '\t') out.push(run(seg, o, nuevo('w:tab')));
        else if (t === '\n') out.push(run(seg, o, nuevo('w:br')));
        else {
          const wt = nuevo('w:t');
          wt.setAttributeNS(XML_NS, 'xml:space', 'preserve');
          wt.textContent = t;
          out.push(run(seg, o, wt));
        }
      }
      return out;
    }
    if (seg.t === 'tab') return [run(seg, o, nuevo('w:tab'))];
    if (seg.t === 'br') return [run(seg, o, nuevo('w:br'))];
    if (seg.t === 'pag') { const b = nuevo('w:br'); b.setAttributeNS(W, 'w:type', 'page'); return [run(seg, o, b)]; }
    if (seg.t === 'obj') {
      const ob = objetos[seg.o];
      if (!ob) return [];
      const x = xd.importNode(ob.xml, true);
      if (ob.ancho && seg.w && Math.abs(seg.w - ob.ancho) > 0.5) {
        const cx = String(Math.round(seg.w * EMU_PX));
        const cy = String(Math.round(seg.w * ob.ratio * EMU_PX));
        for (const e of x.getElementsByTagName('wp:extent')) { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }
        for (const e of x.getElementsByTagName('a:ext')) if (e.parentNode?.nodeName === 'a:xfrm') { e.setAttribute('cx', cx); e.setAttribute('cy', cy); }
      }
      // Colocación: solo se toca si ha cambiado (así una imagen de Word que no se mueve queda igual)
      if (ob.ancho) {
        const anc = x.getElementsByTagName('wp:anchor')[0];
        if (seg.libre && !anc) aAncla(x, seg);
        else if (!seg.libre && anc) aLinea(x);
        else if (seg.libre && anc && (Math.abs(seg.x - (ob.x ?? NaN)) > 0.5 || Math.abs(seg.y - (ob.y ?? NaN)) > 0.5 || ob.x == null)) posicionar(anc, seg);
      }
      return [x];
    }
    if (seg.t === 'img') {
      const r = dibujo(seg, extra);
      if (seg.libre) aAncla(r, seg);
      return [r];
    }
    return [];
  }

  // ---------- Imagen en línea ⇄ flotante (wp:inline ⇄ wp:anchor) ----------
  const elWp = (n, attrs = {}) => { const e = xd.createElementNS(WP, n); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
  const emu = (v) => String(Math.round(v * EMU_PX));
  function posiciones(seg) {
    const ph = elWp('wp:positionH', { relativeFrom: 'column' });
    const ox = elWp('wp:posOffset');
    ox.textContent = emu(seg.x);
    ph.append(ox);
    const pv = elWp('wp:positionV', { relativeFrom: 'paragraph' });
    const oy = elWp('wp:posOffset');
    oy.textContent = emu(seg.y);
    pv.append(oy);
    return [ph, pv];
  }
  let alturaRelativa = 251659264;
  // Delante del texto, sin ajuste: en Word se ve encima del texto, en la posición elegida
  function aAncla(run, seg) {
    const inl = run.getElementsByTagName('wp:inline')[0];
    if (!inl) return;
    const anc = elWp('wp:anchor', { distT: 0, distB: 0, distL: 0, distR: 0, simplePos: 0, relativeHeight: alturaRelativa++, behindDoc: 0, locked: 0, layoutInCell: 1, allowOverlap: 1 });
    anc.append(elWp('wp:simplePos', { x: 0, y: 0 }), ...posiciones(seg));
    const resto = [...inl.children];
    const ext = resto.find((c) => c.nodeName === 'wp:extent');
    const eff = resto.find((c) => c.nodeName === 'wp:effectExtent');
    if (ext) anc.append(ext);
    if (eff) anc.append(eff);
    anc.append(elWp('wp:wrapNone'));
    for (const c of resto) if (c !== ext && c !== eff) anc.append(c);
    inl.replaceWith(anc);
  }
  function aLinea(run) {
    const anc = run.getElementsByTagName('wp:anchor')[0];
    if (!anc) return;
    const inl = elWp('wp:inline', { distT: 0, distB: 0, distL: 0, distR: 0 });
    for (const n of ['wp:extent', 'wp:effectExtent', 'wp:docPr', 'wp:cNvGraphicFramePr', 'a:graphic']) {
      const c = [...anc.children].find((x) => x.nodeName === n);
      if (c) inl.append(c);
    }
    anc.replaceWith(inl);
  }
  function posicionar(anc, seg) {
    for (const c of [...anc.children]) if (c.nodeName === 'wp:positionH' || c.nodeName === 'wp:positionV') c.remove();
    anc.setAttribute('simplePos', '0');
    let sp = [...anc.children].find((c) => c.nodeName === 'wp:simplePos');
    if (!sp) { sp = elWp('wp:simplePos', { x: 0, y: 0 }); anc.prepend(sp); }
    sp.after(...posiciones(seg));
  }
  function construirParrafo(modelo, o, copia) {
    const p = nuevo('w:p');
    let pPr = o?.pPr ? xd.importNode(o.pPr, true) : null;
    if (pPr && copia) for (const s of hijos(pPr, 'w:sectPr')) s.remove();
    const jcOrig = o ? o.jc : 'left';
    if (modelo.jc !== jcOrig) {
      pPr ||= nuevo('w:pPr');
      for (const j of hijos(pPr, 'w:jc')) j.remove();
      const jc = conVal('w:jc', modelo.jc);
      const despues = [...pPr.children].find((c) => TRAS_JC.includes(c.nodeName));
      pPr.insertBefore(jc, despues || null);
    }
    if (pPr) p.append(pPr);
    for (const seg of modelo.segs) p.append(...runsDe(seg, o));
    return p;
  }

  // Imágenes nuevas: archivo en word/media, relación en document.xml.rels y tipo en [Content_Types].xml
  let relsXml = relsDoc.doc;
  let tipos = null;
  const rutasNuevas = new Map();
  function dibujo(seg) {
    const im = nuevas.get(seg.id);
    let rid = rutasNuevas.get(seg.id);
    if (!rid) {
      if (!relsXml) relsXml = parsear('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
      const ids = new Set([...relsXml.getElementsByTagName('Relationship')].map((r) => r.getAttribute('Id')));
      let n = ids.size + 1;
      while (ids.has(`rIdVenia${n}`)) n++;
      rid = `rIdVenia${n}`;
      let nombre = `venia-${seg.id}.${im.ext}`;
      while (zip.file(`word/media/${nombre}`)) nombre = `x${nombre}`;
      const destino = resolverRuta(parteDoc, `media/${nombre}`) === `word/media/${nombre}` ? `media/${nombre}` : `/word/media/${nombre}`;
      const rel = relsXml.createElementNS(relsXml.documentElement.namespaceURI, 'Relationship');
      rel.setAttribute('Id', rid);
      rel.setAttribute('Type', REL_IMAGEN);
      rel.setAttribute('Target', destino);
      relsXml.documentElement.append(rel);
      zip.file(`word/media/${nombre}`, im.blob, { createFolders: false });
      rutasNuevas.set(seg.id, rid);
      tipos.add(im.ext);
    }
    const id = ++docPrSiguiente;
    const cx = Math.round(seg.w * EMU_PX);
    const cy = Math.round(seg.w * im.ratio * EMU_PX);
    const xml = `<w:r xmlns:w="${W}"><w:drawing><wp:inline xmlns:wp="${WP}" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="Imagen ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A}" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="${A}"><a:graphicData uri="${PIC}"><pic:pic xmlns:pic="${PIC}"><pic:nvPicPr><pic:cNvPr id="0" name="imagen${id}.${im.ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="${R}" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    return xd.importNode(parsear(xml).documentElement, true);
  }

  // Lo que el navegador deja suelto (texto o imágenes fuera de un párrafo) se mete en un párrafo
  function normalizar(cont) {
    let suelto = null;
    for (const n of [...cont.childNodes]) {
      const bloque = n.nodeType === 1 && (n.nodeName === 'P' || n.nodeName === 'DIV' || n.nodeName === 'TABLE' || /^H[1-6]$/.test(n.nodeName) || n.nodeName === 'UL' || n.nodeName === 'OL' || n.nodeName === 'BLOCKQUOTE');
      if (bloque) { suelto = null; continue; }
      if (n.nodeType === 3 && !n.data.trim() && !suelto) { n.remove(); continue; }
      if (!suelto) { suelto = document.createElement('p'); n.before(suelto); }
      suelto.append(n);
    }
  }
  function reconstruir(cont, xmlPadre, fijos) {
    normalizar(cont);
    const usados = new Set();
    const salida = [];
    let anterior = null;
    for (const el of cont.children) {
      const x = el.dataset.x;
      const o = x != null ? bloques[x] : null;
      if (el.nodeName === 'TABLE' && o?.tipo === 'tabla') {
        if (usados.has(x)) continue;
        usados.add(x);
        for (const celda of el.querySelectorAll('.dx-celda[data-c]')) {
          if (celda.closest('table') !== el) continue;
          const tc = bloques[celda.dataset.c]?.xml;
          if (tc) reconstruir(celda, tc, ['w:tcPr']);
        }
        salida.push(o.xml);
      } else if (o?.tipo === 'fijo') {
        if (!usados.has(x)) { usados.add(x); salida.push(o.xml); }
      } else if (el.nodeName === 'TABLE') {
        continue; // tabla pegada de fuera: no se guarda
      } else {
        // Párrafo (o lo que el navegador haya creado en su lugar)
        const parrafos = el.nodeName === 'P' || !el.querySelector('p') ? [el] : [...el.querySelectorAll('p')];
        for (const pe of parrafos) {
          const xp = pe.dataset.x;
          const op = xp != null && bloques[xp]?.tipo === 'p' ? bloques[xp] : null;
          const primera = !!op && !usados.has(xp);
          if (op) usados.add(xp);
          if (op?.bloqueado) { if (primera) salida.push(op.xml); continue; }
          const modelo = modeloParrafo(pe);
          if (primera && JSON.stringify(modelo) === op.firma) salida.push(op.xml);
          else salida.push(construirParrafo(modelo, op || anterior, !primera));
          anterior = op || anterior;
        }
        continue;
      }
    }
    const quedan = [...xmlPadre.children].filter((c) => fijos.includes(c.nodeName));
    for (const c of [...xmlPadre.children]) c.remove();
    const antes = quedan.filter((c) => c.nodeName === 'w:tcPr');
    const despues = quedan.filter((c) => c.nodeName !== 'w:tcPr');
    xmlPadre.append(...antes, ...salida);
    // Una celda tiene que acabar en un párrafo
    if (xmlPadre.nodeName === 'w:tc' && xmlPadre.lastElementChild?.nodeName !== 'w:p') xmlPadre.append(nuevo('w:p'));
    xmlPadre.append(...despues);
  }

  async function guardar() {
    if (!editable) throw new Error('Este documento no se puede editar aquí');
    seleccionarImagen(null);
    rutasNuevas.clear();
    tipos = new Set();
    // Identificadores de imagen únicos en todo el documento (también en cabeceras y pies)
    for (const ruta of Object.keys(zip.files).filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n))) {
      for (const mm of (await zip.file(ruta).async('string')).matchAll(/<wp:docPr\b[^>]*?\sid="(\d+)"/g)) docPrSiguiente = Math.max(docPrSiguiente, Number(mm[1]));
    }
    reconstruir(cuerpo, cuerpoXml, ['w:sectPr']);
    zip.file(parteDoc, serializar(xd), { createFolders: false });
    if (rutasNuevas.size) {
      zip.file(rutaRels(parteDoc), serializar(relsXml), { createFolders: false });
      const ct = zip.file('[Content_Types].xml');
      if (ct) {
        const d = parsear(await ct.async('string'));
        const ns = d.documentElement.namespaceURI;
        const hay = new Set([...d.getElementsByTagName('Default')].map((e) => (e.getAttribute('Extension') || '').toLowerCase()));
        for (const ext of tipos) {
          if (hay.has(ext)) continue;
          const e = d.createElementNS(ns, 'Default');
          e.setAttribute('Extension', ext);
          e.setAttribute('ContentType', ext === 'png' ? 'image/png' : 'image/jpeg');
          d.documentElement.insertBefore(e, d.documentElement.firstChild);
        }
        zip.file('[Content_Types].xml', serializar(d));
      }
    }
    return zip.generateAsync({ type: 'blob', mimeType: DOCX, compression: 'DEFLATE' });
  }

  return {
    editable,
    sucio: () => sucio,
    guardar,
    // Órdenes de la barra de herramientas
    orden(nombre) {
      if (!enfocarUltimo()) return;
      const cmd = { negrita: 'bold', cursiva: 'italic', subrayado: 'underline', izquierda: 'justifyLeft', centro: 'justifyCenter', derecha: 'justifyRight', justificar: 'justifyFull', deshacer: 'undo', rehacer: 'redo' }[nombre];
      if (cmd) document.execCommand(cmd, false, null);
      marcarCambio();
    },
    estado() {
      const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
      const sel = getSelection();
      if (!sel.rangeCount || !enEditor(sel.anchorNode)) return null;
      const p = (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest('p');
      return { negrita: q('bold'), cursiva: q('italic'), subrayado: q('underline'), alineacion: p ? alineacionDe(p) : null };
    },
    insertarTexto(texto) {
      if (!enfocarUltimo()) return;
      document.execCommand('insertText', false, texto);
      marcarCambio();
    },
    insertarImagen,
    modoImagen,
    anchoImagen(w) {
      if (!imgSel) return;
      imgSel.style.width = `${Math.max(16, Number(w) || 16)}px`;
      marcarCambio();
    },
    quitarImagen() {
      if (!imgSel) return;
      const img = imgSel;
      seleccionarImagen(null);
      const r = document.createRange();
      r.selectNode(img);
      const sel = getSelection();
      (img.closest('[contenteditable="true"]') || cuerpo).focus({ preventScroll: true });
      sel.removeAllRanges();
      sel.addRange(r);
      document.execCommand('delete', false, null);
      if (img.isConnected) img.remove();
      marcarCambio();
    },
    destruir() {
      cancelarArrastre();
      ro.disconnect();
      document.removeEventListener('selectionchange', alSeleccionar);
      if (window.CSS?.highlights) CSS.highlights.delete('venia-marcador');
      for (const u of urls) URL.revokeObjectURL(u);
    },
  };
}
