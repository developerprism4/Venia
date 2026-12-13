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
import { getOwned, cleanValue, guardar, siguienteNumero } from './crud.js';
import { getPerfil, logoDe, leerPreferencias } from './auth.js';
import { subida, rutaUsuario, nombreAleatorio, guardarDocumentoGenerado, TIPOS } from './documentos.js';
import { guardarArchivo, leerArchivo, borrarArchivos } from './almacen.js';
import { HttpError, hoyISO, fechaLarga, fechaCorta, dinero, redondear } from './util.js';
import { docxAPdf } from './pdf.js';
import { leerFranjas, franjasPublicas, imagenFranja, franjasEn, franjasPara, guardarFranjas, heredarFranjas, ponerFranjas, tamanoImagen, ZONAS } from './franjas.js';

const BASE_DIR = join(ROOT, 'plantillas');

export const PLANTILLAS_BASE = [
  { id: 'base:hoja-encargo', archivo: 'hoja-encargo.docx', nombre: 'Hoja de encargo profesional', descripcion: 'Contrato de servicios con objeto, honorarios, provisión de fondos y protección de datos', categoria: 'Hoja de encargo' },
  { id: 'base:consentimiento-rgpd', archivo: 'consentimiento-rgpd.docx', nombre: 'Consentimiento de protección de datos (RGPD)', descripcion: 'Información y consentimiento para el tratamiento de datos personales del cliente', categoria: 'Consentimiento RGPD' },
  { id: 'base:designacion', archivo: 'designacion.docx', nombre: 'Designación de letrado y autorización', descripcion: 'Designación para un asunto y autorización para gestiones y obtención de copias', categoria: 'Otro' },
  // Con membrete (logo y pie del abogado). Los «extras» se piden al generarlas; @honorarios y @motivo se proponen
  // con los datos del asunto.
  {
    id: 'base:minuta', archivo: 'minuta.docx', membrete: true, exclusiva: true, nombre: 'Minuta de honorarios', categoria: 'Minuta',
    descripcion: 'Minuta con tu membrete: honorarios, IVA, total y tu cuenta para el ingreso',
    extras: [
      { name: 'numero', label: 'Nº de minuta', type: 'text', placeholder: 'El siguiente (2026/0001…)', help: 'Se crea también la minuta, ya emitida, en «Minutas». Déjalo vacío para que lleve el siguiente número.' },
      { name: 'concepto', label: 'Concepto', type: 'text', default: 'Honorarios profesionales' },
      { name: 'importe', label: 'Honorarios (sin IVA)', type: 'money', default: '@honorarios' },
      { name: 'iva', label: 'IVA %', type: 'number', default: 21 },
      { name: 'irpf', label: 'Retención IRPF %', type: 'number', default: 0 },
    ],
  },
  {
    id: 'base:provision-fondos', archivo: 'provision-fondos.docx', membrete: true, exclusiva: true, nombre: 'Carta solicitando provisión de fondos', categoria: 'Provisión de fondos',
    descripcion: 'Carta con tu membrete que pide una provisión de fondos para el asunto, con el importe en letra y tu cuenta',
    extras: [
      { name: 'motivo', label: 'Para qué es', type: 'textarea', default: '@motivo', help: 'Va en mayúsculas al principio de la carta, tras «Solicitud de provisión de fondos»' },
      { name: 'importe', label: 'Importe que pides', type: 'money', required: true, help: 'Se apunta en «Provisiones» como solicitada; cuando te paguen, la marcas como recibida.' },
    ],
  },
  {
    id: 'base:nota-honorarios', archivo: 'nota-honorarios.docx', membrete: true, exclusiva: true, nombre: 'Nota informativa de honorarios', categoria: 'Nota informativa',
    descripcion: 'Nota con tu membrete: trabajos realizados, honorarios, IVA, lo entregado a cuenta y lo que queda por pagar',
    extras: [
      { name: 'resoluciones', label: 'Resoluciones', type: 'textarea', placeholder: 'Sentencia de 30 de junio de 2026. Firme.' },
      { name: 'trabajos', label: 'Trabajos realizados', type: 'textarea', placeholder: 'Estudio y dirección letrada del procedimiento…' },
      { name: 'importe', label: 'Honorarios (sin IVA)', type: 'money', default: '@honorarios' },
      { name: 'iva', label: 'IVA %', type: 'number', default: 21 },
      { name: 'irpf', label: 'Retención IRPF %', type: 'number', default: 0 },
    ],
  },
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
  ['ciudad_fecha', 'Tu ciudad y la fecha (Valencia, 19 de noviembre de 2026)'],
  ['cuenta', 'Tu IBAN con el banco (ES00 0000… del Banco Santander)'],
  ['abogado_nombre_mayus', 'Tu nombre en mayúsculas'],
  ['cliente_nombre_mayus', 'Nombre del cliente en mayúsculas'],
  ['asunto_texto', 'Asunto, procedimiento y juzgado en una línea'],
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

// Plantillas de serie exclusivas que tiene una cuenta (se las da el administrador)
async function exclusivasDe(userId) {
  const fila = await db.get('SELECT preferencias FROM usuarios WHERE id = ?', userId);
  return new Set(leerPreferencias(fila?.preferencias).plantillas_extra);
}
export const PLANTILLAS_EXCLUSIVAS = () => PLANTILLAS_BASE.filter((p) => p.exclusiva).map(({ id, nombre, descripcion }) => ({ id, nombre, descripcion }));

// Devuelve { nombre, categoria, base, ruta } de una plantilla de serie (archivo del programa) o del usuario (almacén).
async function resolver(id, userId) {
  if (String(id).startsWith('base:')) {
    const p = PLANTILLAS_BASE.find((x) => x.id === id);
    if (p?.exclusiva && !(await exclusivasDe(userId)).has(p.id)) throw new HttpError(404, 'Plantilla no encontrada');
    if (!p || !existsSync(join(BASE_DIR, p.archivo))) throw new HttpError(404, 'Plantilla no encontrada');
    return { ...p, base: true, ruta: join(BASE_DIR, p.archivo) };
  }
  const row = await db.get('SELECT * FROM plantillas WHERE id = ? AND user_id = ?', Number(id) || 0, userId);
  if (!row) throw new HttpError(404, 'Plantilla no encontrada');
  return { ...row, ...deOrigen(row.origen), id: String(row.id), base: false, ruta: rutaUsuario(userId, row.archivo) };
}

// Tipo de documento con el que se guarda lo generado (Minuta, Provisión de fondos, Hoja de encargo…):
// el que tenga la plantilla; si es «Otro», el de la plantilla de serie de la que viene; si no, por su nombre.
const TIPO_POR_NOMBRE = [
  [/minuta/i, 'Minuta'],
  [/provisi[oó]n de fondos/i, 'Provisión de fondos'],
  [/encargo/i, 'Hoja de encargo'],
  [/nota informativa|nota de honorarios/i, 'Nota informativa'],
  [/rgpd|protecci[oó]n de datos/i, 'Consentimiento RGPD'],
  [/poder/i, 'Poder notarial'],
  [/contrato/i, 'Contrato'],
  [/escrito|demanda|recurso|solicitud al juzgado/i, 'Escrito'],
  [/carta|correspondencia|comunicaci[oó]n/i, 'Correspondencia'],
];
export function categoriaDocumento(p) {
  const valida = (c) => (c && c !== 'Otro' && CATEGORIAS.options.includes(c) ? c : null);
  const deSerie = PLANTILLAS_BASE.find((x) => x.id === (p.tipo || p.origen || p.id));
  return valida(p.categoria) || valida(deSerie?.categoria)
    || TIPO_POR_NOMBRE.find(([re]) => re.test(String(p.nombre || '')))?.[1] || 'Otro';
}

// Una copia propia de una plantilla con membrete sigue teniendo su membrete, sus datos y sus cálculos
function deOrigen(origen) {
  const b = origen && PLANTILLAS_BASE.find((x) => x.id === origen);
  return b?.membrete ? { membrete: true, extras: b.extras || [], tipo: b.id } : { membrete: false, extras: [] };
}

// Un Word propio con los marcadores de una plantilla con membrete (p. ej. la minuta descargada, cambiada y vuelta
// a subir) funciona como ella: rellena sus datos, hace sus cálculos y pide lo que falta al generarlo.
// Devuelve el tipo (base:minuta…) o '' si no es ninguna.
export function tipoPorContenido(buffer) {
  let t = '';
  try { t = new PizZip(buffer).file('word/document.xml')?.asText().replace(/<[^>]+>/g, '') || ''; } catch { return ''; }
  if (t.includes('{minuta_numero}') || t.includes('{#lineas}')) return 'base:minuta';
  if (t.includes('{importe_letras}') || t.includes('{motivo_mayus}')) return 'base:provision-fondos';
  if (t.includes('{#trabajos_parrafos}') || t.includes('{#hay_a_cuenta}')) return 'base:nota-honorarios';
  return '';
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
    ciudad: perfil.ciudad,
    ciudad_fecha: perfil.ciudad ? `${perfil.ciudad}, ${fechaLarga(hoyISO())}` : fechaLarga(hoyISO()),
    banco: perfil.banco,
    cuenta: perfil.iban ? `${perfil.iban}${perfil.banco ? ` del ${perfil.banco}` : ''}` : null,
    abogado_nombre_mayus: mayus(perfil.nombre),
    cliente_nombre_mayus: mayus(cliente.nombre),
    despacho_direccion_mayus: mayus(perfil.direccion),
    asunto_titulo_mayus: mayus([exp?.titulo, exp?.num_procedimiento].filter(Boolean).join(' ')),
    asunto_texto: [exp?.titulo, exp?.num_procedimiento && `Procedimiento ${exp.num_procedimiento}`, exp?.juzgado].filter(Boolean).join('. ') || null,
    colegiado_texto: perfil.num_colegiado ? `, COLEGIADO Nº ${perfil.num_colegiado}${perfil.colegio ? ` DEL ${mayus(perfil.colegio)}` : ''}` : '',
  };
  for (const k of Object.keys(v)) if ((v[k] == null || v[k] === '') && k !== 'colegiado_texto') v[k] = HUECO;
  // Secciones que solo salen si hay dato
  v.hay_iban = !!perfil.iban;
  v.hay_juzgado = !!exp?.juzgado;
  return v;
}

const mayus = (t) => (t ? String(t).toLocaleUpperCase('es-ES') : t);

// ----- Importes en letra (para la carta de provisión de fondos): 1500 → «MIL QUINIENTOS EUROS» -----
const UNIDADES = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
function menosDeMil(n) {
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const r = n % 100;
  const resto = r < 30 ? UNIDADES[r] : `${DECENAS[Math.floor(r / 10)]}${r % 10 ? ` Y ${UNIDADES[r % 10]}` : ''}`;
  return [CENTENAS[c], resto].filter(Boolean).join(' ');
}
const apocopar = (t) => t.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN');
function enteroEnLetras(n) {
  if (n === 0) return 'CERO';
  const millones = Math.floor(n / 1e6);
  const miles = Math.floor((n % 1e6) / 1000);
  const resto = n % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? 'UN MILLÓN' : `${apocopar(menosDeMil(millones))} MILLONES`);
  if (miles) partes.push(miles === 1 ? 'MIL' : `${apocopar(menosDeMil(miles))} MIL`);
  if (resto) partes.push(menosDeMil(resto));
  return partes.join(' ');
}
export function enLetras(importe) {
  const n = Math.round((Number(importe) || 0) * 100);
  const euros = Math.floor(n / 100);
  const cent = n % 100;
  const centimos = cent ? `${apocopar(enteroEnLetras(cent))} CÉNTIMO${cent === 1 ? '' : 'S'}` : '';
  if (!euros && cent) return centimos;
  // «Un millón de euros», «dos millones de euros» (cuando no hay nada detrás de los millones)
  const de = euros >= 1e6 && euros % 1e6 === 0 ? ' DE' : '';
  return `${apocopar(enteroEnLetras(euros))}${de} EURO${euros === 1 ? '' : 'S'}${centimos ? ` CON ${centimos}` : ''}`;
}

// ----- Cálculos de las plantillas con membrete -----
const num = (x, d = 0) => (x === '' || x == null || Number.isNaN(Number(x)) ? d : Number(x));
function importes({ base, iva, irpf }) {
  const cuotaIva = redondear(base * iva / 100);
  const cuotaIrpf = redondear(base * irpf / 100);
  return { cuotaIva, cuotaIrpf, total: redondear(base + cuotaIva - cuotaIrpf) };
}
// Lo que el cliente ha entregado a cuenta en el asunto (provisiones de fondos recibidas)
async function aCuenta(userId, expId) {
  if (!expId) return [];
  return db.all("SELECT fecha, importe FROM provisiones WHERE user_id = ? AND expediente_id = ? AND COALESCE(estado, 'Recibida') = 'Recibida' ORDER BY fecha, id", userId, expId);
}

// Datos propios de cada plantilla con membrete (extras: lo que el abogado ha escrito al generarla)
async function datosMembrete(p, v, extras, ctx) {
  const ex = extras && typeof extras === 'object' ? extras : {};
  const tipo = p.tipo || p.id;
  const texto = (k) => String(ex[k] ?? '').trim().slice(0, 4000);
  if (tipo === 'base:minuta') {
    const base = redondear(num(ex.importe, ctx.exp?.honorarios ?? 0));
    const iva = num(ex.iva, 21);
    const irpf = num(ex.irpf, 0);
    const t = importes({ base, iva, irpf });
    const concepto = texto('concepto') || 'Honorarios profesionales';
    Object.assign(v, {
      minuta_numero: texto('numero') || HUECO, concepto: mayus(concepto),
      lineas: [{ concepto, importe: dinero(base) }], suplidos_lineas: [],
      iva_pct: iva, cuota_iva: dinero(t.cuotaIva), hay_irpf: irpf > 0, irpf_pct: irpf, cuota_irpf: dinero(t.cuotaIrpf),
      total: dinero(t.total), hay_provision: false,
    });
  } else if (tipo === 'base:provision-fondos') {
    const importe = redondear(num(ex.importe, 0));
    if (!(importe > 0)) throw new HttpError(400, 'Escribe el importe de la provisión de fondos');
    const motivo = texto('motivo') || motivoPorDefecto(ctx.exp);
    // Encabezado de la carta: «SOLICITUD DE PROVISIÓN DE FONDOS PARA …» (si el motivo no empieza ya así)
    const titulo = /^solicitud/i.test(motivo) ? motivo : `Solicitud de provisión de fondos ${motivo}`;
    Object.assign(v, { motivo_mayus: mayus(titulo), importe: dinero(importe), importe_letras: enLetras(importe) });
  } else if (tipo === 'base:nota-honorarios') {
    const base = redondear(num(ex.importe, ctx.exp?.honorarios ?? 0));
    const iva = num(ex.iva, 21);
    const irpf = num(ex.irpf, 0);
    const t = importes({ base, iva, irpf });
    const entregas = await aCuenta(ctx.userId, ctx.exp?.id);
    const entregado = redondear(entregas.reduce((a, x) => a + (Number(x.importe) || 0), 0));
    const parrafos = texto('trabajos').split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
    Object.assign(v, {
      hay_direccion: v.despacho_direccion_mayus !== HUECO,
      hay_resoluciones: !!texto('resoluciones'), resoluciones: texto('resoluciones'),
      trabajos_parrafos: parrafos.length ? parrafos : [HUECO],
      honorarios: dinero(base), iva_pct: iva, cuota_iva: dinero(t.cuotaIva), hay_irpf: irpf > 0, irpf_pct: irpf, cuota_irpf: dinero(t.cuotaIrpf),
      total: dinero(t.total),
      a_cuenta: entregas.map((x) => ({ fecha: fechaCorta(x.fecha), importe: dinero(x.importe) })),
      hay_a_cuenta: entregas.length > 0, a_pagar: dinero(redondear(t.total - entregado)),
    });
  }
  return v;
}
export const motivoPorDefecto = (exp) => (exp
  ? `para el asunto ${[exp.titulo, exp.num_procedimiento && `(procedimiento ${exp.num_procedimiento})`, exp.juzgado && `ante ${exp.juzgado}`].filter(Boolean).join(' ')}`
  : 'para el asunto que nos ocupa');

// Membrete: logo del abogado (o su nombre si no tiene) y líneas del pie
function datosCabecera(perfil, logo) {
  const pie = String(perfil.pie || '').split('\n').map((x) => x.trim()).filter(Boolean);
  return {
    hay_logo: !!logo,
    membrete_nombre: mayus(perfil.despacho || perfil.nombre || ''),
    membrete_sub: perfil.despacho ? mayus(perfil.nombre || '') : 'ABOGADO',
    pie_lineas: pie.length ? pie : [perfil.direccion, perfil.telefono && `Tel. ${perfil.telefono}`, perfil.email].filter(Boolean),
  };
}

// Pone el logo en la cabecera: cambia la imagen de relleno y ajusta su tamaño (máx. 8 × 2,4 cm)
function ponerLogo(zip, logo) {
  if (!logo || !zip.file('word/media/logo.png')) return;
  const { w, h } = tamanoImagen(logo.tipo, logo.bytes);
  const MAX_W = 8 * 360000;
  const MAX_H = 2.4 * 360000;
  const escala = Math.min(MAX_W / w, MAX_H / h);
  const cx = Math.round(w * escala);
  const cy = Math.round(h * escala);
  const ext = logo.tipo === 'image/png' ? 'png' : 'jpeg';
  zip.remove('word/media/logo.png');
  zip.file(`word/media/logo.${ext}`, logo.bytes);
  const rels = zip.file('word/_rels/header1.xml.rels');
  if (rels) zip.file('word/_rels/header1.xml.rels', rels.asText().replace('media/logo.png', `media/logo.${ext}`));
  const cab = zip.file('word/header1.xml');
  if (cab) zip.file('word/header1.xml', cab.asText().replace(/1111111/g, String(cx)).replace(/2222222/g, String(cy)));
}

// Rellena una plantilla (con o sin membrete) y devuelve el .docx. Lleva las imágenes de cabecera y pie
// del abogado si las ha puesto para esta plantilla.
async function rellenar(p, contenido, datos, logo, franjas, conFranjas = franjasEn(franjas, p.id)) {
  try {
    const doc = new Docxtemplater(new PizZip(contenido), opcionesDocx());
    doc.render(datos);
    // Las plantillas con membrete antiguas traen un hueco para el logo (word/media/logo.png); las de ahora no
    const conLogoPropio = p.membrete && !!logo && !!doc.getZip().file('word/media/logo.png');
    if (p.membrete) ponerLogo(doc.getZip(), logo);
    if (conFranjas) ponerFranjas(doc.getZip(), franjasPara(franjas, conLogoPropio));
    return doc;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, `No se pudo rellenar la plantilla: ${explicarError(e)}`);
  }
}

// Minuta (factura) en Word con el membrete del abogado: GET /facturas/:id/docx
export async function minutaDocx(userId, facturaId) {
  const f = await getOwned('facturas', facturaId, userId);
  const [perfil, cliente, exp, logo, franjas, copias] = await Promise.all([
    getPerfil(userId),
    db.get('SELECT * FROM clientes WHERE id = ? AND user_id = ?', f.cliente_id, userId),
    f.expediente_id ? db.get('SELECT * FROM expedientes WHERE id = ? AND user_id = ?', f.expediente_id, userId) : null,
    logoDe(userId),
    leerFranjas(userId),
    db.all('SELECT id FROM plantillas WHERE user_id = ? AND origen = ?', userId, 'base:minuta'),
  ]);
  const p = PLANTILLAS_BASE.find((x) => x.id === 'base:minuta');
  // Las imágenes de cabecera y pie, si están puestas para la minuta o para una copia suya
  const conFranjas = [p.id, ...copias.map((c) => String(c.id))].some((id) => franjasEn(franjas, id));
  let lineas = [];
  try { lineas = typeof f.lineas === 'string' ? JSON.parse(f.lineas || '[]') : f.lineas || []; } catch { /* sin conceptos */ }
  const linea = (l) => {
    const cant = Number(l.cantidad) || 0;
    const precio = Number(l.precio) || 0;
    return { concepto: `${l.concepto || ''}${cant !== 1 ? ` (${cant.toLocaleString('es-ES')} × ${dinero(precio)})` : ''}`, importe: dinero(redondear(cant * precio)) };
  };
  const v = { ...datosPlantilla(perfil, cliente || {}, exp), ...datosCabecera(perfil, logo) };
  const fecha = f.fecha || hoyISO();
  Object.assign(v, {
    fecha: fechaLarga(fecha), fecha_corta: fechaCorta(fecha),
    ciudad_fecha: perfil.ciudad ? `${perfil.ciudad}, ${fechaLarga(fecha)}` : fechaLarga(fecha),
    minuta_numero: f.numero || 'BORRADOR',
    concepto: mayus(lineas[0]?.concepto || exp?.titulo || '') || HUECO,
    lineas: lineas.filter((l) => !l.suplido).map(linea),
    suplidos_lineas: lineas.filter((l) => l.suplido).map(linea),
    iva_pct: Number(f.iva) || 0, cuota_iva: dinero(f.cuota_iva),
    hay_irpf: Number(f.cuota_irpf) > 0, irpf_pct: Number(f.irpf) || 0, cuota_irpf: dinero(f.cuota_irpf),
    total: dinero(f.total), hay_provision: Number(f.provision_aplicada) > 0, provision: dinero(f.provision_aplicada), a_pagar: dinero(f.a_pagar),
  });
  const doc = await rellenar(p, readFileSync(join(BASE_DIR, p.archivo)), v, logo, franjas, conFranjas);
  const nombre = `Minuta ${String(f.numero || f.id).replace(/[\\/:*?"<>|]/g, '-')}.docx`;
  return { buffer: doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }), nombre };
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
  const fila = await db.get('SELECT preferencias FROM usuarios WHERE id = ?', req.user.id);
  const prefs = leerPreferencias(fila?.preferencias);
  const off = new Set(prefs.plantillas_off);
  const mias = new Set(prefs.plantillas_extra);
  const base = PLANTILLAS_BASE.filter((p) => existsSync(join(BASE_DIR, p.archivo)) && (!p.exclusiva || mias.has(p.id)))
    .map(({ id, nombre, descripcion, categoria, membrete, extras }) => ({ id, nombre, descripcion, categoria, base: true, membrete: !!membrete, extras: extras || [] }));
  const filas = await db.all('SELECT id, nombre, descripcion, categoria, origen, archivo FROM plantillas WHERE user_id = ? ORDER BY nombre COLLATE NOCASE', req.user.id);
  for (const fila of filas.filter((x) => x.origen == null)) {
    const buf = await leerArchivo(rutaUsuario(req.user.id, fila.archivo)).catch(() => null);
    if (!buf) continue;
    fila.origen = tipoPorContenido(buf);
    await db.run('UPDATE plantillas SET origen = ? WHERE id = ? AND user_id = ? AND origen IS NULL', fila.origen, fila.id, req.user.id);
  }
  const propias = filas.map(({ archivo: _a, ...x }) => x)
    .map(({ origen, ...p }) => { const o = deOrigen(origen); return { ...p, id: String(p.id), base: false, membrete: o.membrete, extras: o.extras, origen: origen || null }; });
  res.json([...base, ...propias].map((p) => ({ ...p, activa: !off.has(p.id) })));
});

// Lo que pone el membrete (para verlo en el editor de plantillas sin generar el documento)
plantillasRouter.get('/plantillas/membrete', async (req, res) => {
  const [perfil, logo] = await Promise.all([getPerfil(req.user.id), logoDe(req.user.id)]);
  res.json(datosCabecera(perfil, logo));
});

// Imágenes de cabecera y pie que se añaden a las plantillas al generarlas
plantillasRouter.get('/plantillas/franjas', async (req, res) => {
  res.json(franjasPublicas(await leerFranjas(req.user.id)));
});

plantillasRouter.put('/plantillas/franjas', async (req, res) => {
  res.json(franjasPublicas(await guardarFranjas(req.user.id, req.body)));
});

plantillasRouter.get('/plantillas/franjas/:zona', async (req, res) => {
  if (!ZONAS.includes(req.params.zona)) throw new HttpError(404, 'No encontrada');
  const img = imagenFranja(await leerFranjas(req.user.id), req.params.zona);
  if (!img) throw new HttpError(404, 'Sin imagen');
  res.setHeader('Content-Type', img.tipo);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(img.bytes);
});

plantillasRouter.get('/facturas/:id/docx', async (req, res) => {
  const { buffer, nombre } = await minutaDocx(req.user.id, req.params.id);
  res.setHeader('Content-Type', TIPOS['.docx']);
  res.setHeader('Content-Disposition', `attachment; filename="${nombre.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.send(buffer);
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
    // Copia editada de una plantilla de serie: se recuerda de cuál viene (solo si la cuenta la tiene)
    let origen = tipoPorContenido(req.file.buffer);
    if (String(req.body.origen || '').startsWith('base:')) origen = (await resolver(req.body.origen, req.user.id)).id;
    const r = await db.run('INSERT INTO plantillas (user_id, nombre, descripcion, categoria, archivo, origen) VALUES (?, ?, ?, ?, ?, ?)',
      req.user.id, nombre.slice(0, 200), descripcion, categoria, archivo, origen);
    if (origen) await heredarFranjas(req.user.id, origen, r.lastInsertRowid).catch(() => {});
    res.status(201).json({ id: String(r.lastInsertRowid), nombre, descripcion, categoria, base: false });
  } catch (e) {
    await borrarArchivos([ruta]);
    throw e;
  }
});

// Guardar los cambios hechos en el editor de plantillas (solo las propias; las de serie se guardan como copia)
plantillasRouter.put('/plantillas/:id/archivo', subida(['.docx']), async (req, res) => {
  if (req.params.id.startsWith('base:')) throw new HttpError(400, 'Las plantillas de serie no se cambian: guárdala como plantilla propia');
  if (!req.file) throw new HttpError(400, 'Falta el archivo .docx');
  const p = await resolver(req.params.id, req.user.id);
  validarDocx(req.file.buffer);
  const archivo = nombreAleatorio('.docx');
  const ruta = rutaUsuario(req.user.id, archivo);
  await guardarArchivo(ruta, req.file.buffer, TIPOS['.docx']);
  try {
    // Si no venía de una con membrete, se mira otra vez por si ahora lleva sus marcadores
    const origen = p.origen && p.origen.startsWith('base:') ? p.origen : tipoPorContenido(req.file.buffer);
    await db.run('UPDATE plantillas SET archivo = ?, origen = ? WHERE id = ? AND user_id = ?', archivo, origen, Number(p.id), req.user.id);
  } catch (e) {
    await borrarArchivos([ruta]);
    throw e;
  }
  await borrarArchivos([p.ruta]);
  res.json({ ok: true, id: String(p.id) });
});

plantillasRouter.delete('/plantillas/:id', async (req, res) => {
  if (req.params.id.startsWith('base:')) throw new HttpError(400, 'Las plantillas de serie no se pueden borrar');
  const p = await resolver(req.params.id, req.user.id);
  await db.run('DELETE FROM plantillas WHERE id = ? AND user_id = ?', Number(p.id), req.user.id);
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
  // La minuta de honorarios crea también la minuta emitida en «Minutas» (con el número escrito o el siguiente).
  // Con los datos tapados es solo una copia para enseñar: no se crea.
  const extras = req.body?.extras && typeof req.body.extras === 'object' ? { ...req.body.extras } : {};
  let minuta = null;
  if ((p.tipo || p.id) === 'base:minuta' && !sombrear) {
    const base = redondear(num(extras.importe, exp?.honorarios ?? 0));
    if (!(base > 0)) throw new HttpError(400, 'Escribe los honorarios de la minuta');
    const fecha = hoyISO();
    const numero = String(extras.numero ?? '').trim().slice(0, 40) || await siguienteNumero('facturas', req.user.id, `${fecha.slice(0, 4)}/`, 4);
    if (await db.get('SELECT 1 FROM facturas WHERE user_id = ? AND numero = ?', req.user.id, numero)) {
      throw new HttpError(409, `Ya hay una minuta con el número ${numero}. Deja el número vacío para que lleve el siguiente.`);
    }
    extras.numero = numero;
    minuta = {
      cliente_id: cliente.id, expediente_id: exp?.id ?? null, fecha, estado: 'Emitida', numero,
      lineas: [{ concepto: String(extras.concepto ?? '').trim().slice(0, 500) || 'Honorarios profesionales', cantidad: 1, precio: base }],
      iva: num(extras.iva, 21), irpf: num(extras.irpf, 0),
    };
  }
  const plantilla = await contenidoPlantilla(p);
  const perfil = await getPerfil(req.user.id);
  const logo = p.membrete ? await logoDe(req.user.id) : null;
  const franjas = await leerFranjas(req.user.id);
  let datos = datosPlantilla(perfil, cliente, exp);
  if (p.membrete) datos = await datosMembrete(p, { ...datos, ...datosCabecera(perfil, logo) }, extras, { userId: req.user.id, exp });
  if (sombrear) for (const k of [...SENSIBLES, 'cliente_nombre_mayus']) if (k in datos) datos[k] = `${INI}${barra(datos[k])}${FIN}`;
  const doc = await rellenar(p, plantilla, datos, logo, franjas);
  if (sombrear) sombrearDocx(doc.getZip());
  let buffer = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' });
  // Formato (Word o PDF) y nombre del archivo elegidos por el abogado
  const pdf = req.body?.formato === 'pdf';
  if (pdf) buffer = await docxAPdf(buffer);
  const propio = String(req.body?.nombre || '').replace(/\.(docx|pdf)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim();
  // Con los datos tapados, el nombre por defecto tampoco lleva el del cliente
  const nombre = (propio || (sombrear ? `${p.nombre}${exp ? ` - ${exp.numero}` : ''} (datos tapados)` : `${p.nombre} - ${cliente.nombre}${exp ? ` - ${exp.numero}` : ''}`)).slice(0, 150);
  // El documento ya está hecho: ahora se emite la minuta (si falla, no queda nada guardado)
  const factura = minuta ? await guardar('facturas', req.user.id, minuta) : null;
  // La carta de provisión de fondos deja la provisión «Solicitada» en «Provisiones» (cuenta al marcarla recibida)
  const provision = (p.tipo || p.id) === 'base:provision-fondos' && !sombrear
    ? await guardar('provisiones', req.user.id, {
      cliente_id: cliente.id, expediente_id: exp?.id ?? null, fecha: hoyISO(), importe: redondear(num(extras.importe, 0)), estado: 'Solicitada',
      notas: `Pedida con la carta «${nombre}»`,
    })
    : null;
  const documento = await guardarDocumentoGenerado(req.user.id, cliente.id, buffer, nombre, pdf ? '.pdf' : '.docx', categoriaDocumento(p), exp?.id ?? null);
  // La nota informativa queda en «Notas informativas» (y marca ese paso en la barra de estado del asunto)
  let nota = null;
  if ((p.tipo || p.id) === 'base:nota-honorarios' && !sombrear) {
    const base = redondear(num(extras.importe, exp?.honorarios ?? 0));
    const t = importes({ base, iva: num(extras.iva, 21), irpf: num(extras.irpf, 0) });
    nota = await guardar('notas_informativas', req.user.id, {
      cliente_id: cliente.id, expediente_id: exp?.id ?? null, fecha: hoyISO(), honorarios: base, total: redondear(t.total),
    }, null, { documento_id: documento.id }); // el documento es de solo lectura: va aparte
  }
  res.status(201).json({
    ...documento,
    ...(factura ? { factura: { id: factura.id, numero: factura.numero, a_pagar: factura.a_pagar } } : {}),
    ...(provision ? { provision: { id: provision.id, importe: provision.importe } } : {}),
    ...(nota ? { nota: { id: nota.id, total: nota.total } } : {}),
  });
});
