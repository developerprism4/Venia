// Venia (PRISM4): interfaz de una sola página, sin paso de build.
// Rutas: #/  #/agenda  #/e/<entidad>  #/e/<entidad>/nuevo  #/e/<entidad>/<id>
//        #/e/<entidad>/<id>/editar  #/e/facturas/<id>/imprimir  #/plantillas  #/perfil

import { ICONOS } from './icons.js';
import { traducir } from './i18n.js';
import { calcularPlazo } from './plazos.js';

// ===================== Utilidades =====================
// Icono SVG de Lucide (public/icons.js). Decorativo: el texto que lo acompaña da el significado.
const ico = (nombre, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONOS[nombre] || ''}</svg>`;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = (n) => String(n).padStart(2, '0');
// «Hoy» y «ahora» en la zona del despacho (la indica el servidor), no la del reloj del equipo.
let formatoZona = null;
const fijarZona = (zona) => {
  try { formatoZona = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch { formatoZona = null; }
};
fijarZona('Europe/Madrid');
const partesZona = (d) => Object.fromEntries(formatoZona.formatToParts(d).map((p) => [p.type, p.value]));
const hoy = (d = new Date()) => { const p = partesZona(d); return `${p.year}-${p.month}-${p.day}`; };
const ahora = (d = new Date()) => { const p = partesZona(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
// Aritmética de calendario pura (sin zonas horarias)
const sumarDias = (iso, n) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const sumarMeses = (mes, n) => { const [y, m] = mes.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
const MESES_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DIAS_ES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DIAS_EN = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// Idioma de la interfaz ('es' o 'en'). La app se escribe en español; en inglés se traduce al pintar (i18n.js).
let IDIOMA = 'es';
const ING = () => IDIOMA === 'en';
const t = (s) => (ING() ? traducir(s) : s);
const fFecha = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const fFechaHora = (iso) => (iso ? `${fFecha(iso)} ${iso.slice(11, 16)}` : '');
const euro = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const fDinero = (n) => (n == null || n === '' ? '' : euro.format(Number(n)));
const fNum = (n) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: 2 });
const red = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (arr, k) => red(arr.reduce((s, x) => s + (Number(x[k]) || 0), 0));
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fTam = (b) => (b == null ? '' : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const fechaLarga = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(ING() ? 'en-GB' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };
const volverValido = (v) => (typeof v === 'string' && v.startsWith('#/') ? v : null);
// Marca: Venia (el programa) y PRISM4 (la empresa). Recursos generados por scripts/generar-marca.js
// tono 'claro' = sobre la barra azul noche; 'oscuro' = sobre fondo claro
const logoVenia = (tono) => (tono === 'auto'
  ? `<span class="tema-claro-solo">${logoVenia('oscuro')}</span><span class="tema-oscuro-solo">${logoVenia('claro')}</span>`
  : `
  <span class="logo-venia">
    <img class="logo-venia-simbolo" src="marca/${tono === 'claro' ? 'venia-simbolo-sobre-oscuro' : 'venia-simbolo'}.svg" alt="">
    <img class="logo-venia-nombre" src="marca/venia-nombre-${tono}.svg" alt="Venia">
  </span>`);
// 'auto': versión azul marino en tema claro y blanca en oscuro
const logoPrism4 = (color) => (color === 'auto'
  ? `<span class="tema-claro-solo">${logoPrism4('navy')}</span><span class="tema-oscuro-solo">${logoPrism4('blanco')}</span>`
  : `
  <span class="logo-prism4" role="img" aria-label="PRISM4">
    <img src="marca/prism4-simbolo-${color}.png" alt="">
    <img src="marca/prism4-texto-${color}.png" alt="">
  </span>`);
// Apartados visibles (Configuración): cada abogado oculta los módulos, bloques y secciones que no usa.
// Un módulo oculto desaparece de todo el programa; los datos se conservan.
const MODULOS = new Set(['agenda', 'citas', 'juicios', 'plazos', 'documentos', 'contactos', 'facturas', 'provisiones', 'notas_informativas', 'gastos', 'horas', 'plantillas']);
const ocultos = () => new Set(S.user?.preferencias?.ocultos || []);
const visible = (clave) => !ocultos().has(clave);
// Clientes y Asuntos siempre se ven; las plantillas dependen de los documentos
// Módulos que todavía no están disponibles: se ven en el menú como «Próximamente» y en ningún otro sitio
const PROXIMAMENTE = new Set(['horas']);
const moduloVisible = (m) => !PROXIMAMENTE.has(m) && (!MODULOS.has(m) || (visible(m) && (m !== 'plantillas' || visible('documentos'))));
// Función de «Funciones» (Configuración → Apartados visibles); `modulo`: el módulo del que depende
const funcion = (f, modulo = null) => visible(`funcion:${f}`) && (!modulo || moduloVisible(modulo));
// Herramientas de documentos que se ven (para el menú y la página de herramientas)
const hayHerramientasDoc = () => moduloVisible('documentos') && ['sombrear', 'imagenes-pdf', 'convertir', 'pedir-documentos', 'emails'].some((f) => visible(`funcion:${f}`));
// Sección `re` dentro de la ficha `ctx` ('cliente' o 'asunto')
const seccionVisible = (ctx, re) => moduloVisible(re) && visible(`${ctx}:${re}`);
// Flecha «Volver» arriba a la izquierda al entrar en un registro: vuelve a la pantalla de la que se vino
// (si era otra) o, si no, a `porDefecto`.
function destinoVolver(propia, porDefecto) {
  const a = S.anterior;
  return a && a.startsWith('#/') && !a.startsWith(propia) ? a : porDefecto;
}
const botonVolver = (destino) => `<a class="btn-volver" href="${destino}" aria-label="Volver" title="Volver">${ico('arrow-left')}</a>`;

// Registros sencillos sin ficha propia: al abrirlos se va directamente a editarlos
const SIN_FICHA = new Set(['plazos', 'citas', 'juicios']);
const FEMENINOS = new Set(['Cita', 'Provisión', 'Factura', 'Minuta', 'Nota informativa']);
const nuevoTxt = (d) => `${FEMENINOS.has(d.singular) ? 'Nueva' : 'Nuevo'} ${d.singular.toLowerCase()}`;
const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
// Días que faltan hasta una fecha (0 = hoy, negativo = pasada)
const diasHasta = (iso) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); const [a, b, c] = hoy().split('-').map(Number); return Math.round((new Date(y, m - 1, d) - new Date(a, b - 1, c)) / 86400000); };
const enDias = (n) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : n < 0 ? `hace ${-n} d` : `en ${n} días`);
// Fechas cortas para listas: «18 nov», «18 nov 2025» si es de otro año
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const fCorta = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MES_CORTO[m - 1]}${String(y) === hoy().slice(0, 4) ? '' : ` ${y}`}`;
};
// Fecha relativa para listas: «Hoy · 17:00», «Mañana», «21 nov · 10:30»
const fRel = (iso) => {
  if (!iso) return '';
  const n = diasHasta(iso);
  const dia = n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : fCorta(iso);
  return iso.length > 10 ? `${dia} · ${iso.slice(11, 16)}` : dia;
};
// Vencimiento de un plazo: «18 nov · vencido», «Hoy», «24 nov · en 5 días»
const fVence = (iso) => {
  const n = diasHasta(iso);
  if (n < 0) return `${fCorta(iso)} · vencido`;
  if (n <= 1) return fRel(iso);
  return `${fCorta(iso)} · en ${n} días`;
};
const movil = matchMedia('(max-width: 900px)');
// En el móvil, el menú cerrado queda fuera del alcance del teclado y del lector de pantalla.
function sincronizarMenu() {
  const nav = $('#nav');
  if (nav) nav.inert = movil.matches && !document.body.classList.contains('menu-abierto');
}
movil.addEventListener('change', sincronizarMenu);
function cerrarMenu() {
  document.body.classList.remove('menu-abierto');
  $('#menuBtn')?.setAttribute('aria-expanded', 'false');
  sincronizarMenu();
}
const IMAGENES = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.eml,.msg,.zip';
const MAX_MB = 25;

// Selector de archivo propio (el del navegador sale en el idioma del navegador y con aspecto antiguo):
// zona en la que se pulsa o se arrastra el archivo, y que luego muestra su nombre y tamaño.
const campoSubida = ({ id, accept, titulo, pista }) => `
  <label class="subida" data-subida>
    <input type="file" id="${id}" accept="${accept}" class="subida-input">
    <span class="subida-icono">${ico('upload')}</span>
    <span class="subida-texto"><strong data-titulo="${esc(titulo)}">${esc(titulo)}</strong><small data-pista="${esc(pista)}">${esc(pista)}</small></span>
    <span class="subida-cambiar" hidden>Cambiar</span>
  </label>`;

function prepararSubidas(raiz) {
  for (const zona of $$('[data-subida]', raiz)) {
    const inp = $('input[type=file]', zona);
    const pintar = () => {
      const f = inp.files[0];
      const tit = $('[data-titulo]', zona);
      const pista = $('[data-pista]', zona);
      zona.classList.toggle('con-archivo', !!f);
      tit.textContent = f ? f.name : tit.dataset.titulo;
      pista.textContent = f ? fTam(f.size) : pista.dataset.pista;
      $('.subida-cambiar', zona).hidden = !f;
    };
    inp.addEventListener('change', pintar);
    zona.addEventListener('dragover', (ev) => { ev.preventDefault(); zona.classList.add('arrastrando'); });
    zona.addEventListener('dragleave', () => zona.classList.remove('arrastrando'));
    zona.addEventListener('drop', (ev) => {
      ev.preventDefault();
      zona.classList.remove('arrastrando');
      if (!ev.dataTransfer.files.length) return;
      inp.files = ev.dataTransfer.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
}

function toast(msg, tipo = '') {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), tipo === 'error' ? 6000 : 3000);
}

// Descarga un Blob con un nombre de archivo
function descargarBlob(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// «Guardar como…»: deja elegir carpeta y nombre (Chrome y Edge en el ordenador). Donde el navegador no lo
// permite (Safari, Firefox, móviles) se descarga como siempre y se avisa.
// `obtener` da el Blob (o una URL de la API): se pide DESPUÉS de elegir dónde, porque el navegador solo
// abre la ventana justo tras el clic.
// Nombre con el que se propone guardar un documento de la documentación (con su extensión)
function nombreDescarga(doc) {
  const ext = (String(doc.archivo || doc.nombre_original || '').match(/\.[^.]+$/) || [''])[0];
  const nombre = doc.nombre_original || `${doc.nombre}${ext}`;
  return (/\.[^.]+$/.test(nombre) ? nombre : `${nombre}${ext}`).replace(/[\\/:*?"<>|]/g, '-');
}
async function guardarComo(nombre, obtener) {
  const leer = async () => {
    const x = await obtener();
    if (typeof x !== 'string') return x;
    const r = await fetch(x, { credentials: 'same-origin' });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo preparar el archivo');
    return r.blob();
  };
  const ext = (nombre.match(/\.[a-z0-9]{1,5}$/i) || [''])[0].toLowerCase();
  const TIPO_EXT = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
  if (window.showSaveFilePicker) {
    let h;
    try {
      h = await window.showSaveFilePicker({
        suggestedName: nombre,
        ...(TIPO_EXT[ext] ? { types: [{ description: ext.slice(1).toUpperCase(), accept: { [TIPO_EXT[ext]]: [ext] } }] } : {}),
      });
    } catch (e) {
      if (e.name === 'AbortError') return false; // ha cancelado la ventana
      h = null;
    }
    if (h) {
      const w = await h.createWritable();
      try { await w.write(await leer()); await w.close(); } catch (e) { await w.abort?.(); throw e; }
      toast(`Guardado como «${h.name}»`);
      return true;
    }
  }
  descargarBlob(await leer(), nombre);
  toast('Tu navegador no deja elegir la carpeta: se ha guardado en Descargas');
  return true;
}

function descargar(url) {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  document.body.append(a);
  a.click();
  a.remove();
}

// ===================== Estado y API =====================
const S = { user: null, schema: null, cache: {}, registroAbierto: true, busqueda: {} };

// `archivo: true`: la respuesta es un archivo y se devuelve como Blob (los errores siguen llegando en JSON)
// `fondo: true`: consulta automática (no la hace la persona); no cuenta como actividad para la sesión
async function api(path, { method = 'GET', body, form, archivo = false, fondo = false } = {}) {
  const opts = { method, headers: { 'X-Idioma': IDIOMA, ...(fondo ? { 'X-Venia-Fondo': '1' } : {}) }, credentials: 'same-origin' };
  if (form) opts.body = form;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api${path}`, opts);
  } catch {
    throw new Error('No hay conexión con el servidor');
  }
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (res.headers.get('X-Soporte-Fin') && S.user?.soporte) {
    recargarCon('El acceso de soporte ha terminado. Has vuelto a tu cuenta.', '#/usuarios');
    const e = new Error('El acceso de soporte ha terminado');
    e.sesion = true;
    throw e;
  }
  if (res.status === 401 && !path.startsWith('/auth/')) {
    S.user = null;
    S.cache = {};
    go('#/login');
    setTimeout(() => toast('La sesión se ha cerrado. Vuelve a entrar.'), 300);
    const e = new Error('La sesión ha caducado');
    e.sesion = true;
    throw e;
  }
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  if (archivo) return res.blob();
  return data;
}

function lista(entity) {
  if (!S.cache[entity]) {
    S.cache[entity] = api(`/${entity}`).catch((e) => { delete S.cache[entity]; throw e; });
  }
  return S.cache[entity];
}
const invalidar = (...entities) => entities.forEach((e) => delete S.cache[e]);

// Carga (con caché) todos los listados del usuario.
async function datos() {
  const D = {};
  await Promise.all(Object.keys(S.schema.entities).map(async (e) => { D[e] = await lista(e); }));
  // Calendario externo (Outlook o Google): citas importadas, solo lectura. Si falla, la app sigue sin ellas.
  if (!S.cache.calendario) {
    S.cache.calendario = Promise.all([api('/outlook/eventos'), api('/outlook')])
      .then(([eventos, estado]) => ({ eventos, estado }))
      .catch(() => { delete S.cache.calendario; return { eventos: [], estado: { conectado: false } }; });
  }
  const cal = await S.cache.calendario;
  D.externos = cal.eventos;
  D.calendario = cal.estado;
  S.cache.calendarioProveedor = cal.estado?.proveedor;
  return D;
}

function def(e) {
  const d = S.schema.entities[e];
  if (!d) throw new Error('Sección no encontrada');
  return d;
}
// Campos de registro comunes («Creado por», «Fecha de creación»): no van en formularios, sí como columnas
const metaCampos = () => S.schema?.metaFields || [];
const campo = (e, n) => def(e).fields.find((f) => f.name === n) || metaCampos().find((f) => f.name === n);

function nombre(e, r, conFecha = true) {
  if (!r) return '';
  const d = def(e);
  if (e === 'facturas') return r.numero || `Borrador #${r.id}`;
  let s = e === 'provisiones' ? fDinero(r.importe) : e === 'notas_informativas' ? (r.total != null ? `${t('Nota informativa')} · ${fDinero(r.total)}` : t('Nota informativa')) : String(r[d.display] ?? '');
  if (d.displayPrefix && r[d.displayPrefix]) s = `${r[d.displayPrefix]} · ${s}`;
  if (conFecha && d.displayDate && r[d.displayDate]) {
    const v = r[d.displayDate];
    s += ` · ${v.length > 10 ? fFechaHora(v) : fFecha(v)}`;
  }
  return s;
}
const refTxt = (D, e, id) => { const r = id ? D[e]?.find((x) => x.id === id) : null; return r ? nombre(e, r) : ''; };

const ESTADOS = {
  Abierto: 'info', 'En trámite': 'info', 'Pendiente de sentencia': 'warn', Recurrido: 'warn',
  Cerrado: '', Archivado: '', Borrador: '', Emitida: 'warn', Pagada: 'ok', Anulada: 'danger',
  Solicitada: 'warn', Recibida: 'ok',
};
// Provisiones de fondos: solo cuentan como dinero entregado las recibidas (las «Solicitadas» están pedidas)
const provRecibida = (p) => (p.estado || 'Recibida') === 'Recibida';
const badgeEstado = (v) => `<span class="badge ${ESTADOS[v] ?? ''}">${esc(v)}</span>`;

function urgencia(fecha) {
  if (!fecha) return '';
  const h = hoy();
  const d = fecha.slice(0, 10);
  if (d < h) return 'vencido';
  if (d === h) return 'hoy';
  if (d <= sumarDias(h, 3)) return 'pronto';
  return '';
}

function fmtValor(f, v, D, enLista = false) {
  if (v == null || v === '') return '';
  switch (f.type) {
    case 'ref': {
      const r = D[f.ref]?.find((x) => x.id === v);
      if (!r) return '';
      return enLista ? esc(nombre(f.ref, r)) : `<a href="#/e/${f.ref}/${v}">${esc(nombre(f.ref, r))}</a>`;
    }
    case 'checkbox': return v ? '<span class="badge ok">Sí</span>' : enLista ? '' : 'No';
    case 'money': return esc(fDinero(v));
    case 'date': return esc(fFecha(v));
    case 'datetime': return esc(fFechaHora(v));
    case 'select': return f.name === 'estado' ? badgeEstado(v) : esc(v);
    case 'textarea': return enLista ? `<span class="recorte">${esc(v)}</span>` : esc(v).replace(/\n/g, '<br>');
    case 'email': return enLista ? esc(v) : `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
    case 'tel': return enLista ? esc(v) : `<a href="tel:${esc(String(v).replace(/\s/g, ''))}">${esc(v)}</a>`;
    default: return esc(v);
  }
}

function calcularTotales(lineas, iva, irpf, provision) {
  let base = 0;
  let sup = 0;
  for (const l of lineas) {
    const imp = red((Number(l.cantidad) || 0) * (Number(l.precio) || 0));
    if (l.suplido) sup += imp; else base += imp;
  }
  base = red(base);
  const cuota_iva = red((base * (Number(iva) || 0)) / 100);
  const cuota_irpf = red((base * (Number(irpf) || 0)) / 100);
  const suplidos = red(sup);
  const total = red(base + cuota_iva - cuota_irpf + suplidos);
  return { base, cuota_iva, cuota_irpf, suplidos, total, a_pagar: red(total - (Number(provision) || 0)) };
}

// ===================== Piezas de HTML =====================
const seccion = (titulo, contenido, { href, accion, icon, clave, junto } = {}) => `
  <section class="seccion" ${clave ? `data-plegable="${esc(clave)}"` : ''}>
    <div class="seccion-head"><h2>${icon ? ico(icon) : ''}${titulo}</h2>${junto ? `<span class="seccion-junto">${junto}</span>` : ''}${accion || ''}${href ? `<a href="${href}">Ver todo</a>` : ''}</div>
    ${contenido}
  </section>`;
const listaItems = (arr, vacio) => (arr.length ? `<div class="items">${arr.join('')}</div>` : `<div class="vacio">${vacio}</div>`);
const item = ({ href, fecha = '', texto, sub = '', clase = '', extra = '' }) => `
  <a class="item ${clase}" href="${href}">
    <span class="item-fecha">${fecha}</span>
    <span class="item-texto">${texto}${sub ? `<span class="item-sub">${sub}</span>` : ''}</span>
    <span>${extra}</span>
  </a>`;
const stat = (valor, etiqueta) => `<div class="stat"><div class="valor">${valor}</div><div class="etiqueta">${etiqueta}</div></div>`;

function htmlTotales(t, iva, irpf, provision) {
  return `
    <div><span>Base imponible</span><span>${fDinero(t.base)}</span></div>
    <div><span>IVA (${fNum(iva)} %)</span><span>${fDinero(t.cuota_iva)}</span></div>
    ${t.cuota_irpf ? `<div><span>Retención IRPF (${fNum(irpf)} %)</span><span>−${fDinero(t.cuota_irpf)}</span></div>` : ''}
    ${t.suplidos ? `<div><span>Suplidos</span><span>${fDinero(t.suplidos)}</span></div>` : ''}
    <div class="fuerte"><span>Total minuta</span><span>${fDinero(t.total)}</span></div>
    ${provision ? `<div><span>Provisión de fondos aplicada</span><span>−${fDinero(provision)}</span></div>
      <div class="fuerte"><span>Total a pagar</span><span>${fDinero(t.a_pagar)}</span></div>` : ''}`;
}

// Documento guardado fuera: nombre del servicio según la dirección
function servicioEnlace(url) {
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Enlace'; }
  if (/sharepoint\.com$|onedrive\.live\.com$|1drv\.ms$/.test(host)) return host.includes('sharepoint') ? 'SharePoint / OneDrive' : 'OneDrive';
  if (/(drive|docs)\.google\.com$/.test(host)) return 'Google Drive';
  if (/dropbox\.com$|db\.tt$/.test(host)) return 'Dropbox';
  if (/icloud\.com$/.test(host)) return 'iCloud';
  if (/(^|\.)box\.com$/.test(host)) return 'Box';
  return host;
}

function extDe(doc) {
  const n = doc.nombre_original || doc.archivo || '';
  return n.includes('.') ? n.split('.').pop().toLowerCase() : '';
}

// ===================== Navegación =====================
let renderSeq = 0;

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

const CLAVE_NAV_PLEGADOS = 'venia-menu-plegados';
function navPlegados() {
  try { return new Set(JSON.parse(localStorage.getItem(CLAVE_NAV_PLEGADOS) || '[]')); } catch { return new Set(); }
}
function plegarGrupoNav(boton) {
  const g = boton.closest('.nav-grupo');
  const cerrar = !g.classList.contains('plegado');
  g.classList.toggle('plegado', cerrar);
  boton.setAttribute('aria-expanded', String(!cerrar));
  $('.nav-grupo-cuerpo', g).inert = cerrar;
  const plegados = navPlegados();
  if (cerrar) plegados.add(g.dataset.grupo); else plegados.delete(g.dataset.grupo);
  try { localStorage.setItem(CLAVE_NAV_PLEGADOS, JSON.stringify([...plegados])); } catch { /* sin almacenamiento */ }
}

// Enlaces del menú lateral, sin los módulos que el abogado ha ocultado
function htmlNav() {
  const E = S.schema.entities;
  const link = (href, icon, label) => `<a href="${href}" data-nav="${href}">${ico(icon)}<span>${label}</span></a>`;
  const ent = (e) => link(`#/e/${e}`, E[e].icon, E[e].label);
  // Apartados que se contraen pulsando su título (se recuerda en este navegador)
  const plegados = navPlegados();
  const grupo = (titulo, items) => {
    const v = items.filter(Boolean);
    if (!v.length) return '';
    const cerrado = plegados.has(titulo);
    const id = `navGrupo-${titulo.normalize('NFD').replace(/[^\w]/g, '')}`;
    return `<div class="nav-grupo${cerrado ? ' plegado' : ''}" data-grupo="${titulo}">
      <button type="button" class="nav-sep" aria-expanded="${!cerrado}" aria-controls="${id}"><span>${titulo}</span>${ico('chevron-down', 'sm')}</button>
      <div class="nav-grupo-cuerpo" id="${id}" ${cerrado ? 'inert' : ''}><div>${v.join('')}</div></div>
    </div>`;
  };
  return `
    ${link('#/', 'layout-dashboard', 'Inicio')}
    ${S.user?.equipo?.rol === 'jefe' ? link('#/despacho', 'building-2', 'Mi despacho') : ''}
    ${moduloVisible('agenda') ? link('#/agenda', 'calendar-days', 'Agenda') : ''}
    ${grupo('Despacho', ['clientes', 'expedientes', 'citas', 'juicios', 'plazos', 'documentos', 'contactos'].filter(moduloVisible).map(ent))}
    ${grupo('Economía', [...['facturas', 'pagos', 'provisiones', 'notas_informativas', 'gastos'].filter(moduloVisible).map(ent), `<a href="#/proximamente/horas" data-nav="#/proximamente/horas" class="nav-proximamente">${ico('timer')}<span>Horas</span><em>Próximamente</em></a>`])}
    ${grupo('Herramientas', [hayHerramientasDoc() && link('#/e/documentos/herramientas', 'toolbox', 'Herramientas de documentos'), moduloVisible('plantillas') && link('#/plantillas', 'file-pen-line', 'Plantillas'), link('#/perfil', 'settings', 'Configuración')])}`;
}

// ===================== Usuario: foto, menú, tema e idioma =====================
// Foto de perfil o, si no hay, las iniciales
const avatar = (u, cls = '') => (u?.foto_v
  ? `<img class="avatar ${cls}" src="/api/auth/foto?v=${u.foto_v}" alt="">`
  : `<span class="avatar ${cls}" aria-hidden="true">${esc(iniciales(u?.nombre))}</span>`);

// Tema: claro u oscuro. Se recuerda en el navegador para pintar bien el login.
function aplicarTema(tema = S.user?.preferencias?.tema) {
  tema ||= (() => { try { return localStorage.getItem('venia-tema'); } catch { return null; } })() || 'claro';
  try { localStorage.setItem('venia-tema', tema); } catch { /* sin almacenamiento */ }
  const oscuro = tema === 'oscuro';
  document.documentElement.dataset.theme = oscuro ? 'dark' : 'light';
  $('meta[name="color-scheme"]')?.setAttribute('content', oscuro ? 'dark' : 'light');
}

// ----- Idioma: en inglés, todo lo que se pinta pasa por el diccionario de i18n.js -----
const ATRIBUTOS_TRADUCIBLES = ['placeholder', 'aria-label', 'title', 'alt'];
const yaTraducido = new WeakMap(); // nodo → último texto puesto, para no traducir dos veces
function traducirTexto(n) {
  const v = n.nodeValue;
  if (yaTraducido.get(n) === v) return;
  const s = v.trim();
  if (!s || !/[a-záéíóúñ]/i.test(s)) return;
  const tr = traducir(s);
  if (tr !== s) {
    n.nodeValue = v.replace(s, () => tr);
    yaTraducido.set(n, n.nodeValue);
  }
}
function traducirAtributos(el) {
  for (const a of ATRIBUTOS_TRADUCIBLES) {
    const v = el.getAttribute(a);
    if (v) { const tr = traducir(v.trim()); if (tr !== v.trim()) el.setAttribute(a, tr); }
  }
}
const SIN_TRADUCIR = 'script, style, textarea, [translate="no"]';
function traducirNodo(raiz) {
  if (raiz.nodeType === 3) {
    if (!raiz.parentElement?.closest(SIN_TRADUCIR)) traducirTexto(raiz);
    return;
  }
  if (raiz.nodeType !== 1 || raiz.closest(SIN_TRADUCIR)) return;
  traducirAtributos(raiz);
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches(SIN_TRADUCIR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) traducirTexto(n);
    else traducirAtributos(n);
  }
}
const observadorIdioma = new MutationObserver((cambios) => {
  for (const c of cambios) {
    if (c.type === 'childList') c.addedNodes.forEach(traducirNodo);
    else if (c.type === 'characterData') traducirNodo(c.target);
    else if (c.type === 'attributes' && !c.target.closest(SIN_TRADUCIR)) traducirAtributos(c.target);
  }
});
function aplicarIdioma(idioma = S.user?.preferencias?.idioma) {
  idioma ||= (() => { try { return localStorage.getItem('venia-idioma'); } catch { return null; } })() || 'es';
  try { localStorage.setItem('venia-idioma', idioma); } catch { /* sin almacenamiento */ }
  if (idioma === IDIOMA) return;
  IDIOMA = idioma;
  document.documentElement.lang = idioma;
  observadorIdioma.disconnect();
  if (ING()) {
    observadorIdioma.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS_TRADUCIBLES });
    traducirNodo(document.body);
  }
}

const htmlUsuario = (id) => `
  <button class="usuario-btn" id="${id}" type="button" aria-haspopup="true" aria-expanded="false" aria-controls="usuarioMenu" aria-label="${esc(S.user?.nombre || 'Mi cuenta')}">
    ${avatar(S.user)}
    <span class="usuario-nombre">${esc(S.user?.nombre || '')}</span>
    ${ico('chevron-down', 'sm usuario-flecha')}
  </button>`;

function htmlMenuUsuario() {
  const p = S.user?.preferencias || {};
  const opcion = (grupo, valor, texto, actual) => `<button type="button" class="seg-opcion" data-${grupo}="${valor}" aria-pressed="${valor === actual}">${texto}</button>`;
  return `
    <div class="usuario-cab">
      ${avatar(S.user, 'grande')}
      <div><strong>${esc(S.user?.nombre || '')}</strong><small>${esc(S.user?.email || '')}</small></div>
    </div>
    <div class="usuario-grupo">
      <button type="button" class="usuario-item" data-accion="perfil">${ico('user')}Foto y nombre</button>
      ${S.user?.soporte ? '' : `<button type="button" class="usuario-item" data-accion="password">${ico('key-round')}Cambiar contraseña</button>`}
      ${S.user?.es_admin ? `<a class="usuario-item" href="#/usuarios">${ico('users')}Administración</a>` : ''}
      <a class="usuario-item" href="#/perfil">${ico('settings')}Configuración</a>
      <a class="usuario-item" href="#/soporte">${ico('headset')}Acceso de soporte</a>
    </div>
    <div class="usuario-grupo">
      <div class="usuario-fila"><span>${ico('sun-moon')}Tema</span>
        <div class="segmentado" role="group" aria-label="Tema">
          ${opcion('tema', 'claro', 'Claro', p.tema)}${opcion('tema', 'oscuro', 'Oscuro', p.tema)}
        </div>
      </div>
      <div class="usuario-fila"><span>${ico('languages')}Idioma</span>
        <div class="segmentado" role="group" aria-label="Idioma">
          ${opcion('idioma', 'es', 'Español', p.idioma)}${opcion('idioma', 'en', 'English', p.idioma)}
        </div>
      </div>
    </div>
    <div class="usuario-grupo">
      ${S.user?.soporte
    ? `<button type="button" class="usuario-item" data-accion="salir-soporte">${ico('log-out')}Volver a mi cuenta</button>`
    : `<button type="button" class="usuario-item" data-accion="salir">${ico('log-out')}Cerrar sesión</button>
      <button type="button" class="usuario-item peligro" data-accion="salir-todas">${ico('monitor-smartphone')}Cerrar sesión en todos los dispositivos</button>`}
    </div>`;
}

function cerrarMenuUsuario({ foco = false } = {}) {
  const m = $('#usuarioMenu');
  if (!m || m.hidden) return;
  m.hidden = true;
  for (const b of $$('.usuario-btn')) b.setAttribute('aria-expanded', 'false');
  if (foco) S.botonUsuario?.focus();
}

function abrirMenuUsuario(boton) {
  const m = $('#usuarioMenu');
  m.innerHTML = htmlMenuUsuario();
  // Se coloca bajo el botón pulsado (barra de escritorio o del móvil)
  const r = boton.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  m.hidden = false;
  boton.setAttribute('aria-expanded', 'true');
  S.botonUsuario = boton;
  $('.usuario-item', m)?.focus();
}

async function guardarPreferencia(cambio) {
  try {
    S.user = await api('/auth/preferencias', { method: 'PUT', body: cambio });
    if ('tema' in cambio) aplicarTema();
    if ('idioma' in cambio) {
      // Se vuelve a pintar todo desde cero en el idioma nuevo
      aplicarIdioma();
      $('#app').innerHTML = '';
      await render({ mantenerScroll: true });
      toast(ING() ? 'Language: English' : 'Idioma: español');
      return;
    }
    const m = $('#usuarioMenu');
    if (m && !m.hidden) {
      for (const b of $$('[data-tema]', m)) b.setAttribute('aria-pressed', String(b.dataset.tema === S.user.preferencias.tema));
      for (const b of $$('[data-idioma]', m)) b.setAttribute('aria-pressed', String(b.dataset.idioma === S.user.preferencias.idioma));
    }
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function salir(todas = false) {
  if (todas && !(await confirmar(t('Se cerrará la sesión en todos tus dispositivos (ordenador, móvil…), también en este. ¿Continuar?'), { boton: t('Cerrar sesión'), peligro: true }))) return;
  const r = await api(todas ? '/auth/cerrar-todas' : '/auth/logout', { method: 'POST' }).catch(() => null);
  S.user = null;
  S.soporteEstado = null;
  document.body.classList.remove('con-banda', 'modo-soporte');
  S.cache = {};
  go('#/login');
  if (todas && r) toast(`Sesión cerrada en ${r.cerradas} dispositivo${r.cerradas === 1 ? '' : 's'}`);
}

function prepararMenuUsuario() {
  const m = $('#usuarioMenu');
  for (const b of $$('.usuario-btn')) {
    b.onclick = (ev) => {
      ev.stopPropagation();
      if (!m.hidden && S.botonUsuario === b) cerrarMenuUsuario();
      else { cerrarMenuUsuario(); abrirMenuUsuario(b); }
    };
  }
  m.onclick = (ev) => {
    const t = ev.target.closest('button, a');
    if (!t) return;
    if (t.dataset.tema) return guardarPreferencia({ tema: t.dataset.tema });
    if (t.dataset.idioma) return guardarPreferencia({ idioma: t.dataset.idioma });
    const accion = t.dataset.accion;
    cerrarMenuUsuario();
    if (accion === 'perfil') dialogoPerfil();
    else if (accion === 'password') dialogoPassword();
    else if (accion === 'salir') salir();
    else if (accion === 'salir-todas') salir(true);
    else if (accion === 'salir-soporte') salirSoporte();
  };
  m.onkeydown = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); cerrarMenuUsuario({ foco: true }); }
  };
}
document.addEventListener('click', (ev) => { if (!ev.target.closest('#usuarioMenu')) cerrarMenuUsuario(); });
addEventListener('resize', () => cerrarMenuUsuario());

// Diálogo genérico con formulario (perfil y contraseña)
function dialogoFormulario({ titulo, icono, cuerpo, boton, alAbrir, alEnviar }) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico(icono)}${titulo}</h2>
      ${cuerpo}
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>Cancelar</button>
        <button type="submit" class="btn primary">${boton}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    const b = $('button[type=submit]', form);
    b.disabled = true;
    try {
      if ((await alEnviar(form)) !== false) dlg.close();
    } catch (err) {
      toast(err.message, 'error');
    }
    b.disabled = false;
  };
  alAbrir?.(dlg);
  dlg.showModal();
  return dlg;
}

// Recorta la imagen al cuadrado central y la reduce a 256 px (JPEG): pesa poco y se ve nítida
async function reducirFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, 256, 256);
    return c.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function dialogoPerfil() {
  let nuevaFoto = null; // data URL pendiente de guardar; '' = quitar
  const vista = () => (nuevaFoto ? `<img class="avatar enorme" src="${nuevaFoto}" alt="">` : avatar(nuevaFoto === '' ? { nombre: S.user.nombre } : S.user, 'enorme'));
  dialogoFormulario({
    titulo: 'Foto y nombre',
    icono: 'user',
    boton: 'Guardar',
    cuerpo: `
      <div class="foto-perfil">
        <div id="fotoVista">${vista()}</div>
        <div class="foto-acciones">
          <label class="btn small">${ico('camera', 'sm')}${S.user.foto_v ? 'Cambiar foto' : 'Subir foto'}<input type="file" id="fotoArchivo" accept="image/*" hidden></label>
          <button type="button" class="btn small danger" id="fotoQuitar" ${S.user.foto_v ? '' : 'hidden'}>${ico('trash-2', 'sm')}Quitar foto</button>
          <small>Se recorta en cuadrado y se guarda pequeña.</small>
        </div>
      </div>
      <div class="campo"><label for="perfilNombre">Nombre</label><input id="perfilNombre" required maxlength="120" autocomplete="name" value="${esc(S.user.nombre || '')}"></div>`,
    alAbrir: (dlg) => {
      $('#fotoArchivo', dlg).onchange = async (ev) => {
        const f = ev.target.files[0];
        if (!f) return;
        try {
          nuevaFoto = await reducirFoto(f);
          $('#fotoVista', dlg).innerHTML = vista();
          $('#fotoQuitar', dlg).hidden = false;
        } catch {
          toast('No se pudo leer esa imagen', 'error');
        }
      };
      $('#fotoQuitar', dlg).onclick = (ev) => {
        nuevaFoto = '';
        $('#fotoVista', dlg).innerHTML = vista();
        ev.currentTarget.hidden = true;
      };
    },
    alEnviar: async (form) => {
      const nombre = $('#perfilNombre', form).value.trim();
      if (nombre !== S.user.nombre) S.user = await api('/auth/me', { method: 'PUT', body: { nombre } });
      if (nuevaFoto) S.user = await api('/auth/foto', { method: 'PUT', body: { imagen: nuevaFoto } });
      else if (nuevaFoto === '') S.user = await api('/auth/foto', { method: 'DELETE' });
      pintarUsuario();
      toast('Perfil actualizado');
    },
  });
}

function dialogoPassword() {
  dialogoFormulario({
    titulo: 'Cambiar contraseña',
    icono: 'key-round',
    boton: 'Cambiar contraseña',
    cuerpo: `
      <div class="campo"><label for="pActual">Contraseña actual</label><input type="password" id="pActual" autocomplete="current-password" required></div>
      <div class="campo"><label for="pNueva">Nueva contraseña (mínimo 8)</label><input type="password" id="pNueva" autocomplete="new-password" minlength="8" required></div>
      <div class="campo"><label for="pRepetir">Repite la nueva contraseña</label><input type="password" id="pRepetir" autocomplete="new-password" minlength="8" required></div>
      <p class="muted">Al cambiarla se cerrará la sesión en tus otros dispositivos.</p>`,
    alEnviar: async (form) => {
      const nueva = $('#pNueva', form).value;
      if (nueva !== $('#pRepetir', form).value) {
        toast('Las dos contraseñas nuevas no coinciden', 'error');
        return false;
      }
      await api('/auth/password', { method: 'PUT', body: { actual: $('#pActual', form).value, nueva } });
      toast('Contraseña cambiada');
    },
  });
}

function pintarUsuario() {
  // Dos botones: el de la barra del móvil y el de la barra de escritorio (solo se ve uno)
  for (const z of $$('.zona-usuario')) z.innerHTML = htmlUsuario(z.closest('.topbar') ? 'usuarioBtnMovil' : 'usuarioBtn');
  prepararMenuUsuario();
}

// ----- Pie del menú lateral: primeros pasos (hasta completarlos) y ayuda -----
const CLAVE_PASOS_OCULTOS = 'venia-primeros-pasos-ocultos';
const CLAVE_PASOS_PLEGADOS = 'venia-primeros-pasos-plegados';
async function pintarPieNav() {
  const pie = $('#navPie');
  if (!pie || !S.user) return;
  let pasos = [];
  try {
    if (!S.cache.correoEstado) S.cache.correoEstado = api('/correo').catch((e) => { delete S.cache.correoEstado; throw e; });
    const [correo, clientes] = await Promise.all([S.cache.correoEstado, lista('clientes')]);
    const u = S.user;
    pasos = [
      { hecho: !!(u.nif && (u.despacho || u.nombre) && u.direccion), texto: 'Datos del despacho', href: '#/perfil?seccion=despacho' },
      { hecho: clientes.length > 0, texto: 'Tu primer cliente', href: '#/e/clientes/nuevo' },
      { hecho: !!correo.conectado, texto: 'Conectar tu correo', href: '#/perfil?seccion=correo' },
    ];
  } catch { /* sin datos: solo la ayuda */ }
  let ocultos = false;
  try { ocultos = localStorage.getItem(CLAVE_PASOS_OCULTOS) === String(S.user.id); } catch { /* sin almacenamiento */ }
  const hechos = pasos.filter((p) => p.hecho).length;
  const verPasos = pasos.length && hechos < pasos.length && !ocultos && funcion('primeros-pasos');
  let plegada = false;
  try { plegada = localStorage.getItem(CLAVE_PASOS_PLEGADOS) === '1'; } catch { /* sin almacenamiento */ }
  pie.innerHTML = `
    ${verPasos ? `
    <div class="pp-tarjeta${plegada ? ' plegada' : ''}">
      <div class="pp-cab">
        <button type="button" class="pp-plegar" aria-expanded="${!plegada}" aria-controls="ppCuerpo"><strong>${t('Primeros pasos')}</strong><span class="pp-cuenta">${hechos} ${t('de')} ${pasos.length}</span>${ico('chevron-down', 'sm')}</button>
        <button type="button" class="pp-cerrar" data-pp-ocultar aria-label="${t('Ocultar primeros pasos')}" title="${t('Ocultar')}">${ico('x', 'sm')}</button>
      </div>
      <div class="pp-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${pasos.length}" aria-valuenow="${hechos}" aria-label="${t('Primeros pasos')}"><span style="width:${(hechos / pasos.length) * 100}%"></span></div>
      <div class="pp-cuerpo" id="ppCuerpo" ${plegada ? 'inert' : ''}><ul class="pp-lista">${pasos.map((p) => `<li class="${p.hecho ? 'hecho' : ''}">${p.hecho
        ? `<span class="pp-fila"><span class="pp-marca">${ico('check', 'sm')}</span><span class="pp-texto">${t(p.texto)}</span></span>`
        : `<a href="${p.href}"><span class="pp-marca"></span><span>${t(p.texto)}</span>${ico('chevron-right', 'sm')}</a>`}</li>`).join('')}</ul></div>
    </div>` : ''}
    <button type="button" class="nav-link nav-pie-enlace" data-ver-tutorial>${ico('graduation-cap')}<span>${t('Ver el tutorial')}</span></button>
    <a class="nav-pie-enlace" href="mailto:venia@prism4.io?subject=${encodeURIComponent('Ayuda con Venia')}">${ico('mail')}<span>${t('Escribir a soporte')}</span></a>`;
  $('[data-ver-tutorial]', pie).onclick = () => { cerrarMenu(); iniciarTutorial(); };
  // Plegar o desplegar la lista (se recuerda en este navegador)
  const plegar = $('.pp-plegar', pie);
  if (plegar) {
    plegar.onclick = () => {
      const tarjeta = plegar.closest('.pp-tarjeta');
      const cerrar = !tarjeta.classList.contains('plegada');
      tarjeta.classList.toggle('plegada', cerrar);
      plegar.setAttribute('aria-expanded', String(!cerrar));
      $('.pp-cuerpo', tarjeta).inert = cerrar;
      try { localStorage.setItem(CLAVE_PASOS_PLEGADOS, cerrar ? '1' : '0'); } catch { /* sin almacenamiento */ }
    };
  }
  const ocultar = $('[data-pp-ocultar]', pie);
  if (ocultar) {
    ocultar.onclick = () => {
      try { localStorage.setItem(CLAVE_PASOS_OCULTOS, String(S.user.id)); } catch { /* sin almacenamiento */ }
      pintarPieNav();
    };
  }
}

function shell() {
  if ($('#main')) {
    $('#navLinks').innerHTML = htmlNav();
    pintarPieNav();
    pintarUsuario();
    pintarBandaSoporte();
    return;
  }
  $('#app').innerHTML = `
    <header class="topbar">
      <button class="icon-btn" id="menuBtn" aria-label="Abrir menú" aria-controls="nav" aria-expanded="false">${ico('menu', 'lg')}</button>
      <a class="brand" href="#/" aria-label="Venia, inicio">${logoVenia('claro')}</a>
      ${logoPrism4('blanco')}
      <button type="button" class="icon-btn" data-buscar aria-label="Buscar">${ico('search')}</button>
      <button type="button" class="icon-btn recargar" data-recargar aria-label="Recargar" title="Recargar los datos (por si un cliente ha subido documentos o firmado)">${ico('refresh-cw')}</button>
      <button type="button" class="icon-btn campana" data-campana aria-label="Avisos" aria-haspopup="true" aria-expanded="false">${ico('bell')}<span class="campana-num" hidden></span></button>
      <div class="zona-usuario"></div>
    </header>
    <nav class="sidebar" id="nav" aria-label="Navegación principal">
      <a class="side-brand" href="#/" aria-label="Venia, inicio">${logoVenia('claro')}</a>
      <div class="nav-links" id="navLinks">${htmlNav()}</div>
      <div class="nav-pie" id="navPie"></div>
    </nav>
    <div id="backdrop"></div>
    <div class="barra-superior"><button type="button" class="buscar-global" data-buscar>${ico('search', 'sm')}<span>Buscar…</span><kbd>Ctrl K</kbd></button><div class="bs-derecha">${logoPrism4('auto')}<button type="button" class="recargar" data-recargar aria-label="Recargar" title="Recargar los datos (por si un cliente ha subido documentos o firmado)">${ico('refresh-cw')}</button><button type="button" class="campana" data-campana aria-label="Avisos" aria-haspopup="true" aria-expanded="false">${ico('bell')}<span class="campana-num" hidden></span></button><div class="zona-usuario"></div></div></div>
    <div class="avisos-panel" id="avisosPanel" role="dialog" aria-label="Avisos" hidden></div>
    <div class="usuario-menu" id="usuarioMenu" hidden></div>
    <main id="main"></main>
    <div class="banda-soporte" id="bandaSoporte" role="status" hidden></div>`;
  pintarUsuario();
  pintarBandaSoporte();
  pintarPieNav();
  actualizarAvisos();
  $('#menuBtn').onclick = () => {
    const abierto = document.body.classList.toggle('menu-abierto');
    $('#menuBtn').setAttribute('aria-expanded', String(abierto));
    sincronizarMenu();
    if (abierto) $('#nav a.activo, #nav a')?.focus();
  };
  sincronizarMenu();
  $('#backdrop').onclick = cerrarMenu;
  $('#navLinks').addEventListener('click', (ev) => {
    const b = ev.target.closest('.nav-sep');
    if (b) plegarGrupoNav(b);
  });
}

function marcarNav(path) {
  const p = path.split('/').filter(Boolean);
  const herramienta = p[0] === 'e' && p[1] === 'documentos' && ['herramientas', 'sombrear', 'imagenes-pdf', 'convertir'].includes(p[2]);
  const actual = !p.length ? '#/' : herramienta ? '#/e/documentos/herramientas' : p[0] === 'e' ? `#/e/${p[1]}` : `#/${p[0]}`;
  for (const a of $$('[data-nav]')) a.classList.toggle('activo', a.dataset.nav === actual);
  // Un apartado contraído que contiene la página actual lo indica en su título
  for (const g of $$('.nav-grupo')) g.classList.toggle('con-activo', !!$('a.activo', g));
}

async function render({ mantenerScroll = false } = {}) {
  const seq = ++renderSeq;
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  cerrarMenu();
  cerrarMenuUsuario();
  aplicarTema();
  aplicarIdioma();

  // El enlace para cambiar la contraseña funciona aunque haya otra sesión abierta en este navegador
  if (path === '/restablecer' && q.token) return vistaRestablecer(q);
  if (!S.user) {
    if (path === '/olvido') return vistaOlvido();
    return path === '/registro' && (S.registroAbierto || q.invitacion) ? vistaRegistro(q) : vistaLogin();
  }
  if (path === '/login' || path === '/registro' || path === '/olvido') return go('#/');

  shell();
  marcarNav(path);
  document.body.classList.toggle('sin-buscador', !funcion('buscador'));
  document.body.classList.toggle('sin-avisos', !funcion('avisos'));
  // Primera vez: recorrido de bienvenida (no con un acceso de soporte)
  if (!S.tutorialOfrecido && S.user.preferencias && !S.user.preferencias.tutorial && !S.user.soporte) {
    S.tutorialOfrecido = true;
    setTimeout(iniciarTutorial, 700);
  }
  // Avisos de acceso de soporte: además de cada minuto, al cambiar de pantalla (como mucho cada 15 s)
  if (Date.now() - (S.soporteConsultado || 0) > 15_000) actualizarSoporte();
  const main = $('#main');
  const el = document.createElement('div');
  // Mientras se carga una pantalla, #main lleva aria-busy (lectores de pantalla y pruebas automáticas)
  main.setAttribute('aria-busy', 'true');
  const espera = setTimeout(() => { if (seq === renderSeq) main.innerHTML = '<div class="cargando">Cargando…</div>'; }, 150);
  try {
    const p = path.split('/').filter(Boolean);
    const modulo = p[0] === 'e' ? p[1] : p[0];
    if (p[0] === 'proximamente' || PROXIMAMENTE.has(modulo)) vistaProximamente(el, p[0] === 'proximamente' ? p[1] : modulo);
    else if (modulo && !moduloVisible(modulo)) vistaOculto(el, modulo);
    else if (!p.length) await vistaPanel(el);
    else if (p[0] === 'agenda') await vistaAgenda(el, q);
    else if (p[0] === 'plantillas') await (p[1] ? vistaPlantillaDoc(el, decodeURIComponent(p[1]), p[2] === 'editar') : vistaPlantillas(el));
    else if (p[0] === 'perfil') await vistaPerfil(el, q);
    else if (p[0] === 'usuarios') await vistaUsuarios(el, q);
    else if (p[0] === 'despacho') await (p[1] === 'm' && p[2] ? vistaMiembroDespacho(el, Number(p[2]), q) : vistaDespacho(el, q));
    else if (p[0] === 'soporte') await vistaSoporte(el);
    else if (p[0] === 'e' && p[1]) {
      def(p[1]);
      if (!p[2]) await vistaLista(el, p[1], q);
      else if (p[2] === 'nuevo') await (p[1] === 'documentos' ? vistaSubida(el, q) : vistaForm(el, p[1], null, q));
      else if (p[2] === 'sombrear' && p[1] === 'documentos') await vistaSombrearSuelto(el);
      else if (p[2] === 'herramientas' && p[1] === 'documentos') await vistaHerramientasDocs(el);
      else if (p[2] === 'imagenes-pdf' && p[1] === 'documentos') await vistaImagenesPdf(el);
      else if (p[2] === 'convertir' && p[1] === 'documentos') await vistaConvertir(el, q);
      else if (p[3] === 'editar') await vistaForm(el, p[1], Number(p[2]), q);
      else if (p[3] === 'imprimir' && p[1] === 'facturas') await vistaImprimir(el, Number(p[2]));
      else if (p[3] === 'sombrear' && p[1] === 'documentos') await vistaSombrear(el, Number(p[2]));
      // Plazos, citas y juicios no necesitan ficha: se abren directamente para editarlos
      else if (SIN_FICHA.has(p[1])) await vistaForm(el, p[1], Number(p[2]), q);
      else await vistaFicha(el, p[1], Number(p[2]), q);
    } else {
      el.innerHTML = '<div class="error">Página no encontrada</div>';
    }
  } catch (err) {
    if (err.sesion) return;
    el.innerHTML = `<div class="error">${esc(err.message)}</div>`;
  } finally {
    clearTimeout(espera);
  }
  if (seq !== renderSeq) return;
  main.replaceChildren(el);
  main.removeAttribute('aria-busy');
  S.pantallas = (S.pantallas || 0) + 1; // pantallas pintadas (el tutorial espera a la nueva)
  if (!mantenerScroll) window.scrollTo(0, 0);
}

// ===================== Acceso =====================
// Enlace a la web de presentación, visible en todas las pantallas de acceso
const ENLACE_WEB = `<a class="auth-web" href="https://venia.prism4.io" target="_blank" rel="noopener">${ico('external-link', 'sm')}<span>Conoce Venia</span></a>`;
function vistaLogin() {
  $('#app').innerHTML = `
    <div class="auth">
      <div class="auth-empresa">${logoPrism4('auto')}</div>${ENLACE_WEB}
      <form class="card auth-card" id="fLogin">
        <div class="auth-logo">${logoVenia('auto')}</div>
        <h1 class="solo-lector">Venia</h1>
        <p class="intro">Entra en tu despacho</p>
        ${S.avisoLogin ? `<p class="nota" role="status">${ico('clock', 'sm')}<span>${esc(t(S.avisoLogin))}</span></p>` : ''}
        <div class="campo"><label for="lEmail">Email</label><input id="lEmail" type="email" autocomplete="username" required></div>
        <div class="campo"><label for="lPass">Contraseña</label><input id="lPass" type="password" autocomplete="current-password" required></div>
        <div class="error" id="lErr" hidden></div>
        <button class="btn primary">Entrar</button>
        <p class="muted" style="text-align:center;margin:0"><a href="#/olvido">¿Has olvidado tu contraseña?</a></p>
        ${S.registroAbierto ? '<p class="muted" style="text-align:center;margin:0">¿No tienes cuenta? <a href="#/registro">Crear cuenta</a></p>' : ''}
      </form>
    </div>`;
  $('#fLogin').onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('#fLogin button');
    btn.disabled = true;
    try {
      const r = await api('/auth/login', { method: 'POST', body: { email: $('#lEmail').value, password: $('#lPass').value } });
      if (r.requiere2fa) return vistaCodigo2fa(r.desafio);
      await entrarConUsuario(r);
    } catch (e) {
      $('#lErr').textContent = e.message;
      $('#lErr').hidden = false;
      btn.disabled = false;
    }
  };
}

async function entrarConUsuario(u) {
  S.user = u;
  S.avisoLogin = null; // el aviso de «sesión cerrada por inactividad» ya no hace falta
  marcarActividad(true);
  S.schema = await api('/schema');
  S.soporteEstado = null;
  actualizarSoporte();
  go('#/');
}

// Segundo paso al entrar: el código de la app de autenticación (o un código de recuperación)
function vistaCodigo2fa(desafio) {
  let recuperacion = false;
  $('#app').innerHTML = `
    <div class="auth">
      <div class="auth-empresa">${logoPrism4('auto')}</div>${ENLACE_WEB}
      <form class="card auth-card" id="f2fa" novalidate>
        <div class="auth-logo">${logoVenia('auto')}</div>
        <h1>${t('Verificación en dos pasos')}</h1>
        <p class="intro" id="c2Intro">${t('Escribe el código de 6 cifras que aparece en tu app de autenticación.')}</p>
        <div class="campo"><label for="c2Codigo" id="c2Etiqueta">${t('Código')}</label><input id="c2Codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" required class="c2-codigo"></div>
        <div class="error" id="c2Err" hidden></div>
        <button class="btn primary" type="submit">${t('Entrar')}</button>
        <p class="muted" style="text-align:center;margin:0"><a href="#" id="c2Cambiar">${t('He perdido el móvil: usar un código de recuperación')}</a></p>
        <p class="muted" style="text-align:center;margin:0"><a href="#/login" id="c2Volver">${t('Volver')}</a></p>
      </form>
    </div>`;
  const inp = $('#c2Codigo');
  inp.focus();
  $('#c2Volver').onclick = (ev) => { ev.preventDefault(); vistaLogin(); };
  $('#c2Cambiar').onclick = (ev) => {
    ev.preventDefault();
    recuperacion = !recuperacion;
    Object.assign(inp, { value: '', maxLength: recuperacion ? 9 : 6, inputMode: recuperacion ? 'text' : 'numeric' });
    inp.autocomplete = recuperacion ? 'off' : 'one-time-code';
    inp.removeAttribute('pattern');
    $('#c2Etiqueta').textContent = t(recuperacion ? 'Código de recuperación' : 'Código');
    $('#c2Intro').textContent = t(recuperacion ? 'Escribe uno de los códigos de recuperación que guardaste al activar la verificación (por ejemplo, abcd-efgh). Cada uno sirve una sola vez.' : 'Escribe el código de 6 cifras que aparece en tu app de autenticación.');
    $('#c2Cambiar').textContent = t(recuperacion ? 'Usar el código de la app' : 'He perdido el móvil: usar un código de recuperación');
    inp.focus();
  };
  // Con 6 cifras escritas (o pegadas) se envía solo
  inp.addEventListener('input', () => { if (!recuperacion && /^\d{6}$/.test(inp.value)) $('#f2fa').requestSubmit(); });
  $('#f2fa').onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('#f2fa button[type=submit]');
    if (!inp.value.trim()) return inp.focus();
    btn.disabled = true;
    try {
      const u = await api('/auth/login/2fa', { method: 'POST', body: { desafio, codigo: inp.value } });
      if (u.recuperacionUsada) setTimeout(() => toast(t('Has usado un código de recuperación. Si has perdido el móvil, desactiva y vuelve a activar la verificación en Configuración.')), 800);
      await entrarConUsuario(u);
    } catch (e) {
      $('#c2Err').textContent = e.message;
      $('#c2Err').hidden = false;
      inp.value = '';
      inp.focus();
      btn.disabled = false;
      if (/Vuelve a (escribir|empezar)/.test(e.message)) setTimeout(vistaLogin, 2500);
    }
  };
}

// ----- ¿Has olvidado tu contraseña? -----
const pantallaAcceso = (contenido) => `
  <div class="auth">
    <div class="auth-empresa">${logoPrism4('auto')}</div>${ENLACE_WEB}
    ${contenido}
  </div>`;

function vistaOlvido() {
  $('#app').innerHTML = pantallaAcceso(`
    <form class="card auth-card" id="fOlvido" novalidate>
      <div class="auth-logo">${logoVenia('auto')}</div>
      <h1>Recuperar contraseña</h1>
      <p class="intro">Escribe el email de tu cuenta y te enviaremos un enlace para poner una contraseña nueva.</p>
      <div class="campo"><label for="oEmail">Email</label><input id="oEmail" type="email" autocomplete="username" required></div>
      <div class="error" id="oErr" hidden></div>
      <button class="btn primary">Enviar enlace</button>
      <p class="muted" style="text-align:center;margin:0"><a href="#/login">Volver a entrar</a></p>
    </form>`);
  $('#oEmail').focus();
  $('#fOlvido').onsubmit = async (ev) => {
    ev.preventDefault();
    const email = $('#oEmail').value.trim();
    if (!email) return;
    const btn = $('#fOlvido button');
    btn.disabled = true;
    try {
      await api('/auth/olvido', { method: 'POST', body: { email } });
      $('#app').innerHTML = pantallaAcceso(`
        <div class="card auth-card">
          <div class="auth-logo">${logoVenia('auto')}</div>
          <h1>Revisa tu correo</h1>
          <p class="intro">Si <strong>${esc(email)}</strong> tiene cuenta en Venia, te hemos enviado un enlace para poner una contraseña nueva. Caduca en 1 hora. Mira también en la carpeta de spam.</p>
          <a class="btn" href="#/login">Volver a entrar</a>
        </div>`);
    } catch (e) {
      $('#oErr').textContent = e.message;
      $('#oErr').hidden = false;
      btn.disabled = false;
    }
  };
}

async function vistaRestablecer(q = {}) {
  let datos;
  try {
    datos = await api(`/auth/restablecer/${encodeURIComponent(q.token || '')}`);
  } catch (e) {
    $('#app').innerHTML = pantallaAcceso(`
      <div class="card auth-card">
        <div class="auth-logo">${logoVenia('auto')}</div>
        <h1>Enlace no válido</h1>
        <p class="intro">${esc(e.message)}</p>
        <a class="btn primary" href="#/olvido">Pedir otro enlace</a>
        <p class="muted" style="text-align:center;margin:0"><a href="#/login">Volver a entrar</a></p>
      </div>`);
    return;
  }
  $('#app').innerHTML = pantallaAcceso(`
    <form class="card auth-card" id="fRest" novalidate>
      <div class="auth-logo">${logoVenia('auto')}</div>
      <h1>Nueva contraseña</h1>
      <p class="intro">Para la cuenta <strong>${esc(datos.email)}</strong>. Al guardarla se cerrará la sesión en tus otros dispositivos.</p>
      <div class="campo"><label for="nPass">Nueva contraseña (mínimo 8 caracteres)</label><input id="nPass" type="password" minlength="8" autocomplete="new-password" required></div>
      <div class="campo"><label for="nPass2">Repite la contraseña</label><input id="nPass2" type="password" minlength="8" autocomplete="new-password" required></div>
      <div class="error" id="nErr" hidden></div>
      <button class="btn primary">Guardar y entrar</button>
    </form>`);
  $('#nPass').focus();
  $('#fRest').onsubmit = async (ev) => {
    ev.preventDefault();
    const error = (m) => { $('#nErr').textContent = t(m); $('#nErr').hidden = false; };
    const password = $('#nPass').value;
    if (password.length < 8) return error('La contraseña debe tener al menos 8 caracteres');
    if (password !== $('#nPass2').value) return error('Las dos contraseñas no coinciden');
    const btn = $('#fRest button');
    btn.disabled = true;
    try {
      const r = await api('/auth/restablecer', { method: 'POST', body: { token: q.token, password } });
      toast('Contraseña cambiada');
      if (r.requiere2fa) return vistaCodigo2fa(r.desafio);
      await entrarConUsuario(r);
    } catch (e) {
      error(e.message);
      btn.disabled = false;
    }
  };
}

// Alta: con el enlace de una invitación (?invitacion=…) o, si Venia está vacío, la del primer usuario (administrador)
async function vistaRegistro(q = {}) {
  let inv = null;
  if (q.invitacion) {
    try {
      inv = await api(`/auth/invitacion/${encodeURIComponent(q.invitacion)}`);
    } catch (e) {
      $('#app').innerHTML = `
        <div class="auth">
          <div class="auth-empresa">${logoPrism4('auto')}</div>${ENLACE_WEB}
          <div class="card auth-card">
            <div class="auth-logo">${logoVenia('auto')}</div>
            <h1>Invitación no válida</h1>
            <p class="intro">${esc(e.message)}</p>
            <a class="btn" href="#/login">Ir a entrar</a>
          </div>
        </div>`;
      return;
    }
  }
  $('#app').innerHTML = `
    <div class="auth">
      <div class="auth-empresa">${logoPrism4('auto')}</div>${ENLACE_WEB}
      <form class="card auth-card" id="fReg">
        <div class="auth-logo">${logoVenia('auto')}</div>
        <h1>Crear cuenta</h1>
        <p class="intro">${inv ? 'Te han invitado a Venia. Cada abogado tiene su cuenta y solo ve sus datos.' : 'Eres el primer usuario: tu cuenta será la de administrador y desde ella podrás invitar a otros abogados.'}</p>
        <div class="campo"><label for="rNombre">Nombre completo</label><input id="rNombre" autocomplete="name" required></div>
        <div class="campo"><label for="rEmail">Email</label><input id="rEmail" type="email" autocomplete="username" required ${inv ? `value="${esc(inv.email)}" readonly` : ''}></div>
        <div class="campo"><label for="rPass">Contraseña (mínimo 8 caracteres)</label><input id="rPass" type="password" minlength="8" autocomplete="new-password" required></div>
        <div class="error" id="rErr" hidden></div>
        <button class="btn primary">Crear cuenta</button>
        <p class="muted" style="text-align:center;margin:0">¿Ya tienes cuenta? <a href="#/login">Entrar</a></p>
      </form>
    </div>`;
  $('#fReg').onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('#fReg button');
    btn.disabled = true;
    try {
      S.user = await api('/auth/registro', { method: 'POST', body: { nombre: $('#rNombre').value, email: $('#rEmail').value, password: $('#rPass').value, invitacion: q.invitacion || undefined } });
      marcarActividad(true);
      S.schema = await api('/schema');
      toast('Cuenta creada. Completa los datos de tu despacho.');
      go('#/perfil');
    } catch (e) {
      $('#rErr').textContent = e.message;
      $('#rErr').hidden = false;
      btn.disabled = false;
    }
  };
}

// ===================== Módulo oculto =====================
// Funciones que llegarán pronto (de momento, Horas)
function vistaProximamente(el, modulo) {
  const info = {
    horas: { icono: 'timer', titulo: 'Horas', texto: 'Muy pronto podrás apuntar el tiempo que dedicas a cada asunto y pasarlo a la minuta con un clic.' },
  }[modulo] || { icono: 'sparkles', titulo: 'Próximamente', texto: 'Esta parte de Venia todavía no está disponible.' };
  el.innerHTML = `
    <div class="page-head"><h1>${ico(info.icono)}${esc(info.titulo)}</h1></div>
    <section class="seccion proximamente-aviso">
      <span class="prox-etiqueta">${ico('sparkles', 'sm')}Próximamente</span>
      <p>${info.texto}</p>
      <a class="btn" href="#/">${ico('arrow-left')}Volver al inicio</a>
    </section>`;
}

function vistaOculto(el, modulo) {
  const item = S.schema.apartados.flatMap((g) => g.items).find((i) => i.clave === modulo);
  const nombreMod = item?.label || modulo;
  const porDependencia = modulo === 'plantillas' && !visible('documentos') && visible('plantillas');
  el.innerHTML = `
    <div class="page-head"><h1>${ico(item?.icon || 'settings')}${esc(nombreMod)}</h1></div>
    <section class="seccion oculto-aviso">
      <p>${porDependencia ? 'Las plantillas no se ven porque has ocultado el módulo «Documentos».' : `Has ocultado «${esc(nombreMod)}» en Configuración.`} Tus datos siguen guardados: al volver a mostrarlo aparece todo como estaba.</p>
      <div class="acciones">
        <button class="btn primary" id="bMostrar" type="button">${ico('check')}Mostrar ${porDependencia ? 'Documentos y Plantillas' : `«${esc(nombreMod)}»`}</button>
        <a class="btn" href="#/perfil?seccion=apartados">${ico('settings')}Ir a Configuración</a>
      </div>
    </section>`;
  $('#bMostrar', el).onclick = () => guardarOcultos([...ocultos()].filter((c) => c !== modulo && !(porDependencia && c === 'documentos')), `«${nombreMod}» vuelve a estar visible`);
}

// Guarda la lista de apartados ocultos, repinta el menú y la pantalla actual.
async function guardarOcultos(lista, mensaje = 'Configuración guardada') {
  try {
    S.user = await api('/auth/preferencias', { method: 'PUT', body: { ocultos: lista } });
    toast(mensaje);
    render({ mantenerScroll: true });
  } catch (err) {
    toast(err.message, 'error');
  }
}

// Configuración → Festivos de la agenda
const opcionesRegion = (regs, sel) => `<option value="">Solo festivos nacionales</option>${regs.map((r) => `<option value="${esc(r.codigo)}" ${r.codigo === sel ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}`;
const filaFestivoLocal = (l = {}) => `
  <div class="fila-local">
    <input type="date" aria-label="Fecha del festivo" value="${esc(l.fecha || '')}">
    <input type="text" aria-label="Nombre del festivo" placeholder="Fiestas patronales" maxlength="80" value="${esc(l.nombre || '')}">
    <button type="button" class="btn small icono" data-quitar aria-label="Quitar este festivo">${ico('x', 'sm')}</button>
  </div>`;

function htmlFestivosConfig(fc) {
  return `
    <p class="muted">Se ven en pequeño en los días de la agenda. Los nacionales y los de tu comunidad se descargan solos cada año (de date.nager.at, un servicio público: solo se envía el país y el año). Los de tu municipio los pones tú.</p>
    ${fc.error ? `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${esc(fc.error)} Se usarán cuando vuelva la conexión.</span></p>` : ''}
    <form class="formulario" id="fFestivos" novalidate>
      <div class="campo">
        <label for="fePais">País</label>
        <select id="fePais"><option value="">Sin festivos</option>${fc.paises.map((p) => `<option value="${esc(p.codigo)}" ${p.codigo === fc.pais ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select>
      </div>
      <div class="campo">
        <label for="feRegion">Comunidad autónoma</label>
        <select id="feRegion" ${fc.pais ? '' : 'disabled'}>${opcionesRegion(fc.regiones, fc.region)}</select>
        <small>Añade los festivos propios de tu comunidad.</small>
      </div>
      <div class="campo full">
        <label id="feLocalesTit">Festivos locales de tu municipio</label>
        <div class="festivos-locales" id="feLocales" role="group" aria-labelledby="feLocalesTit">${fc.locales.map(filaFestivoLocal).join('')}</div>
        <div><button type="button" class="btn small" id="feAnadir">${ico('plus', 'sm')}Añadir festivo local</button></div>
        <small>Los fija cada ayuntamiento (normalmente dos al año), así que hay que añadirlos cada año.</small>
      </div>
      <div class="form-acciones"><button class="btn primary" type="submit">Guardar festivos</button></div>
    </form>`;
}

function prepararFestivos(raiz) {
  const f = $('#fFestivos', raiz);
  if (!f) return;
  const pais = $('#fePais', f);
  const region = $('#feRegion', f);
  const lista = $('#feLocales', f);
  pais.onchange = async () => {
    region.disabled = true;
    region.innerHTML = opcionesRegion([], '');
    if (!pais.value) return;
    try { region.innerHTML = opcionesRegion(await api(`/festivos/regiones?pais=${pais.value}`), ''); } catch { /* sin conexión: solo nacionales */ }
    region.disabled = false;
  };
  $('#feAnadir', f).onclick = () => {
    lista.insertAdjacentHTML('beforeend', filaFestivoLocal());
    $('.fila-local:last-child input', lista).focus();
  };
  lista.onclick = (ev) => ev.target.closest('[data-quitar]')?.closest('.fila-local').remove();
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const locales = $$('.fila-local', lista)
      .map((r) => { const [d, n] = $$('input', r); return { fecha: d.value, nombre: n.value.trim() }; })
      .filter((l) => l.fecha || l.nombre);
    if (locales.some((l) => !l.fecha)) return toast('Pon la fecha de cada festivo local', 'error');
    try {
      const r = await api('/festivos/config', { method: 'PUT', body: { pais: pais.value, region: region.value, locales } });
      for (const k of Object.keys(S.cache)) if (k.startsWith('festivos:')) delete S.cache[k];
      lista.innerHTML = r.locales.map(filaFestivoLocal).join('');
      toast('Festivos guardados');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

// Interruptores de Configuración → Apartados visibles: un desplegable por grupo, con su interruptor de «todo».
// También los usa el administrador para quitarle apartados a un abogado (modo 'admin').
const AP_ABIERTOS = new Set();
const bloqueados = () => new Set(S.user?.preferencias?.bloqueados || []);

// Estado de cada interruptor: encendido, si se puede cambiar y por qué no
function estadoApartado(it, modo, datos) {
  if (modo === 'admin') return { on: !datos.bl.has(it.clave), libre: true };
  if (datos.bl.has(it.clave)) return { on: false, libre: false, nota: 'Lo ha quitado el administrador', candado: true };
  const nombreModulo = (m) => S.schema.apartados[0].items.find((i) => i.clave === m)?.label || m;
  if (it.modulo && !moduloVisible(it.modulo)) {
    return datos.bl.has(it.modulo)
      ? { on: false, libre: false, nota: `Lo ha quitado el administrador («${nombreModulo(it.modulo)}»)`, candado: true }
      : { on: false, libre: false, nota: `Oculto porque has ocultado «${nombreModulo(it.modulo)}»` };
  }
  return { on: !datos.oc.has(it.clave), libre: true };
}

function htmlGruposApartados(modo, datos) {
  return `<div class="ap-grupos">${S.schema.apartados.map((g) => {
    const est = g.items.map((it) => [it, estadoApartado(it, modo, datos)]);
    const libres = est.filter(([, e]) => e.libre);
    const encendidos = libres.filter(([, e]) => e.on).length;
    const vistos = est.filter(([, e]) => e.on).length;
    const todo = libres.length > 0 && encendidos === libres.length;
    const parte = encendidos > 0 && !todo;
    const quitados = g.items.length - vistos;
    const pista = modo === 'admin'
      ? (quitados ? `${quitados} quitado${quitados === 1 ? '' : 's'}` : 'Todo permitido')
      : (!quitados ? 'Todo visible' : vistos ? `${vistos} de ${g.items.length} visibles` : 'Todo oculto');
    return `<div class="ap-grupo" data-grupo="${g.id}">
      <details ${AP_ABIERTOS.has(`${modo}:${g.id}`) ? 'open' : ''} data-abierto="${modo}:${g.id}">
        <summary><span class="ap-g-titulo"><strong>${esc(g.titulo)}</strong><small>${esc(pista)}</small></span>${ico('chevron-right', 'sm ap-flecha')}</summary>
        <div class="ap-cuerpo">
          <p class="ap-ayuda">${esc(g.ayuda)}</p>
          ${est.map(([it, e]) => `<label class="interruptor ${e.libre ? '' : 'bloqueado'}">
            ${it.icon ? ico(it.icon, 'sm') : '<span class="ap-sin-icono"></span>'}
            <span class="txt">${esc(it.label)}${e.nota ? `<small>${e.candado ? ico('lock', 'sm') : ''}${esc(e.nota)}</small>` : ''}</span>
            <input type="checkbox" role="switch" data-clave="${it.clave}" ${e.on ? 'checked' : ''} ${e.libre ? '' : 'disabled'} aria-label="${modo === 'admin' ? 'Permitir' : 'Mostrar'} ${esc(it.label)}">
          </label>`).join('')}
          ${g.fijos ? `<p class="fijos">Siempre visibles: ${g.fijos.join(', ')}.</p>` : ''}
        </div>
      </details>
      <label class="interruptor-mini ap-todo" title="${modo === 'admin' ? 'Permitir o quitar todo el grupo' : 'Mostrar u ocultar todo el grupo'}">
        <input type="checkbox" role="switch" data-grupo-todo="${g.id}" ${todo ? 'checked' : ''} ${parte ? 'data-parcial="1"' : ''} ${libres.length ? '' : 'disabled'} aria-label="${modo === 'admin' ? 'Permitir todo' : 'Mostrar todo'}: ${esc(g.titulo)}">
      </label>
    </div>`;
  }).join('')}</div>`;
}

// Enlaza los interruptores; `guardar(lista, mensaje)` recibe la lista nueva de claves apagadas
function enlazarGruposApartados(el, modo, datos, guardar) {
  const apagadas = () => new Set(modo === 'admin' ? datos.bl : datos.oc);
  for (const d of $$('details[data-abierto]', el)) d.addEventListener('toggle', () => (d.open ? AP_ABIERTOS.add(d.dataset.abierto) : AP_ABIERTOS.delete(d.dataset.abierto)));
  // Interruptor de grupo a medias: se ve como indeterminado
  for (const inp of $$('[data-parcial]', el)) inp.indeterminate = true;
  for (const inp of $$('[data-clave]', el)) {
    inp.onchange = () => {
      const l = apagadas();
      if (inp.checked) l.delete(inp.dataset.clave); else l.add(inp.dataset.clave);
      const msg = modo === 'admin' ? (inp.checked ? 'Apartado permitido' : 'Apartado quitado') : (inp.checked ? 'Apartado visible' : 'Apartado oculto');
      guardar([...l], msg);
    };
  }
  for (const inp of $$('[data-grupo-todo]', el)) {
    inp.onchange = () => {
      const g = S.schema.apartados.find((x) => x.id === inp.dataset.grupoTodo);
      const l = apagadas();
      // Apagado o a medias: se enciende todo; encendido: se apaga todo (solo lo que se puede cambiar)
      const encender = inp.checked;
      for (const it of g.items) {
        if (modo !== 'admin' && datos.bl.has(it.clave)) continue;
        if (encender) l.delete(it.clave); else l.add(it.clave);
      }
      const que = modo === 'admin' ? (encender ? 'todo permitido' : 'todo quitado') : (encender ? 'todo visible' : 'todo oculto');
      guardar([...l], `«${g.titulo}»: ${que}`);
    };
  }
}

function htmlApartados() {
  const oc = ocultos();
  const bl = bloqueados();
  const libres = S.schema.apartados.flatMap((g) => g.items.map((i) => i.clave)).filter((c) => !bl.has(c));
  return `<p class="muted">Elige qué quieres ver. Los cambios se guardan al momento y se aplican en el ordenador y en el móvil. Ocultar no borra ningún dato.</p>
    ${bl.size ? `<p class="nota">${ico('lock', 'sm')}<span>El administrador de Venia ha quitado algunos apartados de tu cuenta. Si los necesitas, pídeselo.</span></p>` : ''}
    <div class="ap-global">
      <button type="button" class="btn small" id="bMostrarTodo" ${libres.some((c) => oc.has(c)) ? '' : 'disabled'}>${ico('eye', 'sm')}Mostrar todo</button>
      <button type="button" class="btn small" id="bQuitarTodo" ${libres.every((c) => oc.has(c)) ? 'disabled' : ''}>${ico('eye-off', 'sm')}Quitar todo</button>
    </div>
    ${htmlGruposApartados('usuario', { oc, bl })}`;
}

function prepararApartados(el) {
  const caja = $('#apartados', el);
  if (!caja) return;
  enlazarGruposApartados(caja, 'usuario', { oc: ocultos(), bl: bloqueados() }, (lista, msg) => guardarOcultos(lista, msg));
  const b = $('#bMostrarTodo', caja);
  if (b) b.onclick = () => guardarOcultos([], 'Todos los apartados vuelven a estar visibles');
  const q = $('#bQuitarTodo', caja);
  if (q) {
    q.onclick = async () => {
      if (!(await confirmar(t('Se ocultarán todos los módulos, funciones y bloques que se pueden quitar. Solo quedarán Inicio, Clientes, Asuntos y Configuración. No se borra ningún dato. ¿Continuar?'), { boton: t('Quitar todo') }))) return;
      guardarOcultos(S.schema.apartados.flatMap((g) => g.items.map((i) => i.clave)), 'Apartados ocultos');
    };
  }
}

// ===================== Panel de inicio =====================
async function vistaPanel(el) {
  const D = await datos();
  const h = hoy();
  const anio = h.slice(0, 4);
  const expActivos = D.expedientes.filter((e) => !['Cerrado', 'Archivado'].includes(e.estado));
  const emitidas = D.facturas.filter((f) => f.estado === 'Emitida');
  const pendiente = moduloVisible('pagos') ? red(emitidas.reduce((t, f) => t + pendienteFactura(D, f), 0)) : sum(emitidas, 'a_pagar');
  const facturadoAnio = sum(D.facturas.filter((f) => ['Emitida', 'Pagada'].includes(f.estado) && f.fecha?.startsWith(anio)), 'total');
  const asc = (k) => (a, b) => String(a[k]).localeCompare(String(b[k]));

  const plazos = D.plazos.filter((p) => !p.completado && p.fecha <= sumarDias(h, 15)).sort(asc('fecha'));
  const juicios = D.juicios.filter((j) => j.fecha?.slice(0, 10) >= h && j.fecha.slice(0, 10) <= sumarDias(h, 30)).sort(asc('fecha'));
  const citas = D.citas.filter((c) => c.fecha?.slice(0, 10) >= h && c.fecha.slice(0, 10) <= sumarDias(h, 7)).sort(asc('fecha'));
  const docs = D.documentos.filter((d) => d.caducidad && d.caducidad <= sumarDias(h, 30)).sort(asc('caducidad'));
  const vencidas = emitidas.filter((f) => f.vencimiento && f.vencimiento < h).sort(asc('vencimiento'));

  const primerNombre = (S.user.nombre || '').split(' ')[0];
  const vencidos = plazos.filter((p) => p.fecha < h).length;
  const paraHoy = plazos.filter((p) => p.fecha === h).length;
  const facturasAnio = D.facturas.filter((f) => ['Emitida', 'Pagada'].includes(f.estado) && f.fecha?.startsWith(anio)).length;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  // Cada cifra es un enlace a la lista que la explica
  const tile = (valor, etiqueta, contexto, href, { extra = '', id = '' } = {}) => `
    <a class="stat stat-link" href="${href}">
      <span class="stat-ir" aria-hidden="true">${ico('chevron-right', 'sm')}</span>
      <div class="valor ${extra}" ${id ? `id="${id}"` : ''}>${valor}</div>
      <div class="etiqueta" ${id ? 'id="etqVencidos"' : ''}>${etiqueta}</div>
      <div class="contexto">${contexto}</div>
    </a>`;
  const expNumero = (id) => D.expedientes.find((x) => x.id === id)?.numero || '';
  el.innerHTML = `
    <div class="page-head">
      <div><h1>Hola, ${esc(primerNombre)}</h1><div class="sub">${esc(cap(fechaLarga(h)))}</div></div>
      <div class="acciones ocultar-movil">
        ${moduloVisible('citas') ? `<a class="btn" href="#/e/citas/nuevo">${ico('plus')}Cita</a>` : ''}
        <a class="btn intermedio" href="#/e/clientes/nuevo">${ico('plus')}Cliente</a>
        <a class="btn primary" href="#/e/expedientes/nuevo">${ico('plus')}Asunto</a>
      </div>
    </div>
    ${!S.user.nif ? `<p class="nota">${ico('triangle-alert', 'sm')}<span>Completa los datos de tu despacho en <a href="#/perfil">Configuración</a> para que aparezcan en las minutas y en las plantillas.</span></p>` : ''}
    ${(() => {
      // Cifras visibles según Configuración (y según los módulos que se usan)
      const cifras = [
        moduloVisible('plazos') && visible('cifra:vencidos') && tile(vencidos, vencidos === 1 ? 'Plazo vencido' : 'Plazos vencidos', paraHoy ? plural(paraHoy, 'vence hoy', 'vencen hoy') : 'Ninguno vence hoy',
          '#/e/plazos?buscar=', { extra: vencidos ? 'danger' : '', id: 'cuentaVencidos' }),
        visible('cifra:asuntos') && tile(expActivos.length, 'Asuntos activos', `de ${plural(D.clientes.length, 'cliente', 'clientes')}`, '#/e/expedientes?filtro=&buscar='),
        moduloVisible('facturas') && visible('cifra:pendiente') && tile(esc(fDinero(pendiente)), 'Pendiente de cobro', vencidas.length ? plural(vencidas.length, 'minuta vencida', 'minutas vencidas') : plural(emitidas.length, 'minuta emitida', 'minutas emitidas'),
          '#/e/facturas?filtro=Emitida&buscar='),
        moduloVisible('facturas') && visible('cifra:facturado') && tile(esc(fDinero(facturadoAnio)), `Facturado en ${anio}`, plural(facturasAnio, 'minuta', 'minutas'), `#/e/facturas?filtro=&buscar=${anio}`),
      ].filter(Boolean);
      return cifras.length ? `<div class="stats">${cifras.join('')}</div>` : '';
    })()}
    ${(() => {
      const verBloque = (modulo, clave) => moduloVisible(modulo) && visible(clave);
      const izquierda = [];
      const derecha = [];
      if (verBloque('plazos', 'panel:plazos')) izquierda.push(`<div id="panelPlazos">${seccion('Plazos', listaItems(plazos.map((p) => item({
          href: `#/e/plazos/${p.id}`,
          fecha: fVence(p.fecha),
          texto: esc(p.descripcion),
          sub: esc(refTxt(D, 'expedientes', p.expediente_id)),
          clase: urgencia(p.fecha),
          extra: `<button class="btn btn-completar" data-completar="${p.id}" data-vencido="${p.fecha < h ? 1 : 0}" aria-label="Marcar «${esc(p.descripcion)}» como hecho" title="Marcar como hecho">${ico('check')}<span>Hecho</span></button>`,
        })), 'No hay plazos en los próximos 15 días.'), { href: '#/e/plazos', icon: 'hourglass' })}</div>`);
      if (verBloque('citas', 'panel:citas')) izquierda.push(seccion('Citas de la semana', listaItems([
          ...citas.map((c) => ({ fecha: c.fecha, html: item({
            href: `#/e/citas/${c.id}`,
            fecha: fRel(c.fecha),
            texto: esc(c.titulo),
            sub: esc([refTxt(D, 'clientes', c.cliente_id), c.lugar].filter(Boolean).join(' · ')),
            clase: c.fecha.slice(0, 10) === h ? 'hoy' : '',
          }) })),
          // Citas del calendario externo de la semana, mezcladas en orden con las del ERP
          ...D.externos.filter((o) => o.inicio.slice(0, 10) <= sumarDias(h, 7) && (o.fin || o.inicio).slice(0, 10) >= h).map((o) => {
            const ev = eventoExterno(o, nombreCal(D.calendario));
            return { fecha: o.inicio, html: item({
              href: ev.href,
              fecha: o.todo_el_dia ? `${fRel(o.inicio.slice(0, 10))} · todo el día` : fRel(o.inicio),
              texto: esc(o.titulo),
              sub: esc(o.lugar || ''),
              clase: o.inicio.slice(0, 10) === h ? 'hoy' : '',
              extra: `<span class="badge externo">${esc(nombreCal(D.calendario))}</span>`,
            }) };
          }),
        ].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((x) => x.html), 'No hay citas esta semana.'), { href: moduloVisible('agenda') ? '#/agenda' : '#/e/citas', icon: 'calendar-clock' }));
      if (verBloque('juicios', 'panel:juicios')) derecha.push(seccion('Juicios y vistas', listaItems(juicios.map((j) => item({
          href: `#/e/juicios/${j.id}`,
          fecha: fRel(j.fecha),
          texto: esc(j.tipo),
          sub: esc([j.juzgado, j.sala && `Sala ${j.sala}`, expNumero(j.expediente_id)].filter(Boolean).join(' · ')),
          extra: `<span class="badge ${diasHasta(j.fecha) <= 2 ? 'warn' : 'info'}">${enDias(diasHasta(j.fecha))}</span>`,
        })), 'Sin señalamientos en los próximos 30 días.'), { href: '#/e/juicios', icon: 'scale' }));
      if (verBloque('documentos', 'panel:documentos')) derecha.push(seccion('Documentos que caducan', listaItems(docs.map((d) => item({
          href: `#/e/documentos/${d.id}`,
          fecha: `${fRel(d.caducidad)}${d.caducidad < h ? ' · caducado' : ''}`,
          texto: esc(d.nombre),
          sub: esc([d.categoria, refTxt(D, 'clientes', d.cliente_id)].filter(Boolean).join(' · ')),
          clase: urgencia(d.caducidad),
        })), 'Ningún documento caduca en los próximos 30 días.'), { icon: 'paperclip' }));
      if (vencidas.length && verBloque('facturas', 'panel:facturas')) derecha.push(seccion('Minutas vencidas', listaItems(vencidas.map((f) => item({
          href: `#/e/facturas/${f.id}`,
          fecha: `${fCorta(f.vencimiento)} · vencida`,
          texto: `${esc(f.numero)} · ${esc(refTxt(D, 'clientes', f.cliente_id))}`,
          sub: f.recordatorios ? esc(`Reclamada ${f.recordatorios === 1 ? '1 vez' : `${f.recordatorios} veces`}${f.recordatorio_ultimo ? ` · última, ${fFecha(f.recordatorio_ultimo)}` : ''}`) : t('Sin reclamar · ábrela para enviar un recordatorio'),
          clase: 'vencido',
          extra: `<span class="badge danger">${esc(fDinero(f.a_pagar))}</span>`,
        })), ''), { icon: 'receipt' }));
      // Si una columna queda vacía, la otra ocupa todo el ancho
      const cols = [izquierda, derecha].filter((c) => c.length);
      if (!cols.length) return `<p class="nota">${ico('settings', 'sm')}<span>Has ocultado todos los bloques del panel. Puedes volver a mostrarlos en <a href="#/perfil?seccion=apartados">Configuración</a>.</span></p>`;
      return `<div class="panel-cols ${cols.length === 1 ? 'una' : ''}">${cols.map((c) => `<div class="panel-col">${c.join('')}</div>`).join('')}</div>`;
    })()}
    <div class="crear-menu" id="crearMenu" hidden>
      ${moduloVisible('citas') ? `<a href="#/e/citas/nuevo">${ico('calendar-clock')}Nueva cita</a>` : ''}
      <a href="#/e/clientes/nuevo">${ico('user')}Nuevo cliente</a>
      <a href="#/e/expedientes/nuevo">${ico('folder-open')}Nuevo asunto</a>
    </div>
    <button type="button" class="fab" id="fabCrear" aria-label="Crear" aria-expanded="false" aria-controls="crearMenu">${ico('plus')}</button>`;

  // Botón flotante (móvil): abre el menú para crear cita, cliente o asunto.
  const fab = $('#fabCrear', el);
  const menuCrear = $('#crearMenu', el);
  const cerrarCrear = () => { menuCrear.hidden = true; fab.setAttribute('aria-expanded', 'false'); };
  fab.onclick = (ev) => {
    ev.stopPropagation();
    const abrir = menuCrear.hidden;
    menuCrear.hidden = !abrir;
    fab.setAttribute('aria-expanded', String(abrir));
    if (abrir) $('a', menuCrear).focus();
  };
  el.addEventListener('click', (ev) => { if (!menuCrear.hidden && !menuCrear.contains(ev.target)) cerrarCrear(); });
  menuCrear.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { cerrarCrear(); fab.focus(); } });

  // Interacción firma: el plazo marcado como hecho sale de la lista y el contador se actualiza.
  for (const b of $$('[data-completar]', el)) {
    b.onclick = async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      b.disabled = true;
      try {
        await api(`/plazos/${b.dataset.completar}`, { method: 'PUT', body: { completado: true } });
        invalidar('plazos');
        const fila = b.closest('.item');
        fila.style.height = `${fila.offsetHeight}px`;
        fila.getBoundingClientRect();
        fila.classList.add('saliendo');
        fila.style.height = '0px';
        const cuenta = $('#cuentaVencidos', el);
        if (cuenta && b.dataset.vencido === '1') {
          const n = Math.max(0, Number(cuenta.textContent) - 1);
          cuenta.textContent = n;
          cuenta.classList.toggle('danger', n > 0);
          $('#etqVencidos', el).textContent = n === 1 ? 'Plazo vencido' : 'Plazos vencidos';
        }
        toast('Plazo marcado como hecho');
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        setTimeout(() => render({ mantenerScroll: true }), reduce ? 0 : 240);
      } catch (e) {
        toast(e.message, 'error');
        b.disabled = false;
      }
    };
  }
}


// ===================== Desplegables y confirmaciones con el diseño de Venia =====================
// Los <select> siguen siendo los de siempre (formularios, valores, eventos «change»), pero en el ordenador
// su lista se abre con el estilo de la app en lugar de la del sistema. En el móvil se usa la nativa,
// que es más cómoda con el dedo.
const conRaton = matchMedia('(hover: hover) and (pointer: fine)');
let listaAbierta = null;

function cerrarLista({ foco = true } = {}) {
  if (!listaAbierta) return;
  const { pop, select } = listaAbierta;
  listaAbierta = null;
  pop.remove();
  select.classList.remove('select-abierto');
  select.setAttribute('aria-expanded', 'false');
  if (foco) select.focus({ preventScroll: true });
}

function abrirLista(select) {
  if (listaAbierta?.select === select) return cerrarLista();
  cerrarLista({ foco: false });
  const opciones = [...select.options];
  const pop = document.createElement('div');
  pop.className = 'lista-select';
  pop.setAttribute('role', 'listbox');
  const larga = opciones.filter((o) => !o.hidden).length > 10;
  pop.innerHTML = `${larga ? `<div class="ls-buscar">${ico('search', 'sm')}<input type="search" placeholder="${esc(t('Buscar…'))}" aria-label="${esc(t('Buscar'))}" autocomplete="off" spellcheck="false"></div>` : ''}
    <div class="ls-opciones">${opciones.map((o, i) => (o.hidden ? '' : `<div class="ls-opcion ${o.disabled ? 'deshabilitada' : ''} ${!o.value ? 'vacia' : ''}" role="option" data-i="${i}" aria-selected="${o.selected}">${o.selected ? ico('check', 'sm') : '<span class="ls-hueco"></span>'}<span>${esc(o.textContent.trim() || '—')}</span></div>`)).join('')}</div>`;
  document.body.append(pop);
  // En la capa superior del navegador: por encima de cualquier ventana (dialog) abierta
  if (pop.showPopover) { pop.setAttribute('popover', 'manual'); pop.showPopover(); }
  select.classList.add('select-abierto');
  select.setAttribute('aria-expanded', 'true');
  listaAbierta = { pop, select };

  // Debajo del desplegable (o encima si no cabe), con su mismo ancho como mínimo
  const r = select.getBoundingClientRect();
  pop.style.minWidth = `${r.width}px`;
  const alto = Math.min(pop.offsetHeight, 340);
  const abajo = innerHeight - r.bottom - 8;
  pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
  pop.style.top = abajo >= alto || abajo >= r.top ? `${r.bottom + 6}px` : `${Math.max(8, r.top - alto - 6)}px`;
  pop.style.maxHeight = `${Math.max(160, abajo >= alto || abajo >= r.top ? abajo - 6 : r.top - 14)}px`;

  const items = [...pop.querySelectorAll('.ls-opcion')];
  const visibles = () => items.filter((x) => !x.hidden && !x.classList.contains('deshabilitada'));
  let activo = items.find((x) => x.getAttribute('aria-selected') === 'true') || visibles()[0];
  const marcar = (x) => {
    activo?.classList.remove('activa');
    activo = x;
    if (x) { x.classList.add('activa'); x.scrollIntoView({ block: 'nearest' }); }
  };
  marcar(activo);
  const elegir = (x) => {
    if (!x || x.classList.contains('deshabilitada')) return;
    const i = Number(x.dataset.i);
    const cambia = select.selectedIndex !== i;
    select.selectedIndex = i;
    cerrarLista();
    if (cambia) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  pop.addEventListener('mousedown', (ev) => { if (!ev.target.closest('input')) ev.preventDefault(); });
  pop.addEventListener('click', (ev) => elegir(ev.target.closest('.ls-opcion')));
  pop.addEventListener('mousemove', (ev) => { const x = ev.target.closest('.ls-opcion'); if (x && x !== activo && !x.classList.contains('deshabilitada')) marcar(x); });
  const buscar = pop.querySelector('.ls-buscar input');
  if (buscar) {
    buscar.addEventListener('input', () => {
      const q = norm(buscar.value);
      for (const x of items) x.hidden = !!q && !norm(x.textContent).includes(q);
      marcar(visibles()[0]);
    });
    buscar.addEventListener('keydown', (ev) => teclas(ev, true));
    setTimeout(() => buscar.focus(), 0);
  }
  listaAbierta.teclas = (ev) => teclas(ev, false);
  function teclas(ev, enBuscador) {
    const v = visibles();
    const i = v.indexOf(activo);
    if (ev.key === 'ArrowDown') { ev.preventDefault(); marcar(v[Math.min(v.length - 1, i + 1)]); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); marcar(v[Math.max(0, i - 1)]); }
    else if (ev.key === 'Home' && !enBuscador) { ev.preventDefault(); marcar(v[0]); }
    else if (ev.key === 'End' && !enBuscador) { ev.preventDefault(); marcar(v.at(-1)); }
    else if (ev.key === 'Enter' || (ev.key === ' ' && !enBuscador)) { ev.preventDefault(); elegir(activo); }
    else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrarLista(); }
    else if (ev.key === 'Tab') cerrarLista({ foco: false });
    else if (!enBuscador && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) {
      // Escribir una letra salta a la primera opción que empieza por ella
      const letra = norm(ev.key);
      const x = v.slice(i + 1).concat(v.slice(0, i + 1)).find((o) => norm(o.textContent.trim()).startsWith(letra));
      if (x) marcar(x);
    }
  }
}

document.addEventListener('mousedown', (ev) => {
  const select = ev.target.closest('select');
  if (select && conRaton.matches && !select.multiple && !select.disabled && ev.button === 0) {
    ev.preventDefault(); // sin la lista del sistema
    select.focus({ preventScroll: true });
    abrirLista(select);
    return;
  }
  if (listaAbierta && !ev.target.closest('.lista-select')) cerrarLista({ foco: false });
}, true);
document.addEventListener('keydown', (ev) => {
  if (listaAbierta) {
    // El buscador de la lista tiene sus propias teclas (allí el espacio se escribe, no elige)
    if (ev.target === listaAbierta.select || (listaAbierta.pop.contains(ev.target) && ev.target.tagName !== 'INPUT')) listaAbierta.teclas(ev);
    return;
  }
  const select = ev.target.closest?.('select');
  if (!select || !conRaton.matches || select.multiple || select.disabled) return;
  if (ev.key === ' ' || ev.key === 'Enter' || (ev.altKey && ev.key === 'ArrowDown') || ev.key === 'F4') {
    ev.preventDefault();
    abrirLista(select);
  }
}, true);
addEventListener('resize', () => cerrarLista({ foco: false }));
addEventListener('scroll', (ev) => { if (listaAbierta && !listaAbierta.pop.contains(ev.target)) cerrarLista({ foco: false }); }, true);
addEventListener('hashchange', () => cerrarLista({ foco: false }));

// ===================== Calendario con el diseño de Venia (ordenador) =====================
// Los campos de fecha siguen siendo los de siempre (se puede escribir la fecha, valores y eventos iguales),
// pero en el ordenador, al pulsarlos, se abre este calendario en lugar del del sistema. En el móvil, el nativo.
let calAbierto = null;
const esFecha = (el) => el?.tagName === 'INPUT' && (el.type === 'date' || el.type === 'datetime-local');
const isoDe = (y, m, d) => new Date(Date.UTC(y, m, d, 12)).toISOString().slice(0, 10);
const sumarDiasIso = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const sumarMesesIso = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return isoDe(y, m - 1 + n, Math.min(d, ultimo));
};
const localeCal = () => (S.user?.preferencias?.idioma === 'en' ? 'en-GB' : 'es-ES');
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function cerrarCalendario({ foco = true } = {}) {
  if (!calAbierto) return;
  const { pop, input } = calAbierto;
  calAbierto.limpiar?.();
  calAbierto = null;
  pop.remove();
  input.classList.remove('fecha-abierta');
  input.setAttribute('aria-expanded', 'false');
  if (foco) input.focus({ preventScroll: true });
}

function abrirCalendario(input) {
  if (calAbierto?.input === input) return cerrarCalendario();
  cerrarCalendario({ foco: false });
  cerrarLista({ foco: false });
  const conHora = input.type === 'datetime-local';
  const min = (input.min || '').slice(0, 10);
  const max = (input.max || '').slice(0, 10);
  const fuera = (iso) => (min && iso < min) || (max && iso > max);
  // Estado: día elegido, día resaltado (teclado), mes que se ve y hora
  const desdeValor = () => {
    const v = input.value;
    return { sel: v ? v.slice(0, 10) : '', hora: conHora && v ? v.slice(11, 16) : '' };
  };
  let { sel, hora } = desdeValor();
  if (conHora && !hora) {
    // Sin hora todavía: la próxima hora en punto (entre las 9 y las 19)
    const h = Number(ahora().slice(11, 13)) + 1;
    hora = `${pad(Math.min(19, Math.max(9, h)))}:00`;
  }
  let activo = sel || hoy();
  let vista = activo.slice(0, 7);

  const pop = document.createElement('div');
  pop.className = `sf-pop${conHora ? ' con-hora' : ''}`;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', t(conHora ? 'Elegir fecha y hora' : 'Elegir fecha'));
  document.body.append(pop);
  if (pop.showPopover) { pop.setAttribute('popover', 'manual'); pop.showPopover(); }
  input.classList.add('fecha-abierta');
  input.setAttribute('aria-expanded', 'true');
  calAbierto = { pop, input };

  const loc = localeCal();
  // Lunes a domingo (1 de enero de 2024 fue lunes)
  const semana = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(loc, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i, 12))));
  const largo = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const minutos = [...new Set([...Array.from({ length: 12 }, (_, i) => pad(i * 5)), hora.slice(3, 5)])].sort();

  function pintar() {
    const [y, m] = vista.split('-').map(Number);
    const primero = new Date(Date.UTC(y, m - 1, 1, 12));
    const inicio = sumarDiasIso(isoDe(y, m - 1, 1), -((primero.getUTCDay() + 6) % 7));
    const h = hoy();
    const dias = Array.from({ length: 42 }, (_, i) => sumarDiasIso(inicio, i));
    const titulo = mayus(new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(primero));
    pop.innerHTML = `
      <div class="sf-cab">
        <button type="button" class="sf-nav" data-mes="-1" aria-label="${esc(t('Mes anterior'))}">${ico('chevron-left', 'sm')}</button>
        <strong class="sf-titulo" aria-live="polite">${esc(titulo)}</strong>
        <button type="button" class="sf-nav" data-mes="1" aria-label="${esc(t('Mes siguiente'))}">${ico('chevron-right', 'sm')}</button>
      </div>
      <div class="sf-semana" aria-hidden="true">${semana.map((d) => `<span>${esc(d)}</span>`).join('')}</div>
      <div class="sf-rejilla" role="grid">${dias.map((d) => {
        const cls = [d.slice(0, 7) !== vista && 'fuera-mes', d === h && 'hoy', d === sel && 'elegido', d === activo && 'activo'].filter(Boolean).join(' ');
        return `<button type="button" class="sf-dia ${cls}" data-dia="${d}" tabindex="-1" ${fuera(d) ? 'disabled' : ''} aria-pressed="${d === sel}" aria-label="${esc(largo.format(new Date(`${d}T12:00:00Z`)))}">${Number(d.slice(8, 10))}</button>`;
      }).join('')}</div>
      ${conHora ? `<div class="sf-hora">${ico('clock', 'sm')}<span>${esc(t('Hora'))}</span>
        <select data-hora aria-label="${esc(t('Hora'))}">${Array.from({ length: 24 }, (_, i) => pad(i)).map((x) => `<option ${x === hora.slice(0, 2) ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <span class="sf-dos-puntos">:</span>
        <select data-minuto aria-label="${esc(t('Minutos'))}">${minutos.map((x) => `<option ${x === hora.slice(3, 5) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>` : ''}
      <div class="sf-pie">
        <button type="button" class="btn small" data-cal="hoy">${esc(t('Hoy'))}</button>
        ${input.required ? '' : `<button type="button" class="btn small ghost" data-cal="borrar">${esc(t('Borrar'))}</button>`}
        ${conHora ? `<button type="button" class="btn small primary" data-cal="aceptar" ${sel ? '' : 'disabled'}>${esc(t('Aceptar'))}</button>` : ''}
      </div>`;
  }

  // Pasa el valor al campo y avisa como si lo hubiera escrito el usuario
  function aplicar(valor) {
    const cambia = input.value !== valor;
    input.value = valor;
    cerrarCalendario();
    if (cambia) {
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  const elegirDia = (d) => {
    if (fuera(d)) return;
    if (!conHora) return aplicar(d);
    sel = d;
    activo = d;
    vista = d.slice(0, 7);
    pintar();
  };
  const mover = (d) => {
    if (fuera(d)) return;
    activo = d;
    vista = d.slice(0, 7);
    pintar();
  };

  pop.addEventListener('mousedown', (ev) => { if (!ev.target.closest('select')) ev.preventDefault(); });
  pop.addEventListener('click', (ev) => {
    const dia = ev.target.closest('[data-dia]');
    if (dia && !dia.disabled) return elegirDia(dia.dataset.dia);
    const nav = ev.target.closest('[data-mes]');
    if (nav) {
      activo = sumarMesesIso(activo, Number(nav.dataset.mes));
      vista = activo.slice(0, 7);
      return pintar();
    }
    const accion = ev.target.closest('[data-cal]')?.dataset.cal;
    if (accion === 'hoy') return elegirDia(hoy());
    if (accion === 'borrar') return aplicar('');
    if (accion === 'aceptar' && sel) aplicar(`${sel}T${hora}`);
  });
  pop.addEventListener('change', (ev) => {
    if (ev.target.matches('[data-hora]')) hora = `${ev.target.value}:${hora.slice(3, 5)}`;
    if (ev.target.matches('[data-minuto]')) hora = `${hora.slice(0, 2)}:${ev.target.value}`;
  });
  // Si se escribe la fecha en el campo con el calendario abierto, el calendario la sigue
  const alEscribir = () => {
    const v = desdeValor();
    if (!v.sel) return;
    sel = v.sel;
    activo = v.sel;
    vista = v.sel.slice(0, 7);
    if (conHora && v.hora) hora = v.hora;
    pintar();
  };
  input.addEventListener('input', alEscribir);
  calAbierto.limpiar = () => input.removeEventListener('input', alEscribir);
  calAbierto.teclas = (ev) => {
    if (ev.target.closest?.('.sf-hora')) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrarCalendario(); }
      return;
    }
    const pasos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (ev.key in pasos && !ev.altKey) { ev.preventDefault(); mover(sumarDiasIso(activo, pasos[ev.key])); }
    else if (ev.key === 'PageUp' || ev.key === 'PageDown') { ev.preventDefault(); mover(sumarMesesIso(activo, ev.key === 'PageUp' ? -1 : 1)); }
    else if (ev.key === 'Home') { ev.preventDefault(); mover(sumarDiasIso(activo, -((new Date(`${activo}T12:00:00Z`).getUTCDay() + 6) % 7))); }
    else if (ev.key === 'End') { ev.preventDefault(); mover(sumarDiasIso(activo, 6 - ((new Date(`${activo}T12:00:00Z`).getUTCDay() + 6) % 7))); }
    else if (ev.key === 'Enter') {
      ev.preventDefault();
      if (!conHora) elegirDia(activo);
      else if (sel === activo) aplicar(`${sel}T${hora}`);
      else elegirDia(activo);
    } else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrarCalendario(); }
    else if (ev.key === 'Tab') cerrarCalendario({ foco: false });
  };
  pintar();

  // Debajo del campo (o encima si no cabe)
  const r = input.getBoundingClientRect();
  const alto = pop.offsetHeight;
  const ancho = pop.offsetWidth;
  const abajo = innerHeight - r.bottom - 8;
  pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ancho - 8))}px`;
  pop.style.top = abajo >= alto || abajo >= r.top ? `${r.bottom + 6}px` : `${Math.max(8, r.top - alto - 6)}px`;
  pop.style.transformOrigin = abajo >= alto || abajo >= r.top ? 'top left' : 'bottom left';
}

document.addEventListener('mousedown', (ev) => {
  const input = ev.target.closest?.('input');
  if (esFecha(input) && conRaton.matches && !input.disabled && !input.readOnly && ev.button === 0) {
    // El icono del calendario abre y cierra; el resto del campo abre (y deja escribir la fecha)
    const r = input.getBoundingClientRect();
    if (ev.clientX > r.right - 40) ev.preventDefault();
    input.focus({ preventScroll: true });
    if (calAbierto?.input === input && ev.clientX <= r.right - 40) return;
    abrirCalendario(input);
    return;
  }
  if (calAbierto && !ev.target.closest('.sf-pop') && !ev.target.closest('.lista-select')) cerrarCalendario({ foco: false });
}, true);
// Sin el calendario del sistema (Firefox lo abre al pulsar el campo)
document.addEventListener('click', (ev) => {
  const input = ev.target.closest?.('input');
  if (esFecha(input) && conRaton.matches) ev.preventDefault();
}, true);
document.addEventListener('keydown', (ev) => {
  if (calAbierto) {
    if (listaAbierta) return; // la lista de horas o minutos tiene el teclado
    if (ev.target === calAbierto.input || calAbierto.pop.contains(ev.target)) calAbierto.teclas(ev);
    return;
  }
  const input = ev.target.closest?.('input');
  if (!esFecha(input) || !conRaton.matches || input.disabled || input.readOnly) return;
  if ((ev.altKey && ev.key === 'ArrowDown') || ev.key === 'F4') {
    ev.preventDefault();
    abrirCalendario(input);
  }
}, true);
addEventListener('resize', () => cerrarCalendario({ foco: false }));
addEventListener('scroll', (ev) => { if (calAbierto && !calAbierto.pop.contains(ev.target) && !ev.target.closest?.('.lista-select')) cerrarCalendario({ foco: false }); }, true);
addEventListener('hashchange', () => cerrarCalendario({ foco: false }));

// Confirmación con el diseño de la app (en lugar de la ventana del navegador). Devuelve true o false.
// Cerrar uno o varios asuntos: pasan a «Cerrado» (se pueden reabrir editándolos). Avisa de lo que queda pendiente.
async function cerrarAsuntos(lista, alTerminar) {
  const abiertos = lista.filter((r) => !['Cerrado', 'Archivado'].includes(r.estado));
  if (!abiertos.length) return;
  let D = null;
  try { D = await datos(); } catch { /* sin avisos */ }
  const ids = new Set(abiertos.map((r) => r.id));
  const plazos = D ? D.plazos.filter((x) => ids.has(x.expediente_id) && !x.completado).length : 0;
  const pendiente = D ? D.facturas.filter((f) => ids.has(f.expediente_id) && f.estado === 'Emitida').reduce((a, f) => a + pendienteFactura(D, f), 0) : 0;
  const n = abiertos.length;
  const avisos = [
    plazos ? (plazos === 1 ? 'Tiene 1 plazo sin hacer.' : `Tienen ${plazos} plazos sin hacer.`) : '',
    pendiente > 0 ? `Quedan ${fDinero(pendiente)} por cobrar.` : '',
  ].filter(Boolean).map((x) => t(x)).join(' ');
  const pregunta = n === 1 ? `${t('¿Cerrar el asunto')} «${nombre('expedientes', abiertos[0], false)}»?` : `${t('¿Cerrar')} ${n} ${t('asuntos')}?`;
  if (!(await confirmar(`${pregunta} ${avisos} ${t(n === 1 ? 'Puedes reabrirlo cambiando su estado.' : 'Puedes reabrirlos cambiando su estado.')}`.replace(/\s+/g, ' '), { boton: n === 1 ? 'Cerrar asunto' : 'Cerrar asuntos' }))) return;
  let bien = 0;
  for (const r of abiertos) {
    try { await api(`/expedientes/${r.id}`, { method: 'PUT', body: { estado: 'Cerrado' } }); bien++; } catch (err) { toast(err.message, 'error'); }
  }
  invalidar('expedientes');
  if (bien) toast(bien === 1 ? 'Asunto cerrado' : `${bien} asuntos cerrados`);
  alTerminar?.();
}

function confirmar(texto, { boton, peligro } = {}) {
  const borrar = /^(¿borrar|delete|¿desconectar|disconnect)/i.test(texto);
  peligro ??= borrar;
  boton ??= borrar ? (/desconectar|disconnect/i.test(texto) ? 'Desconectar' : 'Borrar') : 'Continuar';
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo confirmar';
    dlg.setAttribute('aria-labelledby', 'confTexto');
    dlg.innerHTML = `
      <form method="dialog">
        <div class="conf-cuerpo">
          <span class="conf-icono ${peligro ? 'peligro' : ''}">${ico(peligro ? 'triangle-alert' : 'circle-check')}</span>
          <p id="confTexto">${esc(texto)}</p>
        </div>
        <div class="dialogo-acciones">
          <button class="btn" value="no" type="submit">Cancelar</button>
          <button class="btn ${peligro ? 'danger-solido' : 'primary'}" value="si" type="submit">${esc(boton)}</button>
        </div>
      </form>`;
    document.body.append(dlg);
    dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close('no'); });
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'si'); dlg.remove(); });
    dlg.showModal();
    dlg.querySelector(peligro ? 'button[value="no"]' : 'button[value="si"]').focus();
  });
}

// ===================== Agenda =====================
function eventosAgenda(D) {
  return [
    ...(moduloVisible('citas') ? D.citas : []).filter((c) => c.fecha).map((c) => ({
      tipo: 'cita', fecha: c.fecha, hora: c.fecha.slice(11, 16), titulo: c.titulo, href: `#/e/citas/${c.id}`, origen: c.origen,
      sub: [refTxt(D, 'clientes', c.cliente_id), c.lugar].filter(Boolean).join(' · '),
    })),
    ...(moduloVisible('juicios') ? D.juicios : []).filter((j) => j.fecha).map((j) => ({
      tipo: 'juicio', fecha: j.fecha, hora: j.fecha.slice(11, 16), titulo: j.tipo, href: `#/e/juicios/${j.id}`, origen: j.origen,
      sub: [refTxt(D, 'expedientes', j.expediente_id), j.juzgado, j.sala && `Sala ${j.sala}`].filter(Boolean).join(' · '),
    })),
    ...(moduloVisible('plazos') ? D.plazos : []).filter((p) => p.fecha).map((p) => ({
      tipo: 'plazo', fecha: p.fecha, hora: '', titulo: p.descripcion, href: `#/e/plazos/${p.id}`, hecho: !!p.completado, origen: p.origen,
      sub: refTxt(D, 'expedientes', p.expediente_id),
    })),
    ...(D.externos || []).map((o) => eventoExterno(o, nombreCal(D.calendario))),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Cita importada del calendario externo: no se edita en el ERP; el enlace lleva a su día en la agenda.
function eventoExterno(o, origen) {
  const dia = o.inicio.slice(0, 10);
  const horas = o.todo_el_dia ? 'Todo el día' : `${o.inicio.slice(11, 16)}${o.fin && o.fin.slice(0, 10) === dia ? `–${o.fin.slice(11, 16)}` : ''}`;
  return {
    tipo: 'externo', id: o.id, uid: o.uid, nota: o.nota || '', todoElDia: !!o.todo_el_dia, todo_el_dia: o.todo_el_dia, inicio: o.inicio,
    fecha: o.inicio, hora: o.todo_el_dia ? '' : horas, titulo: o.titulo, lugar: o.lugar,
    href: `#/agenda?m=${dia.slice(0, 7)}&d=${dia}`, sub: [origen, horas, o.lugar].filter(Boolean).join(' · '),
  };
}

// ===================== Calendario externo (Outlook o Google) =====================
const PROVEEDORES_CAL = {
  outlook: {
    nombre: 'Outlook',
    largo: 'Outlook / Microsoft 365',
    detalle: 'Cuenta de empresa o personal',
    placeholder: 'https://outlook.office365.com/owa/calendar/…/calendar.ics',
    pasos: [
      'Abre Outlook en la web (<strong>outlook.office.com</strong>) con la cuenta del despacho.',
      'Entra en <strong>Configuración</strong> (la rueda dentada) → <strong>Calendario</strong> → <strong>Calendarios compartidos</strong>.',
      'En <strong>Publicar un calendario</strong>, elige tu calendario y el permiso <strong>«Puede ver todos los detalles»</strong> y pulsa <strong>Publicar</strong>.',
      'Copia el vínculo <strong>ICS</strong> (no el HTML) y pégalo aquí debajo.',
    ],
    nota: 'Si no te aparece «Publicar un calendario», el administrador de Microsoft 365 de tu empresa lo tiene desactivado y tendrás que pedirle que lo active.',
    pasosEn: [
      'Open Outlook on the web (<strong>outlook.office.com</strong>) with your practice account.',
      'Go to <strong>Settings</strong> (the gear icon) → <strong>Calendar</strong> → <strong>Shared calendars</strong>.',
      'Under <strong>Publish a calendar</strong>, choose your calendar and the <strong>“Can view all details”</strong> permission, then press <strong>Publish</strong>.',
      'Copy the <strong>ICS</strong> link (not the HTML one) and paste it below.',
    ],
    notaEn: 'If you do not see “Publish a calendar”, your company’s Microsoft 365 administrator has turned it off and you will need to ask them to enable it.',
  },
  google: {
    nombre: 'Google',
    largo: 'Google Calendar',
    detalle: 'Cuenta de Google o Google Workspace',
    placeholder: 'https://calendar.google.com/calendar/ical/…/private-…/basic.ics',
    pasos: [
      'Abre Google Calendar en un ordenador (<strong>calendar.google.com</strong>); desde la app del móvil no se puede.',
      'Pulsa la rueda dentada → <strong>Configuración</strong>.',
      'En la columna de la izquierda, dentro de <strong>Configuración de mis calendarios</strong>, elige tu calendario.',
      'Baja hasta <strong>Integrar el calendario</strong> y copia la <strong>Dirección secreta en formato iCal</strong>. Pégala aquí debajo.',
    ],
    nota: 'Usa la dirección <strong>secreta</strong>, no la pública. Si tu cuenta es de Google Workspace y no aparece, el administrador la tiene desactivada.',
    pasosEn: [
      'Open Google Calendar on a computer (<strong>calendar.google.com</strong>); it cannot be done from the phone app.',
      'Press the gear icon → <strong>Settings</strong>.',
      'In the left column, under <strong>Settings for my calendars</strong>, choose your calendar.',
      'Scroll down to <strong>Integrate calendar</strong> and copy the <strong>Secret address in iCal format</strong>. Paste it below.',
    ],
    notaEn: 'Use the <strong>secret</strong> address, not the public one. If your account is Google Workspace and it does not appear, your administrator has turned it off.',
  },
};
const nombreCal = (est) => PROVEEDORES_CAL[est?.proveedor]?.nombre || 'Calendario';

// Selector de proveedor con sus pasos y el campo del enlace. `est`: estado actual de la conexión.
function conectorCalendario(est) {
  const sel = est?.conectado ? est.proveedor : '';
  return `
    <div class="conector">
      <div class="proveedores" role="radiogroup" aria-label="Elige tu calendario">
        ${Object.entries(PROVEEDORES_CAL).map(([k, p]) => `
          <button type="button" class="proveedor" role="radio" aria-checked="${k === sel}" data-prov="${k}">
            <span class="prov-icono">${ico('calendar-days')}</span>
            <span class="prov-texto"><strong>${p.largo}</strong><small>${p.detalle}</small></span>
            <span class="prov-marca" aria-hidden="true">${ico('check', 'sm')}</span>
          </button>`).join('')}
      </div>
      ${Object.entries(PROVEEDORES_CAL).map(([k, p]) => `
        <div class="prov-pasos" data-pasos="${k}" ${k === sel ? '' : 'hidden'}>
          <ol>${(ING() ? p.pasosEn : p.pasos).map((s) => `<li>${s}</li>`).join('')}</ol>
          <p class="muted">${ING() ? p.notaEn : p.nota}</p>
          <form class="formulario cal-form" novalidate>
            <div class="campo full">
              <label for="calUrl-${k}">Enlace de tu calendario de ${p.nombre}</label>
              <input id="calUrl-${k}" name="url" type="url" inputmode="url" value="${sel === k ? esc(est.url || '') : ''}" placeholder="${esc(p.placeholder)}" autocomplete="off" spellcheck="false" required>
              <small>El enlace es secreto: cualquiera que lo tenga puede ver tu calendario, así que no lo compartas.</small>
            </div>
            <div class="form-acciones"><button class="btn primary" type="submit">${ico('calendar-days')}${sel === k ? 'Guardar enlace' : `Conectar ${p.nombre}`}</button></div>
          </form>
        </div>`).join('')}
    </div>`;
}

function prepararConector(raiz) {
  const opciones = $$('.proveedor', raiz);
  const elegir = (b) => {
    for (const x of opciones) x.setAttribute('aria-checked', String(x === b));
    for (const p of $$('.prov-pasos', raiz)) p.hidden = p.dataset.pasos !== b.dataset.prov;
  };
  opciones.forEach((b, i) => {
    // Muestra los pasos sin abrir el teclado del móvil: primero hay que leerlos
    b.onclick = () => { elegir(b); $(`[data-pasos="${b.dataset.prov}"]`, raiz)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    // Flechas para moverse entre las opciones, como en un grupo de botones de radio
    b.onkeydown = (ev) => {
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(ev.key)) return;
      ev.preventDefault();
      const otro = opciones[(i + (ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : opciones.length - 1)) % opciones.length];
      otro.focus();
      elegir(otro);
    };
  });
  for (const form of $$('.cal-form', raiz)) {
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const proveedor = form.closest('[data-pasos]').dataset.pasos;
      const url = form.elements.namedItem('url').value.trim();
      if (!url) return toast('Pega el enlace de tu calendario', 'error');
      const btn = $('button[type=submit]', form);
      const antes = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('girando');
      btn.innerHTML = `${ico('refresh-cw')}Conectando…`;
      try {
        const r = await api('/outlook', { method: 'PUT', body: { url, proveedor } });
        delete S.cache.calendario;
        toast(`${PROVEEDORES_CAL[proveedor].nombre} conectado: ${r.total} cita${r.total === 1 ? '' : 's'} importada${r.total === 1 ? '' : 's'}`);
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.classList.remove('girando');
        btn.innerHTML = antes;
      }
    };
  }
}

// ----- Festivos (nacionales, autonómicos y locales según Configuración) -----
function festivosAnio(anio) {
  const k = `festivos:${anio}`;
  if (!S.cache[k]) S.cache[k] = api(`/festivos?anios=${anio}`).catch(() => { delete S.cache[k]; return { festivos: [] }; });
  return S.cache[k];
}
async function festivosPorDia(...anios) {
  const por = {};
  for (const r of await Promise.all([...new Set(anios)].map(festivosAnio))) {
    // En inglés, el nombre oficial en inglés que da el servicio de festivos
    for (const f of r.festivos) (por[f.fecha] ||= []).push(ING() && f.nombre_en ? { ...f, nombre: f.nombre_en } : f);
  }
  return por;
}
const AMBITO_FESTIVO = { nacional: 'Nacional', autonomico: 'Autonómico', local: 'Local' };

// Botones para crear algo en un día concreto (cabecera de la agenda y ventana del día)
function accionesDia(dia) {
  const volver = encodeURIComponent(`#/agenda?m=${dia.slice(0, 7)}&d=${dia}`);
  return `
    ${moduloVisible('plazos') ? `<a class="btn" href="#/e/plazos/nuevo?fecha=${dia}&volver=${volver}">${ico('plus')}Plazo</a>` : ''}
    ${moduloVisible('juicios') ? `<a class="btn intermedio" href="#/e/juicios/nuevo?fecha=${dia}T10:00&volver=${volver}">${ico('plus')}Juicio o vista</a>` : ''}
    ${moduloVisible('citas') ? `<a class="btn boton-cita" href="#/e/citas/nuevo?fecha=${dia}T10:00&volver=${volver}">${ico('plus')}Cita</a>` : ''}`;
}

const htmlFestivosDia = (fs = []) => (fs.length ? `<div class="dia-festivos">${fs.map((f) => `
  <span class="festivo-badge">${ico('party-popper', 'sm')}${esc(f.nombre)}<small>${AMBITO_FESTIVO[f.ambito] || ''}</small></span>`).join('')}</div>` : '');

// Grupos de la ventana del día, en orden de importancia; cada uno con su color
const GRUPOS_DIA = [
  { tipo: 'juicio', titulo: 'Juicios y vistas', uno: 'juicio', varios: 'juicios' },
  { tipo: 'plazo', titulo: 'Plazos', uno: 'plazo', varios: 'plazos' },
  { tipo: 'cita', titulo: 'Citas', uno: 'cita', varios: 'citas' },
  { tipo: 'externo', titulo: 'No clasificado', uno: 'sin clasificar', varios: 'sin clasificar' },
];

// Ventana emergente con todo lo de un día. Se abre con doble clic en el calendario o con «Ver día».
async function abrirDia(inicial, { porDia, origen, alCerrar }) {
  document.querySelector('dialog.dia-modal')?.remove();
  const dlg = document.createElement('dialog');
  dlg.className = 'dia-modal';
  dlg.setAttribute('aria-labelledby', 'diaTitulo');
  document.body.append(dlg);
  let dia = inicial;
  let navegando = false;

  const pintar = async () => {
    const fest = await festivosPorDia(Number(dia.slice(0, 4)));
    const evs = porDia[dia] || [];
    const grupos = GRUPOS_DIA.map((g) => ({ ...g, evs: evs.filter((e) => e.tipo === g.tipo) })).filter((g) => g.evs.length);
    const resumen = grupos.map((g) => `${g.evs.length} ${g.evs.length === 1 ? g.uno : g.varios}`).join(' · ');
    const propios = grupos.filter((g) => g.tipo !== 'externo');
    const sinClasificar = grupos.find((g) => g.tipo === 'externo');
    const htmlGrupo = (g) => `
          <section class="dia-grupo">
            <h3><i class="dot ${g.tipo}"></i>${esc(g.titulo)}<span class="cuenta">${g.evs.length}</span></h3>
            <div class="dia-items">${g.evs.map((ev) => item(ev, g.tipo)).join('')}</div>
          </section>`;
    const item = (ev, tipo) => (tipo === 'externo'
      // Cita importada: doble clic (o Intro) para abrirla y añadirle notas
      ? `
              <div class="dia-item externo" role="button" tabindex="0" data-externo="${ev.id}" title="${esc(t('Doble clic para abrirla y añadir notas'))}">
                ${badgeImportado(S.cache.calendarioProveedor || 'outlook', 'mini')}
                <span class="dia-hora">${esc(ev.hora || 'Todo el día')}</span>
                <span class="dia-texto"><strong>${esc(ev.titulo)}</strong>${ev.lugar ? `<small>${esc(ev.lugar)}</small>` : ''}${ev.nota ? `<small class="dia-nota">${ico('sticky-note', 'sm')}<span>${esc(ev.nota)}</span></small>` : ''}</span>
              </div>`
      : `
              <a class="dia-item ${tipo} ${ev.hecho ? 'hecho' : ''}" href="${ev.href}">
                ${ev.origen ? badgeImportado(ev.origen, 'mini') : ''}
                <span class="dia-hora">${esc(ev.hora || (ev.tipo === 'plazo' ? (ev.hecho ? 'Hecho' : 'Vence') : 'Todo el día'))}</span>
                <span class="dia-texto"><strong>${esc(ev.titulo)}</strong>${ev.sub ? `<small>${esc(ev.sub)}</small>` : ''}</span>
              </a>`);
    dlg.innerHTML = `
      <div class="dia-cab">
        <div class="dia-titulo">
          <h2 id="diaTitulo">${esc(cap(fechaLarga(dia)))}${dia === hoy() ? '<span class="badge">Hoy</span>' : ''}</h2>
          <p class="muted">${resumen || 'Nada programado'}</p>
        </div>
        <div class="dia-nav">
          <button class="btn small icono" type="button" data-mover="-1" aria-label="Día anterior">${ico('chevron-left', 'sm')}</button>
          <button class="btn small icono" type="button" data-mover="1" aria-label="Día siguiente">${ico('chevron-right', 'sm')}</button>
          <button class="btn small icono" type="button" data-cerrar aria-label="Cerrar">${ico('x', 'sm')}</button>
        </div>
      </div>
      ${htmlFestivosDia(fest[dia])}
      <div class="dia-cuerpo ${propios.length && sinClasificar ? 'con-lateral' : ''}">
        ${grupos.length ? `
          ${propios.length ? `<div class="dia-principal">${propios.map(htmlGrupo).join('')}</div>` : ''}
          ${sinClasificar ? `<div class="dia-lateral">${htmlGrupo(sinClasificar)}</div>` : ''}` : `<div class="vacio">Nada programado este día.</div>`}
      </div>
      <div class="dia-pie acciones">${accionesDia(dia)}</div>`;
  };
  const mover = async (n) => {
    dia = sumarDias(dia, n);
    await pintar();
    $(`[data-mover="${n}"]`, dlg)?.focus();
  };
  const abrirExterno = (id) => {
    const ev = (porDia[dia] || []).find((x) => x.tipo === 'externo' && String(x.id) === String(id));
    if (ev) dialogoExterno(ev, origen, () => pintar());
  };

  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg) return dlg.close(); // clic en el fondo difuminado
    const b = ev.target.closest('[data-mover]');
    if (b) return mover(Number(b.dataset.mover));
    if (ev.target.closest('[data-cerrar]')) return dlg.close();
    // En el móvil no hay doble clic: un toque abre la cita importada
    const ext = ev.target.closest('[data-externo]');
    if (ext && !conRaton.matches) return abrirExterno(ext.dataset.externo);
    if (ev.target.closest('a[href^="#"]')) { navegando = true; dlg.close(); }
  });
  dlg.addEventListener('dblclick', (ev) => {
    const ext = ev.target.closest('[data-externo]');
    if (ext) abrirExterno(ext.dataset.externo);
  });
  dlg.addEventListener('keydown', (ev) => {
    const ext = ev.target.closest?.('[data-externo]');
    if (ext && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); return abrirExterno(ext.dataset.externo); }
    if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); mover(ev.key === 'ArrowRight' ? 1 : -1); }
  });
  // Si se cambia de pantalla con la ventana abierta (atrás del navegador…), se cierra
  const alNavegar = () => { navegando = true; if (dlg.open) dlg.close(); };
  addEventListener('hashchange', alNavegar);
  dlg.addEventListener('close', () => {
    removeEventListener('hashchange', alNavegar);
    dlg.remove();
    if (!navegando && !dlg.dataset.navegando) alCerrar?.(dia);
  });
  await pintar();
  // Si mientras cargaba se abrió otra ventana del día, esta ya no está en la página
  if (!dlg.isConnected) return;
  dlg.showModal();
  $('[data-cerrar]', dlg)?.focus();
}

// Cita importada de Outlook o Google: sus datos vienen de allí (solo lectura); aquí se le añaden notas propias
// o se pasa a Venia como cita, plazo o juicio (y entonces se puede cambiar todo).
function dialogoExterno(ev, origen, alGuardar) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo externo-dialogo';
  dlg.setAttribute('aria-labelledby', 'extTitulo');
  const fechaTxt = cap(fechaLarga(ev.inicio.slice(0, 10)));
  const volverA = `#/agenda?m=${ev.inicio.slice(0, 7)}&d=${ev.inicio.slice(0, 10)}`;
  const pasar = (e) => `#/e/${e}/nuevo?${new URLSearchParams({ convertir: `externo:${ev.uid}|${ev.inicio}`, volver: volverA })}`;
  const proveedor = S.cache.calendarioProveedor || 'outlook';
  dlg.innerHTML = `
    <form method="dialog" id="fExterno">
      <div class="ext-cab">
        ${badgeImportado(proveedor, 'esquina')}
        <h2 id="extTitulo">${esc(ev.titulo)}</h2>
        <p class="ext-cuando">${ico('clock', 'sm')}<span>${esc(fechaTxt)} · ${esc(ev.hora || t('Todo el día'))}</span></p>
        ${ev.lugar ? `<p class="ext-cuando">${ico('map-pin', 'sm')}<span>${esc(ev.lugar)}</span></p>` : ''}
      </div>
      <div class="campo">
        <label for="extNota">Notas</label>
        <textarea id="extNota" rows="5" maxlength="10000" placeholder="Preparación, documentos que llevar, con quién hablar…">${esc(ev.nota || '')}</textarea>
        <small>Las notas son tuyas y se guardan en Venia. La fecha, la hora y el título se cambian en ${esc(origen)}.</small>
      </div>
      <div class="tipo-agenda ext-tipo">
        <span class="etiqueta-campo">Tipo de registro</span>
        <div class="segmentado" role="group" aria-label="Tipo de registro">
          ${TIPOS_AGENDA.filter(([t]) => moduloVisible(t)).map(([t, txt]) => `<a class="seg-opcion tipo-${t}" href="${pasar(t)}" aria-pressed="false">${esc(txt)}</a>`).join('')}
        </div>
        <small>Todavía no tiene tipo. Al elegirlo pasa a ser una cita, un plazo o un juicio de Venia (con cliente, asunto…). Seguirá indicando que viene de ${esc(origen)}, y allí no cambia nada.</small>
      </div>
      <div class="dialogo-acciones">
        <button class="btn" type="button" data-cerrar-ext>Cerrar</button>
        <button class="btn primary" type="submit" value="guardar">${ico('check', 'sm')}Guardar notas</button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  $('[data-cerrar-ext]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
    // Al pasarla a Venia se cierra también la ventana del día
    if (e.target.closest('a[href^="#"]')) {
      dlg.close();
      const dia = document.querySelector('dialog.dia-modal');
      if (dia) { dia.dataset.navegando = '1'; dia.close(); }
    }
  });
  dlg.addEventListener('close', () => dlg.remove());
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = $('button[type=submit]', form);
    b.disabled = true;
    try {
      const r = await api('/outlook/nota', { method: 'PUT', body: { uid: ev.uid, inicio: ev.inicio, texto: $('#extNota', form).value } });
      ev.nota = r.nota;
      // También en los datos ya cargados, para que se vea sin volver a descargar el calendario
      const cal = await S.cache.calendario;
      const orig = cal?.eventos?.find((x) => x.uid === ev.uid && x.inicio === ev.inicio);
      if (orig) orig.nota = r.nota;
      toast(r.nota ? 'Nota guardada' : 'Nota borrada');
      dlg.close();
      alGuardar?.();
    } catch (err) {
      toast(err.message, 'error');
      b.disabled = false;
    }
  };
  dlg.showModal();
  setTimeout(() => $('#extNota', dlg).focus(), 50);
}

async function vistaAgenda(el, q) {
  const D = await datos();
  const ol = D.calendario;
  const origen = nombreCal(ol);
  const h = hoy();
  const mes = /^\d{4}-\d{2}$/.test(q.m || '') ? q.m : h.slice(0, 7);
  let sel = /^\d{4}-\d{2}-\d{2}$/.test(q.d || '') ? q.d : mes === h.slice(0, 7) ? h : `${mes}-01`;
  const [y, m] = mes.split('-').map(Number);
  const fest = await festivosPorDia(y);
  const porDia = {};
  for (const ev of eventosAgenda(D)) (porDia[ev.fecha.slice(0, 10)] ||= []).push(ev);

  const primero = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const diasMes = new Date(y, m, 0).getDate();
  const prev = sumarMeses(mes, -1);
  const next = sumarMeses(mes, 1);
  let celdas = (ING() ? DIAS_EN : DIAS_ES).map((d) => `<div class="cal-dow">${d}</div>`).join('');
  celdas += '<div class="cal-dia fuera"></div>'.repeat(primero);
  for (let d = 1; d <= diasMes; d++) {
    const iso = `${mes}-${pad(d)}`;
    const evs = porDia[iso] || [];
    const fs = fest[iso] || [];
    celdas += `
      <a class="cal-dia ${iso === h ? 'hoy' : ''} ${iso === sel ? 'sel' : ''} ${fs.length ? 'es-festivo' : ''}" href="#/agenda?m=${mes}&d=${iso}" data-dia="${iso}"${fs.length ? ` title="${esc(fs.map((f) => f.nombre).join(' · '))}"` : ''}>
        <span class="cal-top"><span class="cal-num">${d}</span>${fs.length ? `<span class="cal-festivo">${ico('party-popper', 'sm')}<span class="cal-festivo-nombre">${esc(fs[0].nombre)}${fs.length > 1 ? ` +${fs.length - 1}` : ''}</span><span class="oculto-visual">${t('Festivo')}</span></span>` : ''}</span>
        ${evs.slice(0, 3).map((ev) => `<span class="chip ${ev.tipo} ${ev.hecho ? 'hecho' : ''}">${esc(ev.hora ? `${ev.hora} ` : '')}${esc(ev.titulo)}</span>`).join('')}
        ${evs.length > 3 ? `<span class="mas">+${evs.length - 3} más</span>` : ''}
        ${evs.length ? `<span class="puntos">${evs.slice(0, 4).map((ev) => `<span class="punto ${ev.tipo}"></span>`).join('')}</span>` : ''}
      </a>`;
  }
  el.innerHTML = `
    <div class="page-head">
      <h1>${ico('calendar-days')}Agenda</h1>
      <div class="acciones" id="accionesAgenda">${accionesDia(sel)}</div>
    </div>
    <div class="cal-head">
      <a class="btn small icono" href="#/agenda?m=${prev}" aria-label="Mes anterior">${ico('chevron-left', 'sm')}</a>
      <h2>${(ING() ? MESES_EN : MESES_ES)[m - 1]} ${y}</h2>
      <a class="btn small icono" href="#/agenda?m=${next}" aria-label="Mes siguiente">${ico('chevron-right', 'sm')}</a>
      <a class="btn small" href="#/agenda">Hoy</a>
      <div class="cal-sync">
        ${ol.conectado ? `
          <span class="${ol.error ? 'cal-sync-error' : 'muted'}" title="${esc(ol.error || '')}">${ol.error ? `<span class="solo-ancho">${esc(origen)}: </span>no se pudo actualizar` : `<span class="solo-ancho">${esc(origen)} actualizado </span>${hace(ol.ultima)}`}</span>
          <button class="btn small" id="olSyncAgenda" type="button">${ico('refresh-cw', 'sm')}<span>Sincronizar ${esc(origen)}</span></button>`
        : `<button class="btn small btn-calendario" id="calConectar" type="button" aria-expanded="false" aria-controls="panelConectar">${ico('calendar-days', 'sm')}Conectar tu calendario</button>`}
      </div>
    </div>
    <div class="leyenda">${moduloVisible('citas') ? '<span><i class="dot cita"></i>Citas</span>' : ''}${moduloVisible('juicios') ? '<span><i class="dot juicio"></i>Juicios y vistas</span>' : ''}${moduloVisible('plazos') ? '<span><i class="dot plazo"></i>Plazos</span>' : ''}${ol.conectado ? `<span title="${esc(t('Citas importadas de'))} ${esc(origen)}"><i class="dot externo"></i>Sin clasificar</span>` : ''}<a class="leyenda-ajuste" href="#/perfil?seccion=festivos">Configurar festivos</a><span class="leyenda-pista">Doble clic en un día para verlo entero</span></div>
    ${ol.conectado ? '' : `
      <section class="seccion panel-conectar" id="panelConectar" hidden>
        <div class="seccion-head">
          <h2>${ico('calendar-days')}Conectar tu calendario</h2>
          <button class="btn small icono" id="calCerrar" type="button" aria-label="Cerrar">${ico('x', 'sm')}</button>
        </div>
        <p class="muted">Elige dónde tienes tus citas. Se verán aquí y en el panel, en verde azulado y solo para consultar: se siguen creando y cambiando en tu calendario. Se actualizan solas cada 15 minutos y cuando pulses «Sincronizar».</p>
        ${conectorCalendario(ol)}
      </section>`}
    <div class="calendario">${celdas}</div>
`;

  // Clic: selecciona el día sin recargar (se sombrea la celda). Doble clic, o un toque en el móvil: ventana del día.
  const ctxDia = {
    porDia,
    origen,
    alCerrar: (dia) => (dia.slice(0, 7) === mes ? seleccionar(dia) : go(`#/agenda?m=${dia.slice(0, 7)}&d=${dia}`)),
  };
  const verDia = (dia) => abrirDia(dia, ctxDia);
  const seleccionar = (dia) => {
    sel = dia;
    for (const c of $$('.cal-dia[data-dia]', el)) c.classList.toggle('sel', c.dataset.dia === dia);
    $('#accionesAgenda', el).innerHTML = accionesDia(dia);
    history.replaceState(null, '', `#/agenda?m=${mes}&d=${dia}`);
  };
  let ultimo = { dia: '', t: 0 };
  $('.calendario', el).addEventListener('click', (ev) => {
    const c = ev.target.closest('.cal-dia[data-dia]');
    if (!c || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    const dia = c.dataset.dia;
    // El doble clic se detecta aquí para que también funcione el doble toque en el móvil
    const doble = ultimo.dia === dia && ev.timeStamp - ultimo.t < 450;
    ultimo = doble ? { dia: '', t: 0 } : { dia, t: ev.timeStamp };
    // Teclado (Intro sobre el día ya elegido) y móvil (un toque, las celdas son pequeñas): se abre directamente
    const abrir = doble || movil.matches || (ev.detail === 0 && dia === sel);
    if (dia !== sel) seleccionar(dia);
    if (abrir) verDia(dia);
  });

  // Sin calendario: el botón despliega el selector de Outlook o Google
  const bConectar = $('#calConectar', el);
  const panel = $('#panelConectar', el);
  if (bConectar && panel) {
    const mostrar = (abrir) => {
      panel.hidden = !abrir;
      bConectar.setAttribute('aria-expanded', String(abrir));
      if (abrir) $('.proveedor', panel)?.focus();
      else bConectar.focus();
    };
    bConectar.onclick = () => mostrar(panel.hidden);
    $('#calCerrar', el).onclick = () => mostrar(false);
    prepararConector(panel);
    if (q.conectar) setTimeout(() => mostrar(true), 0);
  }

  // Sincronizar en cualquier momento (además de la actualización automática cada 15 minutos)
  const bSync = $('#olSyncAgenda', el);
  if (bSync) {
    bSync.onclick = async () => {
      bSync.disabled = true;
      bSync.classList.add('girando');
      $('span', bSync).textContent = 'Sincronizando…';
      try {
        const r = await api('/outlook/sincronizar', { method: 'POST' });
        delete S.cache.calendario;
        toast(`${origen} sincronizado: ${r.total} cita${r.total === 1 ? '' : 's'}`);
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
        bSync.disabled = false;
        bSync.classList.remove('girando');
        $('span', bSync).textContent = `Sincronizar ${origen}`;
      }
    };
  }
}

// ===================== Listados =====================
function textoBusqueda(e, r, D) {
  return def(e).fields.map((f) => (f.type === 'ref' ? refTxt(D, f.ref, r[f.name]) : f.type === 'lines' ? (r[f.name] || []).map((l) => l.concepto).join(' ') : r[f.name] ?? '')).join(' ');
}

function celda(e, f, r, D) {
  if (e === 'facturas' && f.name === 'numero') return r.numero ? esc(r.numero) : '<em>Borrador</em>';
  if (e === 'plazos' && f.name === 'completado') return r.completado ? '<span class="badge ok">Hecho</span>' : `<button type="button" class="btn btn-completar" data-completar-fila="${r.id}" title="Marcar como hecho">${ico('check')}<span>Hecho</span></button>`;
  if (e === 'clientes' && f.name === 'activo') return r.activo ? '<span class="badge ok">Activo</span>' : '<span class="badge">Inactivo</span>';
  if (e === 'clientes' && f.name === 'nif' && !r.nif) return `<span class="badge warn">Falta ${r.tipo === 'Empresa' ? 'CIF' : 'DNI'}</span>`;
  if (e === 'gastos' && f.name === 'factura_id') return r.factura_id ? `<span class="badge ok">${esc(refTxt(D, 'facturas', r.factura_id))}</span>` : r.repercutible ? '<span class="badge warn">Por facturar</span>' : '';
  return fmtValor(f, r[f.name], D, true);
}

// ----- Filtros por columna en los listados -----
// Cada columna se filtra según su tipo: lista de casillas (opciones, referencias, sí/no), texto que contiene,
// rango de fechas o de importes. También se puede ordenar. El estado se guarda por listado mientras dure la sesión.
const tipoFiltro = (f) => (['select', 'ref', 'checkbox'].includes(f.type) ? 'lista'
  : f.type === 'date' || f.type === 'datetime' ? 'fechas'
  : f.type === 'money' || f.type === 'number' ? 'rango' : 'texto');
const VACIO = '__vacio__';
// Clave y texto de una fila para un filtro de lista
const claveLista = (f, r) => (f.type === 'checkbox' ? (r[f.name] ? '1' : '0') : r[f.name] == null || r[f.name] === '' ? VACIO : String(r[f.name]));
function textoClave(f, k, D) {
  if (k === VACIO) return '(Vacío)';
  if (f.type === 'checkbox' && f.name === 'activo') return k === '1' ? 'Activo' : 'Inactivo';
  if (f.type === 'checkbox') return k === '1' ? 'Sí' : 'No';
  if (f.type === 'ref') return refTxt(D, f.ref, Number(k)) || '—';
  return k;
}
// Opciones de una columna de lista: las del esquema (todas, aunque no haya filas) y las que aparecen en los datos
function opcionesColumna(f, rows, D) {
  const cuenta = new Map();
  for (const r of rows) { const k = claveLista(f, r); cuenta.set(k, (cuenta.get(k) || 0) + 1); }
  let claves;
  if (f.type === 'select') claves = [...f.options, ...[...cuenta.keys()].filter((k) => k !== VACIO && !f.options.includes(k))];
  else if (f.type === 'checkbox') claves = ['1', '0'];
  else claves = [...cuenta.keys()].filter((k) => k !== VACIO).sort((a, b) => textoClave(f, a, D).localeCompare(textoClave(f, b, D), 'es'));
  if (cuenta.has(VACIO)) claves.push(VACIO);
  return claves.map((k) => ({ clave: k, texto: textoClave(f, k, D), n: cuenta.get(k) || 0 }));
}
function filtroActivo(f, c) {
  if (!c) return false;
  const tipo = tipoFiltro(f);
  if (tipo === 'lista') return !!c.sel;
  if (tipo === 'texto') return !!c.txt;
  return !!(c.desde || c.hasta);
}
function pasaFiltro(f, c, r, D) {
  if (!filtroActivo(f, c)) return true;
  const tipo = tipoFiltro(f);
  const v = r[f.name];
  if (tipo === 'lista') return c.sel.has(claveLista(f, r));
  if (tipo === 'texto') return norm(f.type === 'ref' ? refTxt(D, f.ref, v) : v).includes(norm(c.txt));
  if (tipo === 'fechas') {
    const dia = (v || '').slice(0, 10);
    return !!dia && (!c.desde || dia >= c.desde) && (!c.hasta || dia <= c.hasta);
  }
  const n = Number(v);
  return v != null && v !== '' && (c.desde === '' || c.desde == null || n >= Number(c.desde)) && (c.hasta === '' || c.hasta == null || n <= Number(c.hasta));
}
function valorOrden(f, r, D) {
  const v = r[f.name];
  if (f.type === 'ref') return norm(refTxt(D, f.ref, v));
  if (f.type === 'money' || f.type === 'number') return v == null || v === '' ? -Infinity : Number(v);
  if (f.type === 'checkbox') return v ? 1 : 0;
  return norm(v);
}
const ETIQUETAS_ORDEN = {
  fechas: ['Más antiguo primero', 'Más reciente primero'],
  rango: ['Menor primero', 'Mayor primero'],
  lista: ['A → Z', 'Z → A'],
  texto: ['A → Z', 'Z → A'],
};

function htmlFiltroColumna(f, c, orden, opciones, conOrden = false) {
  const tipo = tipoFiltro(f);
  const [asc, desc] = ETIQUETAS_ORDEN[tipo];
  const botonOrden = (dir, txt) => `<button type="button" class="fc-orden-btn" data-orden="${dir}" aria-pressed="${orden?.campo === f.name && orden.dir === dir}">${ico(dir === 'asc' ? 'arrow-up' : 'arrow-down', 'sm')}${txt}</button>`;
  let cuerpo = '';
  if (tipo === 'lista') {
    const sel = c?.sel;
    cuerpo = `
      ${opciones.length > 8 ? `<div class="buscador fc-buscar">${ico('search', 'sm')}<input type="search" data-fc-buscar placeholder="Buscar…" aria-label="Buscar en la lista"></div>` : ''}
      <div class="fc-botones"><button type="button" class="btn small" data-todas>Todas</button><button type="button" class="btn small" data-ninguna>Ninguna</button></div>
      <div class="fc-lista" role="group" aria-label="${esc(f.label)}">
        ${opciones.map((o) => `<label class="fc-opcion" data-texto="${esc(norm(o.texto))}"><input type="checkbox" value="${esc(o.clave)}" ${!sel || sel.has(o.clave) ? 'checked' : ''}><span>${esc(o.texto)}</span><small>${o.n}</small></label>`).join('')}
      </div>`;
  } else if (tipo === 'texto') {
    cuerpo = `<input type="search" data-fc-txt placeholder="Contiene…" aria-label="${esc(f.label)} contiene" value="${esc(c?.txt || '')}">`;
  } else {
    const tipoInput = tipo === 'fechas' ? 'date' : 'number" inputmode="decimal" step="0.01';
    cuerpo = `
      <div class="fc-rango">
        <label>${tipo === 'fechas' ? 'Desde' : 'Mín.'}<input type="${tipoInput}" data-fc-desde value="${esc(c?.desde ?? '')}"></label>
        <label>${tipo === 'fechas' ? 'Hasta' : 'Máx.'}<input type="${tipoInput}" data-fc-hasta value="${esc(c?.hasta ?? '')}"></label>
      </div>`;
  }
  return `
    <div class="fc-cab"><strong>${esc(f.label)}</strong></div>
    ${conOrden ? `<div class="fc-orden">${botonOrden("asc", asc)}${botonOrden("desc", desc)}</div>` : ""}
    <div class="fc-cuerpo">${cuerpo}</div>
    <div class="fc-pie"><button type="button" class="btn small" data-limpiar ${filtroActivo(f, c) ? '' : 'disabled'}>${ico('filter-x', 'sm')}Quitar filtro</button></div>`;
}

// Columnas de un listado que se pueden elegir (todas las de la ficha menos las líneas de factura y las internas)
const columnasPosibles = (e) => [...def(e).fields.filter((f) => f.type !== 'lines' && !f.soloEnlace), ...metaCampos()];
const columnasDe = (e) => {
  const elegidas = (S.user?.preferencias?.columnas?.[e] || []).filter((n) => campo(e, n));
  return elegidas.length ? elegidas : def(e).list;
};

// Atajo junto al título de algunos listados: un filtro de columna con un clic (activado de entrada).
// Marcado = el filtro está puesto; se quita desmarcándolo o con «Quitar filtros», y al revés.
const CERRADOS = ['Cerrado', 'Archivado'];
const ATAJOS_LISTA = {
  clientes: { texto: 'Mostrar solo activos', campo: 'activo', filtro: () => ({ sel: new Set(['1']) }), puesto: (c) => c?.sel?.size === 1 && c.sel.has('1') },
  expedientes: {
    texto: 'Ocultar cerrados', titulo: 'Oculta los asuntos cerrados y archivados', campo: 'estado',
    filtro: () => ({ sel: new Set(campo('expedientes', 'estado').options.filter((o) => !CERRADOS.includes(o)).concat(VACIO)) }),
    puesto: (c) => !!c?.sel && CERRADOS.every((o) => !c.sel.has(o)) && campo('expedientes', 'estado').options.every((o) => CERRADOS.includes(o) || c.sel.has(o)),
  },
  citas: { texto: 'Ocultar pasadas', titulo: 'Solo las citas de hoy en adelante', campo: 'fecha', filtro: () => ({ desde: hoy() }), puesto: (c) => c?.desde === hoy() && !c.hasta },
  juicios: { texto: 'Ocultar pasados', titulo: 'Solo los juicios y vistas de hoy en adelante', campo: 'fecha', filtro: () => ({ desde: hoy() }), puesto: (c) => c?.desde === hoy() && !c.hasta },
  plazos: { texto: 'Ocultar hechos', titulo: 'Oculta los plazos ya hechos', campo: 'completado', filtro: () => ({ sel: new Set(['0']) }), puesto: (c) => c?.sel?.size === 1 && c.sel.has('0') },
};

async function vistaLista(el, e, q = {}) {
  const d = def(e);
  const D = await datos();
  const rows = D[e];
  const cols = columnasDe(e).map((n) => campo(e, n));
  const personalizadas = !!S.user?.preferencias?.columnas?.[e];
  const estado = (S.busqueda[e] ||= { txt: '', col: {}, orden: null });
  estado.col ||= {};
  // De entrada: clientes activos, asuntos sin cerrar, citas y juicios desde hoy, plazos sin hacer
  const atajo = ATAJOS_LISTA[e];
  if (atajo && !estado.iniciado) estado.col[atajo.campo] = atajo.filtro();
  estado.iniciado = true;
  const claveAnchos = `venia-anchos-${e}`;
  if (estado.anchos === undefined) {
    try { estado.anchos = JSON.parse(localStorage.getItem(claveAnchos) || 'null'); } catch { estado.anchos = null; }
  }
  const guardarAnchos = () => {
    try { if (estado.anchos) localStorage.setItem(claveAnchos, JSON.stringify(estado.anchos)); else localStorage.removeItem(claveAnchos); } catch { /* sin almacenamiento */ }
  };
  // Enlaces del panel: ?filtro=Emitida o ?buscar=2026 dejan la lista ya filtrada
  if ('filtro' in q && d.filter) {
    const fF = campo(e, d.filter);
    estado.col[d.filter] = fF?.options.includes(q.filtro) ? { sel: new Set([q.filtro]) } : {};
  }
  if ('buscar' in q) estado.txt = String(q.buscar).slice(0, 100);

  el.innerHTML = `
    <div class="page-head">
      <div class="titulo-lista"><h1>${ico(d.icon)}${esc(d.label)} <span class="cuenta">${rows.length}</span></h1>
        ${atajo ? `<label class="solo-activos" ${atajo.titulo ? `title="${esc(atajo.titulo)}"` : ''}><input type="checkbox" id="soloActivos"> ${esc(atajo.texto)}</label>` : ''}</div>
      ${e === 'plazos' ? `<div class="acciones">
        ${funcion('calculadora', 'plazos') ? `<button type="button" class="btn" data-calcular-plazo>${ico('hourglass')}Calcular plazo</button>` : ''}
        <a class="btn primary ocultar-movil" href="#/e/plazos/nuevo">${ico('plus')}${esc(nuevoTxt(d))}</a>
      </div>` : e === 'documentos' ? `<div class="acciones">
        ${hayHerramientasDoc() ? `<a class="btn" href="#/e/documentos/herramientas" title="Sombrear, imágenes a PDF, pedir documentos al cliente…">${ico('toolbox')}Herramientas</a>` : ''}
        <a class="btn primary ocultar-movil" href="#/e/${e}/nuevo">${ico('plus')}Añadir documento</a>
      </div>` : `<a class="btn primary ocultar-movil" href="#/e/${e}/nuevo">${ico('plus')}${esc(nuevoTxt(d))}</a>`}
    </div>
    <div class="toolbar">
      <div class="buscador">${ico('search', 'sm')}<input type="search" id="buscar" placeholder="Buscar en ${esc(d.label.toLowerCase())}…" value="${esc(estado.txt)}" aria-label="Buscar" enterkeyhint="search"></div>
      <button type="button" class="btn" id="quitarFiltros" hidden>${ico('filter-x', 'sm')}<span>Quitar filtros</span></button>
      <div class="menu-columnas">
        <button type="button" class="btn icono" id="bColumnas" aria-haspopup="true" aria-expanded="false" aria-controls="popColumnas" aria-label="Opciones de la tabla" title="Seleccionar columnas">${ico('ellipsis-vertical')}</button>
        <div class="pop-columnas" id="popColumnas" role="dialog" aria-label="Seleccionar columnas" hidden>
          <div class="pc-cab">${ico('columns-3', 'sm')}<strong>Seleccionar columnas</strong></div>
          <div class="pc-lista">${[...cols, ...columnasPosibles(e).filter((f) => !cols.includes(f))].map((f) => `
            <label class="pc-opcion"><input type="checkbox" value="${f.name}" ${cols.includes(f) ? 'checked' : ''}><span>${esc(f.label)}</span></label>`).join('')}</div>
          <div class="pc-pie">
            <button type="button" class="btn small" data-columnas-serie ${personalizadas ? '' : 'disabled'}>${ico('rotate-ccw', 'sm')}Columnas de serie</button>
          </div>
        </div>
      </div>
    </div>
    <div class="barra-sel" id="barraSel" hidden role="region" aria-label="Acciones con los seleccionados">
      <strong id="selCuenta"></strong>
      <div class="acciones">
        ${e === 'plazos' ? `<button type="button" class="btn btn-completar" data-accion-sel="hecho">${ico('check')}Marcar como hecho</button>
        <button type="button" class="btn small" data-accion-sel="pendiente">${ico('refresh-cw', 'sm')}Marcar como pendiente</button>` : ''}
        ${e === 'clientes' ? `<button type="button" class="btn small" data-accion-sel="inactivo">${ico('x', 'sm')}Marcar como inactivo</button>
        <button type="button" class="btn small" data-accion-sel="activo">${ico('check', 'sm')}Marcar como activo</button>` : ''}
        ${e === 'expedientes' ? `<button type="button" class="btn btn-completar" data-accion-sel="cerrar">${ico('circle-check')}Cerrar asuntos</button>` : ''}
        <button type="button" class="btn small" data-accion-sel="editar">${ico('pencil', 'sm')}Editar</button>
        <button type="button" class="btn small danger" data-accion-sel="borrar">${ico('trash-2', 'sm')}Borrar</button>
        <button type="button" class="btn small icono" data-accion-sel="limpiar" aria-label="Quitar selección" title="Quitar selección">${ico('x', 'sm')}</button>
      </div>
    </div>
    <div class="filtros-movil" id="filtrosMovil" aria-label="Filtrar por columna"></div>
    <div id="tabla"></div>
    <div class="filtro-col" id="filtroCol" role="dialog" aria-modal="false" hidden></div>
    <a class="fab" href="#/e/${e}/nuevo" aria-label="${e === 'documentos' ? 'Añadir documento' : esc(nuevoTxt(d))}">${ico('plus')}</a>`;

  const pop = $('#filtroCol', el);
  let abierta = null; // columna cuyo filtro está abierto
  const sel = new Set(); // registros marcados con su casilla
  let visibles = [];
  const botonColumna = (f, cls) => {
    const activo = filtroActivo(f, estado.col[f.name]);
    const ord = estado.orden?.campo === f.name ? estado.orden.dir : '';
    const boton = `<button type="button" class="${cls} ${activo ? 'activo' : ''}" data-col="${f.name}" aria-haspopup="dialog" aria-expanded="${abierta === f.name}">
      <span>${esc(f.label)}</span>${cls === 'chip-filtro' && ord ? ico(ord === 'asc' ? 'arrow-up' : 'arrow-down', 'sm th-orden') : ''}${activo ? ico('filter', 'sm th-icono') : cls === 'chip-filtro' ? ico('chevron-down', 'sm th-icono') : ''}</button>`;
    if (cls === 'chip-filtro') return boton;
    // Cabecera de escritorio: el nombre abre el filtro y las dos flechas ordenan (pulsar la activa quita el orden)
    const [asc, desc] = ETIQUETAS_ORDEN[tipoFiltro(f)];
    const flecha = (dir, txt) => `<button type="button" class="th-flecha" data-ordenar="${dir}" data-campo="${f.name}" aria-pressed="${ord === dir}" aria-label="${esc(f.label)}: ${esc(txt)}" title="${esc(txt)}">${ico(dir === 'asc' ? 'chevron-up' : 'chevron-down', 'sm')}</button>`;
    return `<div class="th-celda">${boton}<span class="th-flechas">${flecha('asc', asc)}${flecha('desc', desc)}</span></div>
      <span class="th-resize" data-resize="${f.name}" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Ancho de ${esc(f.label)}" title="Arrastra para cambiar el ancho · doble clic para restablecer"></span>`;
  };

  const pintar = () => {
    estado.txt = $('#buscar', el).value;
    const t = norm(estado.txt);
    const conFiltro = [...d.fields, ...metaCampos()].filter((f) => estado.col[f.name]);
    let filas = rows.filter((r) => conFiltro.every((f) => pasaFiltro(f, estado.col[f.name], r, D)) && (!t || norm(textoBusqueda(e, r, D)).includes(t)));
    if (estado.orden) {
      const f = cols.find((x) => x.name === estado.orden.campo);
      if (f) {
        const s = estado.orden.dir === 'asc' ? 1 : -1;
        filas = [...filas].sort((a, b) => { const x = valorOrden(f, a, D); const y = valorOrden(f, b, D); return (x < y ? -1 : x > y ? 1 : 0) * s; });
      }
    }
    // La selección solo conserva los registros que se siguen viendo
    for (const id of [...sel]) if (!filas.some((r) => r.id === id)) sel.delete(id);
    visibles = filas;
    const nActivos = [...d.fields, ...metaCampos()].filter((f) => filtroActivo(f, estado.col[f.name])).length;
    const bQuitar = $('#quitarFiltros', el);
    bQuitar.hidden = !nActivos && !estado.orden;
    $('span', bQuitar).textContent = nActivos ? `Quitar filtros (${nActivos})` : 'Quitar orden';
    $('#filtrosMovil', el).innerHTML = rows.length ? cols.map((f) => botonColumna(f, 'chip-filtro')).join('') : '';
    // Anchos de columna ajustados a mano (se recuerdan en este navegador)
    const anchos = estado.anchos;
    const total = anchos ? cols.reduce((s, f) => s + (anchos[f.name] || 120), 0) : 0;
    $('#tabla', el).innerHTML = !rows.length
      ? `<div class="seccion vacio">Todavía no hay ${esc(d.label.toLowerCase())}. <a href="#/e/${e}/nuevo">${e === 'documentos' ? 'Sube el primero' : 'Crea el primero'}</a>.</div>`
      : `<div class="tabla-wrap"><table class="tabla ${anchos ? 'ajustada' : ''}" ${anchos ? `style="width:max(100%, ${total}px)"` : ''}>
          <thead><tr><th class="sel-col"><input type="checkbox" id="selTodos" aria-label="Seleccionar todos los que se ven" ${filas.length && filas.every((r) => sel.has(r.id)) ? 'checked' : ''}></th>${cols.map((f) => `<th class="${f.type === 'money' ? 'num' : ''}" data-th="${f.name}" ${anchos && f !== cols[cols.length - 1] ? `style="width:${anchos[f.name] || 120}px"` : ''} aria-sort="${estado.orden?.campo === f.name ? (estado.orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}">${botonColumna(f, 'th-btn')}</th>`).join('')}</tr></thead>
          <tbody>${filas.length ? filas.map((r) => `<tr data-href="#/e/${e}/${r.id}${SIN_FICHA.has(e) ? '/editar' : ''}" class="${sel.has(r.id) ? 'seleccionada' : ''} ${e === 'plazos' && r.completado ? 'hecho' : ''}"><td class="sel-col" data-label=""><input type="checkbox" data-sel="${r.id}" aria-label="Seleccionar ${esc(nombre(e, r, false))}" ${sel.has(r.id) ? 'checked' : ''}></td>${cols.map((f) => `<td class="${f.type === 'money' ? 'num' : ''}" data-label="${esc(f.label)}">${celda(e, f, r, D)}</td>`).join('')}</tr>`).join('')
            : `<tr class="sin-filas"><td colspan="${cols.length + 1}" data-label="">Ningún resultado. Prueba con otra búsqueda o quita el filtro.</td></tr>`}</tbody>
        </table></div>`;
    if (rows.length) pintarBarra();
    // El atajo refleja el filtro de su columna (y al revés)
    const soloAct = $('#soloActivos', el);
    if (soloAct) soloAct.checked = atajo.puesto(estado.col[atajo.campo]);
  };

  const cerrarFiltro = ({ foco = false } = {}) => {
    if (!abierta) return;
    const col = abierta;
    abierta = null;
    pop.hidden = true;
    pintar();
    if (foco) $(`[data-col="${col}"]`, el)?.focus();
  };
  let conOrden = false;
  const abrirFiltro = (boton) => {
    const f = cols.find((x) => x.name === boton.dataset.col);
    abierta = f.name;
    const opciones = tipoFiltro(f) === 'lista' ? opcionesColumna(f, rows, D) : [];
    conOrden = !!boton.closest('#filtrosMovil'); // en el móvil no hay flechas en la cabecera: el orden va en el filtro
    pop.innerHTML = htmlFiltroColumna(f, estado.col[f.name], estado.orden, opciones, conOrden);
    pop.hidden = false;
    for (const b of $$('[data-col]', el)) b.setAttribute('aria-expanded', String(b.dataset.col === f.name));
    // Bajo el botón, sin salirse de la pantalla
    const r = boton.getBoundingClientRect();
    const ancho = pop.offsetWidth;
    pop.style.top = `${Math.min(r.bottom + 6, innerHeight - pop.offsetHeight - 8)}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - ancho - 8))}px`;
    ($('[data-fc-buscar], [data-fc-txt], [data-fc-desde], .fc-opcion input', pop))?.focus();

    const c = () => (estado.col[f.name] ||= {});
    const aplicar = () => {
      pintar();
      $('[data-limpiar]', pop).disabled = !filtroActivo(f, estado.col[f.name]);
      for (const b of $$('[data-orden]', pop)) b.setAttribute('aria-pressed', String(estado.orden?.campo === f.name && estado.orden.dir === b.dataset.orden));
    };
    const leerCasillas = () => {
      const casillas = $$('.fc-opcion input', pop);
      const marcadas = casillas.filter((x) => x.checked).map((x) => x.value);
      c().sel = marcadas.length === casillas.length ? null : new Set(marcadas);
      aplicar();
    };
    pop.onchange = (ev) => { if (ev.target.matches('.fc-opcion input')) leerCasillas(); };
    pop.oninput = (ev) => {
      if (ev.target.matches('[data-fc-buscar]')) {
        const t = norm(ev.target.value);
        for (const o of $$('.fc-opcion', pop)) o.hidden = !!t && !o.dataset.texto.includes(t);
      } else if (ev.target.matches('[data-fc-txt]')) { c().txt = ev.target.value; aplicar(); }
      else if (ev.target.matches('[data-fc-desde]')) { c().desde = ev.target.value; aplicar(); }
      else if (ev.target.matches('[data-fc-hasta]')) { c().hasta = ev.target.value; aplicar(); }
    };
    pop.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.orden) {
        estado.orden = estado.orden?.campo === f.name && estado.orden.dir === b.dataset.orden ? null : { campo: f.name, dir: b.dataset.orden };
        aplicar();
      } else if ('todas' in b.dataset || 'ninguna' in b.dataset) {
        // Con la búsqueda de la lista puesta, solo afecta a las opciones que se ven
        for (const x of $$('.fc-opcion', pop)) if (!x.hidden) $('input', x).checked = 'todas' in b.dataset;
        leerCasillas();
      } else if ('limpiar' in b.dataset) {
        delete estado.col[f.name];
        pop.innerHTML = htmlFiltroColumna(f, null, estado.orden, opciones, conOrden);
        aplicar();
      }
    };
  };

  el.addEventListener('click', (ev) => {
    const flecha = ev.target.closest('[data-ordenar]');
    if (flecha) {
      ev.stopPropagation();
      const { campo: c, ordenar: dir } = flecha.dataset;
      estado.orden = estado.orden?.campo === c && estado.orden.dir === dir ? null : { campo: c, dir };
      if (abierta) cerrarFiltro(); else pintar();
      $(`[data-ordenar="${dir}"][data-campo="${c}"]`, el)?.focus();
      return;
    }
    const b = ev.target.closest('[data-col]');
    if (b) {
      ev.stopPropagation();
      if (abierta === b.dataset.col) cerrarFiltro();
      else { if (abierta) cerrarFiltro(); abrirFiltro($(`#${b.closest('#filtrosMovil') ? 'filtrosMovil' : 'tabla'} [data-col="${b.dataset.col}"]`, el) || b); }
      return;
    }
    if (abierta && !ev.target.closest('#filtroCol')) cerrarFiltro();
  });
  pop.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); cerrarFiltro({ foco: true }); } });

  // Cambiar el ancho de las columnas arrastrando el separador de la derecha de cada cabecera
  const MIN_ANCHO = 70;
  const fijarAnchos = () => {
    // La primera vez se toman los anchos actuales de todas las columnas
    if (estado.anchos) return;
    estado.anchos = {};
    for (const th of $$('.tabla th[data-th]', el)) estado.anchos[th.dataset.th] = Math.round(th.getBoundingClientRect().width);
  };
  const aplicarAncho = (col, ancho) => {
    estado.anchos[col] = Math.max(MIN_ANCHO, Math.round(ancho));
    const tabla = $('.tabla', el);
    tabla.classList.add('ajustada');
    // La última columna no lleva ancho fijo: se queda con el sitio que sobre y la tabla siempre llena el ancho
    const ths = $$('th[data-th]', tabla);
    ths.forEach((th, i) => { th.style.width = i === ths.length - 1 ? '' : `${estado.anchos[th.dataset.th]}px`; });
    tabla.style.width = `max(100%, ${Object.values(estado.anchos).reduce((s, x) => s + x, 0)}px)`;
  };
  el.addEventListener('pointerdown', (ev) => {
    const h = ev.target.closest('[data-resize]');
    if (!h || ev.button !== 0) return;
    ev.preventDefault();
    fijarAnchos();
    const col = h.dataset.resize;
    const x0 = ev.clientX;
    const w0 = estado.anchos[col];
    h.setPointerCapture(ev.pointerId);
    document.body.classList.add('redimensionando');
    const mover = (m) => aplicarAncho(col, w0 + m.clientX - x0);
    const soltar = () => {
      h.removeEventListener('pointermove', mover);
      document.body.classList.remove('redimensionando');
      guardarAnchos();
    };
    h.addEventListener('pointermove', mover);
    h.addEventListener('pointerup', soltar, { once: true });
    h.addEventListener('pointercancel', soltar, { once: true });
  });
  el.addEventListener('dblclick', (ev) => {
    if (!ev.target.closest('[data-resize]')) return;
    estado.anchos = null; // vuelve al ancho automático
    guardarAnchos();
    pintar();
  });
  el.addEventListener('keydown', (ev) => {
    const h = ev.target.closest('[data-resize]');
    if (!h || (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight')) return;
    ev.preventDefault();
    fijarAnchos();
    aplicarAncho(h.dataset.resize, estado.anchos[h.dataset.resize] + (ev.key === 'ArrowRight' ? 16 : -16));
    guardarAnchos();
  });
  const alHacerScroll = () => { if (abierta && !document.contains(pop)) removeEventListener('scroll', alHacerScroll, true); else if (abierta && !pop.contains(document.activeElement)) cerrarFiltro(); };
  addEventListener('scroll', alHacerScroll, { capture: true, passive: true });

  // Menú de tres puntos: elegir columnas (se guarda en las preferencias del abogado)
  const bCol = $('#bColumnas', el);
  const popCol = $('#popColumnas', el);
  const cerrarColumnas = () => { popCol.hidden = true; bCol.setAttribute('aria-expanded', 'false'); };
  bCol.onclick = (ev) => {
    ev.stopPropagation();
    if (abierta) cerrarFiltro();
    popCol.hidden = !popCol.hidden;
    bCol.setAttribute('aria-expanded', String(!popCol.hidden));
    if (!popCol.hidden) $('input', popCol)?.focus();
  };
  popCol.addEventListener('click', (ev) => ev.stopPropagation());
  popCol.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); cerrarColumnas(); bCol.focus(); } });
  document.addEventListener('click', function fuera(ev) {
    if (!document.contains(popCol)) return document.removeEventListener('click', fuera);
    if (!popCol.hidden && !ev.target.closest('.menu-columnas')) cerrarColumnas();
  });
  const guardarColumnas = async (campos) => {
    try {
      S.user = await api('/auth/preferencias', { method: 'PUT', body: { columnas: { entidad: e, campos } } });
      S.columnasAbiertas = e; // al repintar, el desplegable sigue abierto
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  popCol.addEventListener('change', (ev) => {
    if (!ev.target.matches('.pc-opcion input')) return;
    const marcadas = $$('.pc-opcion input', popCol).filter((x) => x.checked).map((x) => x.value);
    if (!marcadas.length) { ev.target.checked = true; return toast('Deja al menos una columna', 'error'); }
    // Las que ya se veían mantienen su orden; las nuevas van al final
    const actuales = cols.map((f) => f.name).filter((n) => marcadas.includes(n));
    guardarColumnas([...actuales, ...marcadas.filter((n) => !actuales.includes(n))]);
  });
  $('[data-columnas-serie]', popCol).onclick = () => guardarColumnas(null);
  if (S.columnasAbiertas === e) {
    S.columnasAbiertas = null;
    popCol.hidden = false;
    bCol.setAttribute('aria-expanded', 'true');
  }

  $('#buscar', el).oninput = pintar;
  const soloActivos = $('#soloActivos', el);
  if (soloActivos) {
    soloActivos.onchange = () => {
      if (soloActivos.checked) estado.col[atajo.campo] = atajo.filtro();
      else delete estado.col[atajo.campo];
      pintar();
    };
  }
  $('#quitarFiltros', el).onclick = () => {
    estado.col = {};
    estado.orden = null;
    cerrarFiltro();
    pintar();
  };
  $('#tabla', el).onclick = (ev) => {
    const tr = ev.target.closest('tr[data-href]');
    if (tr && !ev.target.closest('a, button, .sel-col')) location.hash = tr.dataset.href;
  };
  // Plazos: botón «Hecho» en cada fila pendiente (el mismo que en el panel)
  $('#tabla', el).addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-completar-fila]');
    if (!b) return;
    b.disabled = true;
    try {
      await api(`/plazos/${b.dataset.completarFila}`, { method: 'PUT', body: { completado: true } });
      invalidar('plazos');
      toast('Plazo marcado como hecho');
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
      b.disabled = false;
    }
  });

  // ----- Selección con casillas y acciones sobre los seleccionados -----
  const barra = $('#barraSel', el);
  const pintarBarra = () => {
    barra.hidden = !sel.size;
    $('#selCuenta', el).textContent = `${sel.size} seleccionado${sel.size === 1 ? '' : 's'}`;
    const editar = $('[data-accion-sel="editar"]', barra);
    editar.disabled = sel.size !== 1;
    editar.title = sel.size === 1 ? '' : 'Elige un solo registro para editarlo';
    if (e === 'clientes') {
      const marcados = rows.filter((r) => sel.has(r.id));
      $('[data-accion-sel="inactivo"]', barra).hidden = !marcados.some((r) => r.activo);
      $('[data-accion-sel="activo"]', barra).hidden = marcados.every((r) => r.activo);
    }
    if (e === 'expedientes') {
      const abiertos = rows.filter((r) => sel.has(r.id) && !['Cerrado', 'Archivado'].includes(r.estado)).length;
      const b = $('[data-accion-sel="cerrar"]', barra);
      b.hidden = !abiertos;
      b.innerHTML = `${ico('circle-check')}${abiertos === 1 ? t('Cerrar asunto') : `${t('Cerrar')} ${abiertos} ${t('asuntos')}`}`;
    }
    if (e === 'plazos') {
      const marcados = rows.filter((r) => sel.has(r.id));
      $('[data-accion-sel="hecho"]', barra).hidden = marcados.every((r) => r.completado);
      $('[data-accion-sel="pendiente"]', barra).hidden = !marcados.some((r) => r.completado);
    }
    const todos = $('#selTodos', el);
    if (todos) {
      todos.checked = visibles.length > 0 && visibles.every((r) => sel.has(r.id));
      todos.indeterminate = !todos.checked && visibles.some((r) => sel.has(r.id));
    }
  };
  $('#tabla', el).addEventListener('change', (ev) => {
    const c = ev.target;
    if (c.id === 'selTodos') {
      for (const r of visibles) c.checked ? sel.add(r.id) : sel.delete(r.id);
      for (const x of $$('[data-sel]', el)) { x.checked = c.checked; x.closest('tr').classList.toggle('seleccionada', c.checked); }
    } else if (c.dataset.sel) {
      const id = Number(c.dataset.sel);
      c.checked ? sel.add(id) : sel.delete(id);
      c.closest('tr').classList.toggle('seleccionada', c.checked);
    } else return;
    pintarBarra();
  });
  // Pulsar en la celda de la casilla (no solo en la casilla) también la marca
  $('#tabla', el).addEventListener('click', (ev) => {
    const td = ev.target.closest('td.sel-col');
    if (!td || ev.target.matches('input')) return;
    const c = $('input', td);
    c.checked = !c.checked;
    c.dispatchEvent(new Event('change', { bubbles: true }));
  });
  barra.onclick = async (ev) => {
    const b = ev.target.closest('[data-accion-sel]');
    if (!b) return;
    const ids = [...sel];
    const accion = b.dataset.accionSel;
    if (accion === 'limpiar') { sel.clear(); pintar(); pintarBarra(); return; }
    if (accion === 'editar') { if (ids.length === 1) go(`#/e/${e}/${ids[0]}/editar`); return; }
    if (accion === 'cerrar') {
      cerrarAsuntos(rows.filter((r) => ids.includes(r.id)), () => { sel.clear(); render({ mantenerScroll: true }); });
      return;
    }
    // Clientes: aviso de todo lo que se borra con ellos (asuntos, documentos, citas…)
    if (accion === 'borrar' && e === 'clientes') {
      dialogoBorrarClientes(rows.filter((r) => ids.includes(r.id)), () => render({ mantenerScroll: true }));
      return;
    }
    if (accion === 'borrar') {
      const n = ids.length;
      const conJust = e === 'gastos' ? (ING() ? ' Their receipts will also be deleted.' : ' También se borrarán sus justificantes.') : '';
      const txt = ING() ? `Delete ${n} record${n === 1 ? '' : 's'}?${conJust} This cannot be undone.` : `¿Borrar ${n} registro${n === 1 ? '' : 's'}?${conJust} No se puede deshacer.`;
      if (!(await confirmar(txt))) return;
    }
    for (const x of $$('button', barra)) x.disabled = true;
    let bien = 0;
    const errores = [];
    for (const id of ids) {
      try {
        if (accion === 'borrar') await api(`/${e}/${id}`, { method: 'DELETE' });
        else if (accion === 'activo' || accion === 'inactivo') await api(`/clientes/${id}`, { method: 'PUT', body: { activo: accion === 'activo' } });
        else await api(`/plazos/${id}`, { method: 'PUT', body: { completado: accion === 'hecho' } });
        bien++;
      } catch (err) {
        errores.push(err.message);
      }
    }
    invalidar(e, ...(e === 'facturas' ? ['gastos'] : e === 'pagos' ? ['facturas'] : e === 'gastos' ? ['documentos'] : []));
    const hecho = accion === 'borrar' ? (bien === 1 ? 'borrado' : 'borrados')
      : accion === 'activo' ? (bien === 1 ? 'marcado como activo' : 'marcados como activos')
      : accion === 'inactivo' ? (bien === 1 ? 'marcado como inactivo' : 'marcados como inactivos')
      : accion === 'hecho' ? (bien === 1 ? 'marcado como hecho' : 'marcados como hechos') : (bien === 1 ? 'marcado como pendiente' : 'marcados como pendientes');
    if (bien) toast(`${bien} ${hecho}`);
    if (errores.length) toast(`${errores.length} sin cambiar: ${errores[0]}`, 'error');
    render({ mantenerScroll: true });
  };
  pintar();
  pintarBarra();
}

// ===================== Fichas =====================
// Lo que se ha pagado de cada factura (pagos registrados)
const pagadoFactura = (D, f) => sum((D.pagos || []).filter((x) => x.factura_id === f.id), 'importe');
const pendienteFactura = (D, f) => Math.max(0, red((Number(f.a_pagar) || 0) - pagadoFactura(D, f)));

// ----- Barra de estado de un asunto: provisión → nota informativa → minuta → todo cobrado -----
// Cada paso se marca solo con lo que hay en Venia (cartas, notas y minutas generadas, provisiones, notas
// informativas, minutas emitidas y sus cobros). Además, cualquier paso se puede marcar a mano.
const pasosManuales = (x) => {
  let p = {};
  try { p = JSON.parse(x.pasos || '{}') || {}; } catch { p = {}; }
  // De antes: la nota informativa marcada a mano
  if (!('nota' in p) && x.nota_entregada) p.nota = true;
  return p;
};
const MARCAR_PASO = { provision: 'Marcar como pedida', nota: 'Marcar como entregada', minuta: 'Marcar como emitida', cobrado: 'Marcar como cobrado' };
function pasosAsunto(D, x) {
  const deAqui = (re) => (D[re] || []).filter((y) => y.expediente_id === x.id);
  const docs = deAqui('documentos');
  const recibido = deAqui('provisiones').filter(provRecibida).reduce((a, y) => a + (Number(y.importe) || 0), 0);
  const pedida = docs.some((d) => d.categoria === 'Provisión de fondos') || deAqui('provisiones').some((y) => !provRecibida(y));
  const notas = deAqui('notas_informativas').length;
  const notaDoc = notas > 0 || docs.some((d) => d.categoria === 'Nota informativa');
  const emitidas = deAqui('facturas').filter((f) => ['Emitida', 'Pagada'].includes(f.estado));
  const minutaDoc = docs.some((d) => d.categoria === 'Minuta');
  const pendiente = emitidas.reduce((a, f) => a + (f.estado === 'Emitida' ? pendienteFactura(D, f) : 0), 0);
  const auto = [
    { clave: 'provision', titulo: 'Provisión', hecho: recibido > 0 || pedida, detalle: recibido > 0 ? `Recibida · ${fDinero(recibido)}` : pedida ? 'Pedida' : 'Sin pedir' },
    { clave: 'nota', titulo: 'Nota informativa', hecho: notaDoc, detalle: notaDoc ? (notas > 1 ? `${notas} entregadas` : 'Entregada') : 'Pendiente' },
    { clave: 'minuta', titulo: 'Minuta', hecho: emitidas.length > 0 || minutaDoc, detalle: emitidas.length ? (emitidas.length === 1 ? '1 emitida' : `${emitidas.length} emitidas`) : minutaDoc ? 'Generada' : 'Sin emitir' },
    { clave: 'cobrado', titulo: 'Todo cobrado', hecho: emitidas.length > 0 && pendiente <= 0, detalle: !emitidas.length ? 'Pendiente' : pendiente > 0 ? `Faltan ${fDinero(pendiente)}` : 'Cobrado' },
  ];
  // Lo marcado a mano completa lo que dicen los documentos (lo respaldado por ellos no se desmarca a mano)
  const manual = pasosManuales(x);
  return auto.map((y) => (y.hecho ? y : { ...y, hecho: !!manual[y.clave], detalle: manual[y.clave] ? 'Marcado a mano' : y.detalle, manual: true }));
}
function barraEstadoAsunto(D, x, { compacta = false, editable = false } = {}) {
  const pasos = pasosAsunto(D, x);
  const hechos = pasos.filter((y) => y.hecho).length;
  const resumen = pasos.map((y) => `${t(y.titulo)}: ${y.hecho ? '✓' : '—'}`).join(' · ');
  if (compacta) {
    return `<span class="pasos-mini" title="${esc(resumen)}" aria-label="${esc(resumen)}">${pasos.map((y) => `<i class="${y.hecho ? 'hecho' : ''}"></i>`).join('')}</span>`;
  }
  return `<ol class="pasos-asunto" aria-label="${esc(t('Estado del asunto'))}: ${hechos} ${t('de')} 4" style="--hechos:${hechos}">
    ${pasos.map((y, i) => `<li class="${y.hecho ? 'hecho' : ''}${pasos[i + 1]?.hecho && y.hecho ? ' sigue' : ''}">
      <span class="pa-punto" aria-hidden="true">${y.hecho ? ico('check', 'sm') : i + 1}</span>
      <span class="pa-txt"><strong>${esc(t(y.titulo))}</strong><small>${esc(t(y.detalle))}</small>
        ${editable && y.manual ? `<button type="button" class="pa-marcar" data-paso="${y.clave}" data-paso-asunto="${x.id}" data-paso-hecho="${y.hecho ? '0' : '1'}" aria-label="${esc(`${t(y.hecho ? 'Desmarcar' : MARCAR_PASO[y.clave])}: ${t(y.titulo)}`)}">${esc(t(y.hecho ? 'Desmarcar' : MARCAR_PASO[y.clave]))}</button>` : ''}</span>
    </li>`).join('')}
  </ol>`;
}
// Botones «Marcar como…» / «Desmarcar» de la barra de estado (en la ficha del asunto y en «Por asuntos»)
function enlazarPasos(el) {
  for (const b of $$('[data-paso]', el)) {
    b.onclick = async () => {
      const hecho = b.dataset.pasoHecho === '1';
      b.disabled = true;
      try {
        await api(`/expedientes/${b.dataset.pasoAsunto}/pasos`, { method: 'PUT', body: { paso: b.dataset.paso, hecho } });
        invalidar('expedientes');
        toast(hecho ? 'Paso marcado' : 'Paso desmarcado');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
        b.disabled = false;
      }
    };
  }
}

function itemRelacionado(D, re, x) {
  const d = def(re);
  const fF = d.fields.find((f) => f.type === 'date' || f.type === 'datetime');
  const fv = fF ? x[fF.name] : null;
  let extra = '';
  let sub = '';
  if (re === 'facturas') extra = `${esc(fDinero(x.total))} ${badgeEstado(x.estado)}`;
  else if (re === 'gastos') {
    const nJust = (D.documentos || []).filter((doc) => doc.gasto_id === x.id).length;
    extra = `${nJust ? `<span class="j-clip" title="${nJust} ${nJust === 1 ? 'justificante' : 'justificantes'}">${ico('paperclip', 'sm')}${nJust}</span>` : ''}${esc(fDinero(x.importe))}`; sub = esc([x.tipo, x.factura_id ? `Facturado en ${refTxt(D, 'facturas', x.factura_id)}` : x.repercutible ? 'Por facturar' : ''].filter(Boolean).join(' · ')); }
  else if (re === 'provisiones') extra = `${esc(fDinero(x.importe))}${provRecibida(x) ? '' : ` ${badgeEstado('Solicitada')}`}`;
  else if (re === 'notas_informativas') { extra = x.total != null ? esc(fDinero(x.total)) : ''; sub = x.honorarios != null ? esc(`${t('Honorarios')} ${fDinero(x.honorarios)}`) : ''; }
  else if (re === 'horas') { extra = esc(`${fNum(x.horas)} h${x.importe != null ? ` · ${fDinero(x.importe)}` : ''}`); sub = esc(x.factura_id ? `Facturado en ${refTxt(D, 'facturas', x.factura_id)}` : x.facturable ? 'Por facturar' : 'No se factura'); }
  else if (re === 'pagos') { extra = esc(fDinero(x.importe)); sub = x.factura_id ? esc(`Minuta ${refTxt(D, 'facturas', x.factura_id)}`) : 'A cuenta'; }
  else if (re === 'expedientes') { extra = `${barraEstadoAsunto(D, x, { compacta: true })}${badgeEstado(x.estado)}`; sub = esc(x.materia || ''); }
  else if (re === 'plazos') extra = x.completado ? '<span class="badge ok">Hecho</span>' : '';
  else if (re === 'juicios') sub = esc([x.juzgado, x.sala && `Sala ${x.sala}`].filter(Boolean).join(' · '));
  else if (re === 'citas') sub = esc(x.lugar || '');
  return item({
    href: `#/e/${re}/${x.id}`,
    fecha: fv ? fRel(fv) : '',
    texto: re === 'provisiones' && !provRecibida(x) ? esc(t('Provisión solicitada'))
      : re === 'notas_informativas' ? esc(t('Nota informativa'))
      : re === 'provisiones' || re === 'pagos' ? esc(x.forma_pago || (re === 'pagos' ? 'Pago' : 'Provisión')) : esc(nombre(re, x, false)),
    sub,
    extra,
    clase: re === 'plazos' ? (x.completado ? 'hecho' : urgencia(fv)) : '',
  });
}

const ICONO_CONTACTO = { Llamada: 'phone', Email: 'mail', Reunión: 'users', WhatsApp: 'message-circle', Videollamada: 'video', Carta: 'send', Otro: 'sticky-note' };

function timeline(filas, D) {
  if (!filas.length) return '<div class="vacio">Sin contactos registrados.</div>';
  return `<div class="timeline">${filas.map((c) => `
    <a class="tl-item" href="#/e/contactos/${c.id}">
      <div class="tl-icon">${ico(ICONO_CONTACTO[c.tipo] || 'sticky-note')}</div>
      <div>
        <div class="tl-meta">${fFechaHora(c.fecha)} · ${esc(c.tipo)} ${esc((c.sentido || '').toLowerCase())}${c.expediente_id ? ` · ${esc(refTxt(D, 'expedientes', c.expediente_id))}` : ''}</div>
        <div class="tl-texto">${esc(c.resumen)}</div>
      </div>
    </a>`).join('')}</div>`;
}

// Enlaces (carpeta de SharePoint, Drive…) en pequeño, junto al título del apartado «Documentos»
function enlacesDocumentos(enlaces) {
  return enlaces.map((d) => `
    <span class="doc-enlace-chip">
      <a class="dec-abrir" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer" title="${esc(d.nombre)} · ${t('Abrir en')} ${esc(servicioEnlace(d.url))}">${ico('external-link', 'sm')}<span>${esc(d.nombre)}</span></a>
      <a class="dec-ficha" href="#/e/documentos/${d.id}" aria-label="${t('Detalles de')} ${esc(d.nombre)}" title="${t('Detalles')}">${ico('pencil', 'sm')}</a>
    </span>`).join('');
}

// Documentos (en lista o en tarjetas) + generador de plantillas. `ctx` dice a qué cliente (y asunto) pertenecen.
// lista: listado simple, sin miniaturas (fichas de cliente y asunto; los enlaces van aparte, junto al título)
function bloqueDocumentos(filas, D, { clienteId, expedienteId = null, mostrarAsunto = true, lista = false, hayEnlaces = false, vacio = 'Todavía no hay documentos. Sube un archivo, haz una foto o añade un enlace.' }) {
  const h = hoy();
  const caducidad = (doc) => (doc.caducidad
    ? `<span class="badge ${doc.caducidad < h ? 'danger' : doc.caducidad <= sumarDias(h, 30) ? 'warn' : ''}">${doc.caducidad < h ? 'Caducado' : 'Caduca'} ${fFecha(doc.caducidad)}</span>`
    : '');
  const asuntoDe = (doc) => (mostrarAsunto && doc.expediente_id ? D.expedientes.find((x) => x.id === doc.expediente_id)?.numero : '');
  const filaLista = (doc) => {
    const ext = extDe(doc);
    const asunto = asuntoDe(doc);
    const fecha = doc.fecha || String(doc.created_at || '').slice(0, 10);
    const icono = doc.url ? 'external-link' : IMAGENES.includes(ext) ? 'image' : ext === 'pdf' || DE_WORD.includes(ext) ? 'file-text' : 'file';
    const destino = doc.url ? `href="${esc(doc.url)}" target="_blank" rel="noopener noreferrer"` : `href="#/e/documentos/${doc.id}"`;
    return `
      <a class="doc-fila" ${destino}>
        <span class="doc-fila-ico">${ico(icono)}</span>
        <span class="doc-fila-texto">
          <span class="doc-fila-nombre" title="${esc(doc.nombre)}">${esc(doc.nombre)}</span>
          <span class="doc-meta"><span>${esc(doc.categoria || '')}</span>${asunto ? `<span class="badge">${esc(asunto)}</span>` : ''}${caducidad(doc)}</span>
        </span>
        <span class="doc-fila-ext">${esc(doc.url ? servicioEnlace(doc.url) : ext)}</span>
        <span class="doc-fila-fecha">${fecha ? fFecha(fecha) : ''}</span>
      </a>`;
  };
  const cards = lista ? [] : filas.map((doc) => {
    const ext = extDe(doc);
    const cad = doc.caducidad
      ? `<span class="badge ${doc.caducidad < h ? 'danger' : doc.caducidad <= sumarDias(h, 30) ? 'warn' : ''}">${doc.caducidad < h ? 'Caducado' : 'Caduca'} ${fFecha(doc.caducidad)}</span>`
      : '';
    const asunto = mostrarAsunto && doc.expediente_id ? D.expedientes.find((x) => x.id === doc.expediente_id)?.numero : '';
    if (doc.url) {
      return `
      <div class="doc-card doc-enlace">
        <a class="doc-abrir" href="${esc(doc.url)}" target="_blank" rel="noopener noreferrer" title="Abrir en ${esc(servicioEnlace(doc.url))}">
          <div class="doc-thumb"><span class="doc-ext">${ico('external-link')}${esc(servicioEnlace(doc.url))}</span></div>
          <div class="doc-info">
            <div class="doc-nombre" title="${esc(doc.nombre)}">${esc(doc.nombre)}</div>
            <div class="doc-meta"><span>${esc(doc.categoria || '')}</span>${asunto ? `<span class="badge">${esc(asunto)}</span>` : ''}${cad}</div>
          </div>
        </a>
        <a class="doc-ficha" href="#/e/documentos/${doc.id}" aria-label="Detalles de ${esc(doc.nombre)}" title="Detalles">${ico('pencil', 'sm')}</a>
      </div>`;
    }
    return `
      <a class="doc-card" href="#/e/documentos/${doc.id}">
        <div class="doc-thumb">${IMAGENES.includes(ext) ? `<img loading="lazy" src="/api/documentos/${doc.id}/archivo" alt="">` : `<span class="doc-ext">${ico(ext === 'pdf' || ext === 'docx' || ext === 'doc' ? 'file-text' : 'file')}${esc(ext || 'archivo')}</span>`}</div>
        <div class="doc-info">
          <div class="doc-nombre" title="${esc(doc.nombre)}">${esc(doc.nombre)}</div>
          <div class="doc-meta"><span>${esc(doc.categoria || '')}</span>${asunto ? `<span class="badge">${esc(asunto)}</span>` : ''}${cad}</div>
        </div>
      </a>`;
  });
  const exps = D.expedientes.filter((x) => x.cliente_id === clienteId);
  let docsHtml;
  if (filas.length) docsHtml = lista ? `<div class="docs-lista">${filas.map(filaLista).join('')}</div>` : `<div class="docs-grid">${cards.join('')}</div>`;
  else docsHtml = hayEnlaces ? '' : `<div class="vacio">${esc(vacio)}</div>`;
  return `
    ${docsHtml}
    ${moduloVisible('plantillas') && clienteId ? `<details class="generar" data-cliente="${clienteId}" data-cliente-nombre="${esc(D.clientes.find((x) => x.id === clienteId)?.nombre || '')}">
      <summary>${ico('file-pen-line')}Generar documento desde plantilla${ico('chevron-right', 'sm')}</summary>
      <div class="cuerpo">
        ${camposGenerar({ exps, expedienteId })}
        <small class="muted">El documento queda guardado en la documentación del cliente${expedienteId ? ' y de este asunto' : ''}; después eliges si descargarlo o enviárselo. <a href="#/plantillas">Gestionar plantillas</a></small>
        <div class="g-hecho" data-g-hecho hidden></div>
      </div>
    </details>` : ''}`;
}

// Campos para generar un documento desde una plantilla: plantilla, asunto, nombre del archivo, formato,
// datos propios de la plantilla y tapar datos. Los usan «Documentos» de las fichas y «Enviar documentos».
function camposGenerar({ exps, expedienteId = null, formato = 'docx', conBoton = true }) {
  const opcion = (f, icono, texto) => `<button type="button" class="seg-opcion" data-g-formato="${f}" aria-pressed="${f === formato}">${ico(icono, 'sm')}${texto}</button>`;
  return `
    <div class="fila">
      <select data-g-plantilla aria-label="Plantilla"><option value="">Cargando plantillas…</option></select>
      <select data-g-asunto aria-label="Asunto"><option value="">Sin asunto</option>${exps.map((x) => `<option value="${x.id}" data-numero="${esc(x.numero || '')}" data-honorarios="${x.honorarios ?? ''}" ${x.id === expedienteId ? 'selected' : ''}>${esc(nombre('expedientes', x))}</option>`).join('')}</select>
    </div>
    <div class="fila g-salida">
      <label class="g-nombre"><span>Nombre del archivo</span><input type="text" data-g-nombre maxlength="150" autocomplete="off" spellcheck="false"></label>
      <div class="g-formato">
        <span>Formato</span>
        <div class="segmentado" role="group" aria-label="Formato">${opcion('docx', 'file-text', 'Word')}${opcion('pdf', 'file', 'PDF')}</div>
      </div>
      ${conBoton ? `<button class="btn primary" data-g-btn type="button">${ico('download')}Generar Word</button>` : ''}
    </div>
    <div class="g-extras" data-g-extras hidden></div>
    <label class="check g-sombrear"><input type="checkbox" data-g-sombrear> Tapar los datos sensibles <span class="muted">(se sustituyen por una barra negra y no quedan en el archivo: nombre, DNI/NIE/CIF, dirección, email y teléfono del cliente; juzgado, nº de procedimiento y parte contraria)</span></label>`;
}

const PLURAL_CORTO = { contactos: 'contactos', provisiones: 'provisiones de fondos' };

// Sección con los registros de `re` que cuelgan de `r` (entidad `e`).
// opts: filas (lista ya filtrada), volver (adónde regresar tras crear), plano (sin «Añadir» si está vacía)
function seccionRelacionada(D, e, r, re, opts = {}) {
  const d2 = def(re);
  const f = d2.fields.find((x) => x.type === 'ref' && x.ref === e);
  if (!f) return '';
  const filas = opts.filas || D[re].filter((x) => x[f.name] === r.id);
  const volver = encodeURIComponent(opts.volver || `#/e/${e}/${r.id}`);
  // Al crear desde un asunto, el cliente también va ya elegido.
  let extra = e === 'expedientes' && r.cliente_id && d2.fields.some((x) => x.name === 'cliente_id') ? `&cliente_id=${r.cliente_id}` : '';
  // Justificante de un gasto: con el cliente, el asunto y el concepto del gasto ya puestos
  if (e === 'gastos') {
    const p = new URLSearchParams({ categoria: 'Justificante', nombre: r.concepto || '', fecha: r.fecha || hoy() });
    if (r.cliente_id) p.set('cliente_id', r.cliente_id);
    if (r.expediente_id) p.set('expediente_id', r.expediente_id);
    extra = `&${p}`;
  }
  const nuevo = `#/e/${re}/nuevo?${f.name}=${r.id}${extra}&volver=${volver}`;
  let accion = f.readonly ? '' : `<a class="btn small" href="${nuevo}" aria-label="Añadir ${esc(d2.singular.toLowerCase())}">${ico('plus', 'sm')}Añadir</a>`;
  let contenido;
  if (re === 'documentos' && e === 'gastos') {
    accion = `<a class="btn small primary" href="${nuevo}">${ico('camera', 'sm')}Foto o archivo</a>`;
    contenido = bloqueDocumentos(filas, D, { clienteId: null, mostrarAsunto: false, vacio: 'Sin justificantes. Haz una foto del ticket o sube la factura del gasto.' });
    return seccion(`Justificantes <span class="cuenta">${filas.length}</span>`, contenido, { accion, icon: 'paperclip' });
  }
  let junto = '';
  if (re === 'documentos') {
    accion = `<a class="btn small primary" href="${nuevo}">${ico('camera', 'sm')}Foto o archivo</a>`;
    // Los enlaces (carpeta del cliente en SharePoint, Drive…) van en pequeño junto al título; debajo, la lista
    const enlaces = filas.filter((x) => x.url && !x.archivo);
    junto = enlacesDocumentos(enlaces);
    const archivos = filas.filter((x) => !enlaces.includes(x));
    contenido = e === 'expedientes'
      ? bloqueDocumentos(archivos, D, { clienteId: r.cliente_id, expedienteId: r.id, mostrarAsunto: false, lista: true, hayEnlaces: enlaces.length > 0 })
      : bloqueDocumentos(archivos, D, { clienteId: r.id, lista: true, hayEnlaces: enlaces.length > 0 });
  } else if (re === 'contactos') {
    contenido = timeline(filas, D);
  } else {
    contenido = listaItems(filas.map((x) => itemRelacionado(D, re, x)), `Sin ${(PLURAL_CORTO[re] || d2.label).toLowerCase()}.`);
  }
  if (opts.volver) return seccion(`${esc(d2.label)} <span class="cuenta">${filas.length}</span>`, contenido, { accion, icon: d2.icon, junto });
  const n = filas.length;
  const nombreN = (n === 1 ? d2.singular : (PLURAL_CORTO[re] || d2.label)).toLowerCase();
  return apartado({ clave: `${e}:${re}`, titulo: esc(d2.label), icon: d2.icon, pista: n ? `${n} ${nombreN}` : `Sin ${(PLURAL_CORTO[re] || d2.label).toLowerCase()}`, accion, contenido, junto });
}

// ----- Apartados que se pliegan (fichas de cliente y de asunto), con el aspecto de Configuración -----
const CLAVE_PLEGADAS = 'venia-plegadas';
// junto: algo pequeño a la derecha del título (los enlaces de «Documentos»)
const apartado = ({ clave, titulo, icon, pista, accion = '', contenido, junto = '' }) => `
  <details class="plegable apartado-ficha" data-plegable="${esc(clave)}" ${plegadas().has(clave) ? '' : 'open'}>
    <summary>
      <span class="plegable-icono">${ico(icon)}</span>
      <span class="plegable-titulo ${junto ? 'con-junto' : ''}"><strong>${titulo}</strong><small>${esc(pista)}</small></span>
      ${junto ? `<span class="apartado-junto">${junto}</span>` : ''}
      ${accion ? `<span class="apartado-accion">${accion}</span>` : ''}
      ${ico('chevron-right', 'sm plegable-flecha')}
    </summary>
    <div class="plegable-cuerpo">${contenido}</div>
  </details>`;
function plegadas() {
  try { return new Set(JSON.parse(localStorage.getItem(CLAVE_PLEGADAS) || '[]')); } catch { return new Set(); }
}
function prepararPlegables(el) {
  for (const d of $$('details.apartado-ficha', el)) {
    d.addEventListener('toggle', () => {
      const p2 = plegadas();
      if (d.open) p2.delete(d.dataset.plegable); else p2.add(d.dataset.plegable);
      try { localStorage.setItem(CLAVE_PLEGADAS, JSON.stringify([...p2])); } catch { /* sin almacenamiento */ }
    });
  }
}

// Valida la letra de control de un DNI o NIE español (otros formatos se aceptan tal cual).
function errorNif(nif) {
  const n = nif.toUpperCase().replace(/[\s.-]/g, '');
  const m = n.match(/^([XYZ]?)(\d{7,8})([A-Z])$/);
  if (!m || (m[1] && m[2].length !== 7) || (!m[1] && m[2].length !== 8)) return null;
  const num = Number(({ X: '0', Y: '1', Z: '2' }[m[1]] || '') + m[2]);
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[num % 23] === m[3] ? null : 'La letra del DNI/NIE no es correcta';
}

// Pestaña «Por asuntos» de la ficha del cliente: un bloque desplegable por asunto + «Sin asunto».
function vistaPorAsuntos(D, c, abierto) {
  const volver = (expId) => `#/e/clientes/${c.id}?vista=asuntos${expId ? `&asunto=${expId}` : ''}`;
  const asuntos = D.expedientes.filter((x) => x.cliente_id === c.id);
  // Secciones de cada asunto visibles según Configuración
  const RELACIONADAS = ['plazos', 'juicios', 'citas', 'contactos', 'notas_informativas', 'facturas', 'horas', 'gastos', 'provisiones'].filter((re) => seccionVisible('asunto', re));
  const verDocs = seccionVisible('asunto', 'documentos');
  const bloques = asuntos.map((x, i) => {
    const cuenta = (re) => D[re].filter((y) => y.expediente_id === x.id).length;
    const nDocs = cuenta('documentos');
    const pendientes = moduloVisible('plazos') ? D.plazos.filter((p) => p.expediente_id === x.id && !p.completado).length : 0;
    const datos = ['materia', 'juzgado', 'num_procedimiento', 'parte_contraria', 'letrado_contrario', 'fecha_apertura', 'honorarios']
      .map((n) => campo('expedientes', n)).filter((f) => x[f.name] != null && x[f.name] !== '');
    const conDatos = RELACIONADAS.filter((re) => cuenta(re));
    const vacias = RELACIONADAS.filter((re) => !cuenta(re) && re !== 'contactos');
    const abrir = abierto ? abierto === x.id : i === 0;
    return `
      <details class="asunto" ${abrir ? 'open' : ''} id="asunto-${x.id}">
        <summary>
          <span class="asunto-titulo">${ico('folder-open')}<span><strong>${esc(x.numero || '')}</strong> ${esc(x.titulo)}</span></span>
          <span class="asunto-meta">${barraEstadoAsunto(D, x, { compacta: true })}${badgeEstado(x.estado)}${verDocs ? `<span>${nDocs} doc${nDocs === 1 ? '' : 's'}</span>` : ''}${pendientes ? `<span class="badge warn">${pendientes} plazo${pendientes === 1 ? '' : 's'}</span>` : ''}${ico('chevron-right', 'sm')}</span>
        </summary>
        <div class="asunto-cuerpo">
          ${barraEstadoAsunto(D, x, { editable: true })}
          <div class="asunto-cabecera">
            ${datos.length ? `<dl class="ficha">${datos.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${fmtValor(f, x[f.name], D)}</dd></div>`).join('')}</dl>` : '<span class="muted">Sin datos del procedimiento todavía.</span>'}
            <div class="acciones">${moduloVisible('plantillas') ? `<button type="button" class="btn small" data-enviar-docs data-asunto="${x.id}">${ico('file-pen-line', 'sm')}Enviar documentos</button>` : ''}${funcion('emails') ? `<button type="button" class="btn small" data-email-cliente data-asunto="${x.id}">${ico('send', 'sm')}Enviar email</button>` : ''}<a class="btn small" href="#/e/expedientes/${x.id}">${ico('external-link', 'sm')}Abrir asunto</a><a class="btn small" href="#/e/expedientes/${x.id}/editar?volver=${encodeURIComponent(volver(x.id))}">${ico('pencil', 'sm')}Editar</a></div>
          </div>
          ${verDocs ? seccionRelacionada(D, 'expedientes', x, 'documentos', { volver: volver(x.id) }) : ''}
          ${resumenEconomico(D, 'expedientes', x)}
          ${conDatos.map((re) => seccionRelacionada(D, 'expedientes', x, re, { volver: volver(x.id) })).join('')}
          ${vacias.length ? `<div class="anadir-rapido"><span class="muted">Añadir:</span>${vacias.map((re) => `<a class="btn small" href="#/e/${re}/nuevo?expediente_id=${x.id}${def(re).fields.some((f) => f.name === 'cliente_id') ? `&cliente_id=${c.id}` : ''}&volver=${encodeURIComponent(volver(x.id))}">${ico('plus', 'sm')}${esc(def(re).singular)}</a>`).join('')}</div>` : ''}
        </div>
      </details>`;
  });

  // Lo que pertenece al cliente pero a ningún asunto concreto
  const SUELTOS = ['documentos', 'citas', 'contactos', 'notas_informativas', 'facturas', 'gastos', 'provisiones'].filter((re) => seccionVisible('cliente', re));
  const sueltos = SUELTOS.map((re) => [re, D[re].filter((y) => y.cliente_id === c.id && !y.expediente_id)]).filter(([, filas]) => filas.length);
  const total = sueltos.reduce((n, [, filas]) => n + filas.length, 0);
  if (total) {
    bloques.push(`
      <details class="asunto sin-asunto" ${abierto === 'sin' || (!asuntos.length) ? 'open' : ''} id="asunto-sin">
        <summary>
          <span class="asunto-titulo">${ico('file')}<span><strong>Sin asunto</strong> Documentos y registros generales del cliente</span></span>
          <span class="asunto-meta"><span>${total} elemento${total === 1 ? '' : 's'}</span>${ico('chevron-right', 'sm')}</span>
        </summary>
        <div class="asunto-cuerpo">
          ${sueltos.map(([re, filas]) => seccionRelacionada(D, 'clientes', c, re, { filas, volver: volver('sin') })).join('')}
        </div>
      </details>`);
  }
  const nuevoAsunto = `#/e/expedientes/nuevo?cliente_id=${c.id}&volver=${encodeURIComponent(`#/e/clientes/${c.id}?vista=asuntos`)}`;
  return `
    <div class="asuntos-head">
      <span class="muted">${asuntos.length ? `${asuntos.length} asunto${asuntos.length === 1 ? '' : 's'} de ${esc(c.nombre)}` : 'Este cliente todavía no tiene asuntos.'}</span>
      <a class="btn small primary" href="${nuevoAsunto}">${ico('plus', 'sm')}Nuevo asunto</a>
    </div>
    ${bloques.join('')}`;
}

// Diálogo para borrar un cliente con todo lo suyo.
// Borrar un cliente desde su ficha
const dialogoBorrarCliente = (c) => dialogoBorrarClientes([c], () => go('#/e/clientes'));

// Borrar uno o varios clientes con todo lo que tienen (asuntos, documentos, citas…). Antes avisa de qué se va a
// borrar y pide confirmarlo. Los clientes con facturas emitidas no se pueden borrar (la ley obliga a conservarlas).
async function dialogoBorrarClientes(clientes, alTerminar) {
  let deps;
  try {
    deps = await Promise.all(clientes.map((c) => api(`/clientes/${c.id}/dependencias`)));
  } catch (err) {
    return toast(err.message, 'error');
  }
  const bloqueados = clientes.filter((_, i) => deps[i].facturasConservar > 0);
  const borrables = clientes.filter((_, i) => !deps[i].facturasConservar);
  // Total de datos asociados de los clientes que sí se pueden borrar
  const suma = new Map();
  clientes.forEach((c, i) => {
    if (deps[i].facturasConservar) return;
    for (const x of deps[i].conteos) {
      const prev = suma.get(x.entidad);
      suma.set(x.entidad, prev ? { ...prev, n: prev.n + x.n } : { ...x });
    }
  });
  const conteos = [...suma.values()];
  const uno = clientes.length === 1;
  const borrar = async () => {
    let bien = 0;
    const errores = [];
    for (const c of borrables) {
      try { await api(`/clientes/${c.id}/todo`, { method: 'DELETE' }); bien++; } catch (err) { errores.push(err.message); }
    }
    S.cache = {};
    if (bien) toast(uno ? (conteos.length ? 'Cliente y todos sus datos borrados' : 'Cliente borrado') : `${bien} clientes borrados`);
    if (errores.length) toast(errores[0], 'error');
    alTerminar?.();
  };
  // Sin datos asociados ni bloqueos: basta una confirmación
  if (!conteos.length && !bloqueados.length) {
    const txt = uno ? `¿Borrar al cliente «${clientes[0].nombre}»? No se puede deshacer.` : `¿Borrar ${clientes.length} clientes? No se puede deshacer.`;
    confirmar(t(txt)).then((ok) => ok && borrar());
    return;
  }
  const nombreTipo = (x) => (x.n === 1 ? x.singular : (PLURAL_CORTO[x.entidad] || x.label)).toLowerCase();
  const nFact = (n) => (n === 1 ? '1 minuta emitida' : `${n} minutas emitidas`);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form method="dialog">
      <h2 id="dlgTitulo">${ico('trash-2')}${uno ? `Borrar a ${esc(clientes[0].nombre)}` : `Borrar ${clientes.length} clientes`}</h2>
      ${bloqueados.length ? `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${uno
        ? `No se puede borrar: tiene ${nFact(deps[0].facturasConservar)} (pagadas o anuladas incluidas) y la ley obliga a conservarlas. Puedes borrar sus otros datos uno a uno.`
        : `${bloqueados.length === 1 ? 'No se borrará este cliente porque tiene' : 'No se borrarán estos clientes porque tienen'} minutas emitidas que la ley obliga a conservar: <strong>${bloqueados.map((c) => esc(c.nombre)).join(', ')}</strong>.`}</span></p>` : ''}
      ${borrables.length ? `
        ${conteos.length ? `<p>${uno ? 'Este cliente tiene' : `${borrables.length === 1 ? 'El cliente que se borra tiene' : `Los ${borrables.length} clientes que se borran tienen`}`} datos asociados. Si continúas se borrará <strong>todo</strong>:</p>
        <ul class="lista-borrado">${conteos.map((x) => `<li><span>${esc(cap(nombreTipo(x)))}</span><strong>${x.n}</strong></li>`).join('')}</ul>
        <p class="muted">También se borrarán del disco los archivos de sus documentos. No se puede deshacer.</p>` : `<p>Se ${borrables.length === 1 ? 'borrará 1 cliente' : `borrarán ${borrables.length} clientes`} sin datos asociados. No se puede deshacer.</p>`}
        <label class="check"><input type="checkbox" id="dlgOk"> ${uno ? 'Entiendo que se borrará el cliente con todos sus datos' : 'Entiendo que se borrarán estos clientes con todos sus datos'}</label>` : ''}
      <div class="dialogo-acciones">
        <button class="btn" value="cancelar" autofocus>${borrables.length ? 'Cancelar' : 'Entendido'}</button>
        ${borrables.length ? `<button class="btn peligro" value="borrar" id="dlgBorrar" disabled>${ico('trash-2')}${conteos.length ? 'Borrar todo' : 'Borrar'}</button>` : ''}
      </div>
    </form>`;
  document.body.append(dlg);
  const ok = $('#dlgOk', dlg);
  if (ok) ok.onchange = () => { $('#dlgBorrar', dlg).disabled = !ok.checked; };
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'borrar') borrar();
    dlg.remove();
  });
  dlg.showModal();
}

// Resumen de arriba de la ficha de cliente o asunto: lo próximo de la agenda y lo pendiente de cobro
function resumenFicha(D, e, r) {
  const asc = (k) => (a, b) => String(a[k]).localeCompare(String(b[k]));
  const h = hoy();
  const asuntos = e === 'clientes' ? new Set(D.expedientes.filter((x) => x.cliente_id === r.id).map((x) => x.id)) : new Set([r.id]);
  const deAqui = (x) => asuntos.has(x.expediente_id) || (e === 'clientes' && x.cliente_id === r.id);
  const futuros = (lista) => lista.filter((x) => x.fecha && x.fecha.slice(0, 10) >= h).sort(asc('fecha'));
  // Cada cifra lleva a su apartado de la ficha (o, si no lo hay, a la vista por asuntos)
  const tileF = (valor, etiqueta, contexto, ir, { extra = '' } = {}) => `
    <button type="button" class="stat stat-link" data-ir="${esc(ir)}">
      <span class="stat-ir" aria-hidden="true">${ico('chevron-right', 'sm')}</span>
      <div class="valor ${extra}">${valor}</div>
      <div class="etiqueta">${etiqueta}</div>
      <div class="contexto">${contexto}</div>
    </button>`;
  const irA = (re) => (e === 'clientes' && !(def('clientes').related || []).includes(re) ? 'por-asuntos' : `${e}:${re}`);
  const tiles = [];
  if (moduloVisible('juicios')) {
    const j = futuros(D.juicios.filter(deAqui));
    tiles.push(tileF(j.length, j.length === 1 ? 'Juicio próximo' : 'Juicios próximos', j[0] ? `${esc(j[0].tipo)} · ${esc(fRel(j[0].fecha))}` : 'Ninguno', irA('juicios')));
  }
  if (moduloVisible('citas')) {
    const c = futuros(D.citas.filter(deAqui));
    tiles.push(tileF(c.length, c.length === 1 ? 'Cita próxima' : 'Citas próximas', c[0] ? esc(fRel(c[0].fecha)) : 'Ninguna', irA('citas')));
  }
  if (moduloVisible('plazos')) {
    const pend = D.plazos.filter((x) => deAqui(x) && !x.completado).sort(asc('fecha'));
    const venc = pend.filter((x) => x.fecha < h).length;
    tiles.push(tileF(pend.length, pend.length === 1 ? 'Plazo pendiente' : 'Plazos pendientes',
      venc ? `${venc} ${venc === 1 ? 'vencido' : 'vencidos'}` : pend[0] ? `Próximo: ${esc(fVence(pend[0].fecha))}` : 'Ninguno', irA('plazos'), { extra: venc ? 'danger' : '' }));
  }
  if (moduloVisible('facturas')) {
    const emit = D.facturas.filter((f) => deAqui(f) && f.estado === 'Emitida');
    const pend = red(emit.reduce((t, f) => t + (moduloVisible('pagos') ? pendienteFactura(D, f) : Number(f.a_pagar) || 0), 0));
    const venc = emit.filter((f) => f.vencimiento && f.vencimiento < h).length;
    tiles.push(tileF(esc(fDinero(pend)), 'Pendiente de cobro',
      emit.length ? `${emit.length} ${emit.length === 1 ? 'minuta emitida' : 'minutas emitidas'}${venc ? ` · ${venc} ${venc === 1 ? 'vencida' : 'vencidas'}` : ''}` : 'Nada pendiente', irA('facturas'), { extra: venc ? 'danger' : '' }));
  }
  if (moduloVisible('pagos')) {
    const pagos = D.pagos.filter(deAqui);
    tiles.push(tileF(esc(fDinero(sum(pagos, 'importe'))), 'Cobrado', pagos.length ? `${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'}` : 'Sin pagos', irA('pagos')));
  }
  return tiles.length ? `<div class="stats resumen-ficha">${tiles.join('')}</div>` : '';
}

function resumenEconomico(D, e, r) {
  // Respeta Configuración: la sección entera y cada cifra según los módulos visibles
  if (!visible(`${e === 'clientes' ? 'cliente' : 'asunto'}:resumen`)) return '';
  const k = e === 'clientes' ? 'cliente_id' : 'expediente_id';
  const verF = moduloVisible('facturas');
  const verP = moduloVisible('provisiones');
  const verG = moduloVisible('gastos');
  const verPagos = moduloVisible('pagos');
  const cobrado = verPagos ? sum(D.pagos.filter((x) => x[k] === r.id), 'importe') : 0;
  const facts = verF ? D.facturas.filter((f) => f[k] === r.id && ['Emitida', 'Pagada'].includes(f.estado)) : [];
  const provs = verP ? sum(D.provisiones.filter((p) => p[k] === r.id && provRecibida(p)), 'importe') : 0;
  const pedidas = verP ? sum(D.provisiones.filter((p) => p[k] === r.id && !provRecibida(p)), 'importe') : 0;
  const aplicada = sum(D.facturas.filter((f) => f[k] === r.id && f.estado !== 'Anulada'), 'provision_aplicada');
  const gastos = verG ? D.gastos.filter((g) => g[k] === r.id) : [];
  const pendG = sum(gastos.filter((g) => g.repercutible && !g.factura_id), 'importe');
  if (!facts.length && !provs && !pedidas && !gastos.length && !r.honorarios && !cobrado) return '';
  const cifras = `<div class="stats">
    ${r.honorarios ? stat(esc(fDinero(r.honorarios)), 'Honorarios pactados') : ''}
    ${verF ? stat(esc(fDinero(sum(facts, 'total'))), 'Facturado') : ''}
    ${verPagos ? stat(esc(fDinero(cobrado)), 'Cobrado') : ''}
    ${verF ? stat(esc(fDinero(red(facts.filter((f) => f.estado === 'Emitida').reduce((t, f) => t + (verPagos ? pendienteFactura(D, f) : Number(f.a_pagar) || 0), 0)))), 'Pendiente de cobro') : ''}
    ${verP && pedidas ? stat(esc(fDinero(pedidas)), 'Provisiones solicitadas') : ''}
    ${verP ? stat(esc(fDinero(provs)), 'Provisiones recibidas') : ''}
    ${verP ? stat(esc(fDinero(red(provs - aplicada))), 'Provisión sin aplicar') : ''}
    ${verG ? stat(esc(fDinero(pendG)), 'Gastos por facturar') : ''}
  </div>`;
  return apartado({ clave: `${e}:resumen`, titulo: 'Resumen económico', icon: 'wallet', pista: 'Honorarios, facturación, cobros, provisiones y gastos', contenido: cifras });
}

function tablaLineas(r) {
  if (!r.lineas?.length) return '<div class="vacio">Sin conceptos.</div>';
  return `<div class="tabla-wrap"><table class="tabla">
    <thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>
    <tbody>${r.lineas.map((l) => `<tr style="cursor:default">
      <td data-label="Concepto">${esc(l.concepto)}${l.suplido ? ' <span class="badge">Suplido</span>' : ''}</td>
      <td class="num" data-label="Cantidad">${fNum(l.cantidad)}</td>
      <td class="num" data-label="Precio">${fDinero(l.precio)}</td>
      <td class="num" data-label="Importe">${fDinero(red(l.cantidad * l.precio))}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

// ===================== Sombrear palabras de un documento (Word y PDF) =====================
// Se selecciona texto y se pulsa «Sombrear» o «Desombrear». Es reversible: Venia guarda el original y
// la lista de fragmentos; lo que se abre o descarga es la versión tapada.
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168';
let pdfjsCargado = null;
function cargarPdfjs() {
  if (!pdfjsCargado) {
    pdfjsCargado = (async () => {
      if (!document.querySelector('link[data-pdfjs]')) {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = `${PDFJS}/pdf_viewer.min.css`;
        l.dataset.pdfjs = '1';
        document.head.append(l);
      }
      const lib = await import(`${PDFJS}/pdf.min.mjs`);
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
      return lib;
    })().catch((e) => { pdfjsCargado = null; throw e; });
  }
  return pdfjsCargado;
}
let pdfLibCargado = null;
function cargarPdfLib() {
  if (!pdfLibCargado) {
    pdfLibCargado = new Promise((resolve, reject) => {
      if (window.PDFLib) return resolve(window.PDFLib);
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
      s.onload = () => resolve(window.PDFLib);
      s.onerror = () => { pdfLibCargado = null; reject(new Error('No se pudo cargar el generador de PDF. Comprueba la conexión.')); };
      document.head.append(s);
    });
  }
  return pdfLibCargado;
}

const puedeSombrear = (doc) => !doc.url && ['docx', 'pdf'].includes(extDe(doc));
const numFragmentos = (doc) => { try { return JSON.parse(doc.tapado || 'null')?.marcas?.length || 0; } catch { return 0; } };

async function vistaSombrear(el, id) {
  const D = await datos();
  const doc = D.documentos.find((x) => x.id === id);
  if (!doc) throw new Error('Documento no encontrado');
  if (!puedeSombrear(doc)) throw new Error('Solo se pueden sombrear documentos Word (.docx) y PDF');
  const info = await api(`/documentos/${id}/sombreado`);
  const volver = `#/e/documentos/${id}`;
  const ed = editorSombreado(el, {
    info,
    original: async () => (await fetch(`/api/documentos/${id}/original`, { credentials: 'same-origin' })).arrayBuffer(),
    cabecera: `
    <div class="page-head">
      <div class="titulo-volver">${botonVolver(volver)}<div><h1>${ico('file-pen-line')}Sombrear</h1><div class="sub"><a href="${volver}">${esc(doc.nombre)}</a></div></div></div>
      <div class="acciones">
        <button type="button" class="btn" id="sbQuitarTodo">${ico('rotate-ccw')}Quitar todo el sombreado</button>
        <a class="btn" href="${volver}">Cancelar</a>
        <button type="button" class="btn" id="sbGuardarComo">${ico('download')}${t('Guardar como…')}</button>
        <button type="button" class="btn primary" id="sbGuardar">${ico('check')}Guardar</button>
      </div>
    </div>`,
  });

  // Guarda el sombreado en el documento (el original se conserva y se puede destapar luego)
  const guardarSombreado = async () => {
    const marcas = ed.marcas();
    if (info.tipo === 'docx') {
      await api(`/documentos/${id}/sombreado`, { method: 'PUT', body: { marcas } });
    } else {
      const form = new FormData();
      form.append('marcas', JSON.stringify(marcas));
      if (marcas.length) form.append('archivo', await ed.pdfTapado(), 'tapado.pdf');
      await api(`/documentos/${id}/sombreado-pdf`, { method: 'POST', form });
    }
    invalidar('documentos');
    return marcas.length;
  };
  const botones = $$('#sbGuardar, #sbGuardarComo', el);
  const ocupado = (si) => { for (const x of botones) x.disabled = si; };
  $('#sbGuardar', el).onclick = async () => {
    const b = $('#sbGuardar', el);
    ocupado(true);
    b.innerHTML = `${ico('check')}Guardando…`;
    try {
      const n = await guardarSombreado();
      toast(n ? 'Sombreado guardado' : 'Sombreado quitado: el documento vuelve a ser el original');
      go(volver);
    } catch (err) {
      toast(err.message, 'error');
      ocupado(false);
      b.innerHTML = `${ico('check')}Guardar`;
    }
  };
  // «Guardar como…»: guarda el sombreado en el documento y además una copia donde se elija
  $('#sbGuardarComo', el).onclick = async () => {
    ocupado(true);
    try {
      // Tapado en PDF o Word, como quede el documento
      const ext = info.tipo === 'pdf' ? '.pdf' : (String(doc.archivo || '').match(/\.[^.]+$/) || ['.docx'])[0];
      const nombre = `${doc.nombre} (sombreado)${ext}`.replace(/[\\/:*?"<>|]/g, '-');
      let guardado = false;
      const hecho = await guardarComo(nombre, async () => { await guardarSombreado(); guardado = true; return `/api/documentos/${id}/archivo?descargar`; });
      if (hecho && guardado) go(volver);
      else ocupado(false);
    } catch (err) {
      toast(err.message, 'error');
      ocupado(false);
    }
  };
}

// ----- Herramientas de documentos: todo lo que se puede hacer con documentos, en un sitio -----
async function vistaHerramientasDocs(el) {
  const tarjeta = ({ href, accion, icono, titulo, texto }) => `
    ${href ? `<a class="hd-tarjeta" href="${href}">` : `<button type="button" class="hd-tarjeta" data-accion="${accion}">`}
      <span class="hd-icono">${ico(icono)}</span>
      <span class="hd-texto"><strong>${titulo}</strong><small>${texto}</small></span>
      ${ico('chevron-right', 'sm')}
    ${href ? '</a>' : '</button>'}`;
  const grupo = (titulo, tarjetas) => (tarjetas.some(Boolean) ? `<section class="hd-grupo"><h2>${titulo}</h2><div class="hd-rejilla">${tarjetas.filter(Boolean).map(tarjeta).join('')}</div></section>` : '');
  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver('#/e/documentos')}<div><h1>${ico('toolbox')}Herramientas de documentos</h1><div class="sub"><a href="#/e/documentos">Documentos</a></div></div></div></div>
    ${grupo('Crear y preparar', [
      funcion('imagenes-pdf') && { href: '#/e/documentos/imagenes-pdf', icono: 'images', titulo: 'Imágenes a PDF', texto: 'Junta fotos o escaneos en un solo PDF, en el orden que quieras.' },
      funcion('convertir') && { href: '#/e/documentos/convertir', icono: 'arrow-left-right', titulo: 'PDF ↔ Word', texto: 'Pasa un PDF a Word para editarlo, o un Word a PDF para enviarlo.' },
      funcion('sombrear') && { href: '#/e/documentos/sombrear', icono: 'file-pen-line', titulo: 'Sombrear un documento', texto: 'Tapa nombres, DNI o direcciones de un Word o PDF antes de compartirlo.' },
      moduloVisible('plantillas') && { href: '#/plantillas', icono: 'file-text', titulo: 'Plantillas', texto: 'Hoja de encargo, consentimiento RGPD… Se generan desde la ficha del cliente o del asunto.' },
    ])}
    ${grupo('Con tus clientes', [
      funcion('pedir-documentos') && { accion: 'pedir', icono: 'upload', titulo: 'Pedir documentos a un cliente', texto: 'Mándale un enlace para que te suba fotos o archivos sin registrarse.' },
      funcion('emails') && { accion: 'email', icono: 'send', titulo: 'Enviar documentos por email', texto: 'Elige el cliente y los documentos; salen desde tu correo.' },
      { href: '#/e/documentos/nuevo', icono: 'camera', titulo: 'Subir un documento', texto: 'Haz una foto, elige un archivo o guarda un enlace de OneDrive o Drive.' },
    ])}`;
  for (const b of $$('[data-accion]', el)) {
    b.onclick = async () => {
      const c = await elegirCliente(b.dataset.accion === 'pedir' ? 'Pedir documentos a…' : 'Enviar documentos a…');
      if (!c) return;
      if (b.dataset.accion === 'pedir') dialogoPedirDocumentos(c);
      else dialogoEmail({ tipo: 'documentos', clienteId: c.id, alTerminar: () => invalidar('contactos') });
    };
  }
}

// Diálogo para elegir un cliente (con búsqueda). Devuelve el cliente o null.
async function elegirCliente(titulo) {
  const D = await datos();
  const clientes = [...D.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (!clientes.length) {
    if (await confirmar(t('Todavía no tienes clientes. ¿Crear uno ahora?'), { boton: t('Crear cliente') })) go('#/e/clientes/nuevo');
    return null;
  }
  return new Promise((resolver) => {
    let elegido = null;
    const dlg = document.createElement('dialog');
    dlg.className = 'dialogo dlg-cliente';
    dlg.setAttribute('aria-labelledby', 'dlgTitulo');
    dlg.innerHTML = `
      <form novalidate>
        <h2 id="dlgTitulo" class="dlg-neutro">${ico('users')}${esc(t(titulo))}</h2>
        <input type="search" class="ec-buscar" placeholder="${t('Buscar cliente…')}" aria-label="${t('Buscar cliente')}" autocomplete="off">
        <div class="ec-lista" role="listbox" aria-label="${t('Clientes')}">${clientes.map((c) => `
          <button type="button" class="ec-cliente" role="option" data-id="${c.id}" data-busca="${esc(norm(`${c.nombre} ${c.nif || ''} ${c.email || ''}`))}">
            <strong>${esc(c.nombre)}</strong><small>${esc([c.nif, c.email].filter(Boolean).join(' · '))}</small>
          </button>`).join('')}</div>
        <div class="dialogo-acciones"><button type="button" class="btn" data-cancelar>Cancelar</button></div>
      </form>`;
    document.body.append(dlg);
    const buscar = $('.ec-buscar', dlg);
    buscar.oninput = () => { const q = norm(buscar.value); for (const b of $$('.ec-cliente', dlg)) b.hidden = !!q && !b.dataset.busca.includes(q); };
    buscar.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $$('.ec-cliente', dlg).find((b) => !b.hidden)?.click(); } };
    dlg.addEventListener('click', (ev) => {
      if (ev.target === dlg) return dlg.close();
      const b = ev.target.closest('.ec-cliente');
      if (!b) return;
      elegido = clientes.find((c) => c.id === Number(b.dataset.id));
      dlg.close();
    });
    $('[data-cancelar]', dlg).onclick = () => dlg.close();
    dlg.addEventListener('close', () => { dlg.remove(); resolver(elegido); });
    dlg.showModal();
    buscar.focus();
  });
}

// ----- Imágenes a PDF: todo se hace en el navegador; solo se sube si se guarda en un cliente -----
async function vistaImagenesPdf(el) {
  const volver = '#/e/documentos/herramientas';
  const paginas = []; // { id, archivo, url, giro }
  let sig = 1;
  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver(volver)}<div><h1>${ico('images')}Imágenes a PDF</h1><div class="sub"><a href="${volver}">Herramientas de documentos</a></div></div></div></div>
    <section class="seccion ip">
      <div class="subida ip-subida">
        <button type="button" class="btn big primary" data-abrir="foto">${ico('camera')}Hacer foto</button>
        <button type="button" class="btn big" data-abrir="archivo">${ico('image-plus')}Elegir imágenes</button>
        <input type="file" accept="image/*" capture="environment" hidden data-archivo="foto">
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" multiple hidden data-archivo="archivo">
      </div>
      <p class="muted ip-pista">${t('Cada imagen será una página. Arrástralas para cambiar el orden o usa las flechas. Las imágenes no salen de tu ordenador hasta que guardes el PDF en un cliente.')}</p>
      <ol class="ip-paginas" id="ipPaginas"></ol>
      <div class="ip-opciones" hidden>
        <div class="campo"><label for="ipNombre">${t('Nombre del PDF')}</label><input id="ipNombre" maxlength="150" value="${esc(`Documento ${fFecha(hoy())}`.replace(/\//g, '-'))}"></div>
        <div class="campo"><span class="etiqueta-campo">${t('Tamaño de página')}</span>
          <div class="segmentado" role="group" aria-label="${t('Tamaño de página')}">
            <button type="button" class="seg-opcion" data-tam="a4" aria-pressed="true">A4</button>
            <button type="button" class="seg-opcion" data-tam="imagen" aria-pressed="false">${t('Como la imagen')}</button>
          </div></div>
        <div class="campo"><span class="etiqueta-campo">${t('Márgenes')}</span>
          <div class="segmentado" role="group" aria-label="${t('Márgenes')}">
            <button type="button" class="seg-opcion" data-margen="1" aria-pressed="true">${t('Con margen')}</button>
            <button type="button" class="seg-opcion" data-margen="0" aria-pressed="false">${t('Sin margen')}</button>
          </div></div>
      </div>
      <div class="form-acciones ip-acciones" hidden>
        <button type="button" class="btn" id="ipGuardarComo">${ico('download')}${t('Guardar como…')}</button>
        <button type="button" class="btn" id="ipDescargar">${ico('download')}${t('Descargar PDF')}</button>
        <button type="button" class="btn primary" id="ipCliente">${ico('paperclip')}${t('Guardar en un cliente')}</button>
      </div>
    </section>`;
  const lista = $('#ipPaginas', el);
  let tam = 'a4';
  let margen = true;
  const pintar = () => {
    lista.innerHTML = paginas.map((p, i) => `
      <li class="ip-pag" draggable="true" data-id="${p.id}">
        <div class="ip-mini"><img src="${p.url}" alt="${t('Página')} ${i + 1}" style="transform:rotate(${p.giro}deg)"></div>
        <div class="ip-pie">
          <span class="ip-num">${i + 1}</span>
          <button type="button" class="btn small icono" data-mover="-1" aria-label="${t('Mover antes')}" ${i === 0 ? 'disabled' : ''}>${ico('arrow-left', 'sm')}</button>
          <button type="button" class="btn small icono" data-mover="1" aria-label="${t('Mover después')}" ${i === paginas.length - 1 ? 'disabled' : ''}>${ico('arrow-right', 'sm')}</button>
          <button type="button" class="btn small icono" data-girar aria-label="${t('Girar')}">${ico('rotate-cw', 'sm')}</button>
          <button type="button" class="btn small icono" data-quitar aria-label="${t('Quitar')}">${ico('trash-2', 'sm')}</button>
        </div>
      </li>`).join('');
    $('.ip-opciones', el).hidden = !paginas.length;
    $('.ip-acciones', el).hidden = !paginas.length;
  };
  const añadir = async (files) => {
    for (const f of files) {
      // Se comprueba que el navegador puede leerla (las HEIC del iPhone solo las abre Safari)
      try {
        const bmp = await createImageBitmap(f);
        bmp.close?.();
      } catch {
        toast(`No se puede leer «${f.name}». Si es una foto HEIC del iPhone, compártela como JPG o haz la foto desde aquí.`, 'error');
        continue;
      }
      paginas.push({ id: sig++, archivo: f, url: URL.createObjectURL(f), giro: 0 });
    }
    pintar();
  };
  for (const b of $$('[data-abrir]', el)) b.onclick = () => abrirSelector($(`[data-archivo="${b.dataset.abrir}"]`, el));
  for (const inp of $$('[data-archivo]', el)) inp.onchange = () => { añadir([...inp.files]); inp.value = ''; };
  // Arrastrar archivos encima de la zona
  const zona = $('.ip', el);
  zona.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('Files')) { ev.preventDefault(); zona.classList.add('arrastrando'); } });
  zona.addEventListener('dragleave', (ev) => { if (!zona.contains(ev.relatedTarget)) zona.classList.remove('arrastrando'); });
  zona.addEventListener('drop', (ev) => {
    zona.classList.remove('arrastrando');
    if (!ev.dataTransfer.files.length) return;
    ev.preventDefault();
    añadir([...ev.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
  });
  // Botones de cada página
  lista.addEventListener('click', (ev) => {
    const li = ev.target.closest('.ip-pag');
    const b = ev.target.closest('button');
    if (!li || !b) return;
    const i = paginas.findIndex((p) => p.id === Number(li.dataset.id));
    if (b.dataset.mover) {
      const j = i + Number(b.dataset.mover);
      [paginas[i], paginas[j]] = [paginas[j], paginas[i]];
    } else if ('girar' in b.dataset) {
      paginas[i].giro = (paginas[i].giro + 90) % 360;
    } else if ('quitar' in b.dataset) {
      URL.revokeObjectURL(paginas[i].url);
      paginas.splice(i, 1);
    }
    pintar();
    $(`.ip-pag[data-id="${li.dataset.id}"] [data-${b.dataset.mover ? 'mover' : 'girar'}]`, lista)?.focus();
  });
  // Reordenar arrastrando (ordenador)
  let arrastrada = null;
  lista.addEventListener('dragstart', (ev) => { arrastrada = ev.target.closest('.ip-pag'); arrastrada?.classList.add('moviendo'); ev.dataTransfer.effectAllowed = 'move'; });
  lista.addEventListener('dragend', () => { arrastrada?.classList.remove('moviendo'); arrastrada = null; });
  lista.addEventListener('dragover', (ev) => {
    if (!arrastrada) return;
    ev.preventDefault();
    const sobre = ev.target.closest('.ip-pag');
    if (!sobre || sobre === arrastrada) return;
    const r = sobre.getBoundingClientRect();
    const despues = ev.clientX > r.left + r.width / 2;
    sobre[despues ? 'after' : 'before'](arrastrada);
  });
  lista.addEventListener('drop', (ev) => {
    if (!arrastrada) return;
    ev.preventDefault();
    const orden = $$('.ip-pag', lista).map((li) => Number(li.dataset.id));
    paginas.sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id));
    pintar();
  });
  for (const b of $$('[data-tam]', el)) b.onclick = () => { tam = b.dataset.tam; for (const x of $$('[data-tam]', el)) x.setAttribute('aria-pressed', String(x === b)); };
  for (const b of $$('[data-margen]', el)) b.onclick = () => { margen = b.dataset.margen === '1'; for (const x of $$('[data-margen]', el)) x.setAttribute('aria-pressed', String(x === b)); };

  // El PDF: cada imagen (girada y reducida a 2400 px como mucho) en su página
  const crearPdf = async () => {
    const { PDFDocument } = await cargarPdfLib();
    const pdf = await PDFDocument.create();
    pdf.setTitle(nombrePdf().replace(/\.pdf$/, ''));
    for (const p of paginas) {
      const bmp = await createImageBitmap(p.archivo, { imageOrientation: 'from-image' });
      const girada = p.giro % 180 !== 0;
      const escala = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * escala);
      const h = Math.round(bmp.height * escala);
      const c = document.createElement('canvas');
      c.width = girada ? h : w;
      c.height = girada ? w : h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((p.giro * Math.PI) / 180);
      ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
      bmp.close?.();
      const jpg = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
      const img = await pdf.embedJpg(await jpg.arrayBuffer());
      const m = margen ? 28 : 0;
      // A4 (vertical u horizontal según la imagen) o una página del tamaño de la imagen (a 150 ppp)
      const [pw, ph] = tam === 'a4'
        ? (c.width > c.height ? [841.89, 595.28] : [595.28, 841.89])
        : [c.width * 72 / 150 + 2 * m, c.height * 72 / 150 + 2 * m];
      const k = Math.min((pw - 2 * m) / c.width, (ph - 2 * m) / c.height);
      const page = pdf.addPage([pw, ph]);
      page.drawImage(img, { x: (pw - c.width * k) / 2, y: (ph - c.height * k) / 2, width: c.width * k, height: c.height * k });
    }
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  };
  const nombrePdf = () => `${($('#ipNombre', el).value.trim() || 'Documento').replace(/[\\/:*?"<>|]/g, '-').replace(/\.pdf$/i, '')}.pdf`;
  const conBoton = (id, fn) => {
    const b = $(id, el);
    b.onclick = async () => {
      const antes = b.innerHTML;
      b.disabled = true;
      b.textContent = t('Creando el PDF…');
      try { await fn(); } catch (err) { toast(err.message || 'No se pudo crear el PDF', 'error'); }
      b.disabled = false;
      b.innerHTML = antes;
    };
  };
  conBoton('#ipGuardarComo', () => guardarComo(nombrePdf(), crearPdf));
  conBoton('#ipDescargar', async () => { descargarBlob(await crearPdf(), nombrePdf()); toast('PDF descargado'); });
  $('#ipCliente', el).onclick = () => dialogoGuardarEnCliente({ nombre: nombrePdf().replace(/\.pdf$/, ''), crear: crearPdf, ext: '.pdf' });
  pintar();
}

// Guardar un archivo hecho en el navegador en la documentación de un cliente (se sube como documento normal)
async function dialogoGuardarEnCliente({ nombre, crear, ext, clienteId = '', expedienteId = '', categoria = 'Otro' }) {
  const D = await datos();
  const dDoc = def('documentos');
  const campoDoc = (n, v) => campoHTML({ ...dDoc.fields.find((f) => f.name === n) }, v, D);
  await dialogoFormulario({
    titulo: t('Guardar en un cliente'), icono: 'paperclip', boton: t('Guardar'),
    cuerpo: `
      <div class="campo"><label for="gcNombre">${t('Nombre del documento')}</label><input id="gcNombre" required maxlength="150" value="${esc(nombre)}"></div>
      ${campoDoc('cliente_id', clienteId ?? '')}${campoDoc('expediente_id', expedienteId ?? '')}${campoDoc('categoria', categoria || 'Otro')}`,
    alAbrir: (dlg) => enlazarClienteAsunto($('form', dlg)),
    alEnviar: async (form) => {
      const blob = await crear();
      if (blob.size > MAX_MB * 1048576) throw new Error(`El archivo ocupa ${(blob.size / 1048576).toFixed(1)} MB y el máximo para guardarlo es ${MAX_MB} MB. Descárgalo o guárdalo como…`);
      const nom = $('#gcNombre', form).value.trim();
      const fd = new FormData();
      fd.append('nombre', nom);
      fd.append('nombre_original', `${nom.replace(/[\\/:*?"<>|]/g, '-')}${ext}`);
      for (const k of ['cliente_id', 'expediente_id', 'categoria']) fd.append(k, form.elements.namedItem(k).value);
      fd.append('archivo', blob, `${nom}${ext}`);
      const doc = await api('/documentos', { method: 'POST', form: fd });
      invalidar('documentos');
      toast('Documento guardado');
      go(`#/e/documentos/${doc.id}`);
    },
  });
}

// ----- PDF ↔ Word -----
// PDF → Word: se lee el texto de cada página con pdf.js y se ordena en líneas y párrafos. Se conservan
// títulos (tamaño de letra), negritas, cursivas, alineación y sangría; se quitan los números de página.
// El servidor arma el .docx (server/convertir.js). Imágenes y tablas no se pasan.
const DE_WORD = ['docx', 'doc', 'odt', 'rtf'];
async function pdfAEstructura(datosPdf, alProgreso) {
  const lib = await cargarPdfjs();
  const pdf = await lib.getDocument({ data: datosPdf }).promise;
  const paginas = [];
  let caracteres = 0;
  const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const percentil = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
  const NUM_PAGINA = /^\s*(p[áa]g(ina)?\.?\s*)?-?\s*\d{1,4}\s*-?(\s*(de|\/)\s*\d{1,4})?\s*$/i;
  // Inicio de un punto de lista: viñeta, «1.», «2)» o «a)». No «D.»: es «Don» en mitad de una frase.
  const VINETA = /^\s*([•·▪◦‣\-–—*]|\(?\d{1,3}[.)]|\(?[a-z]\))\s+/;
  for (let n = 1; n <= pdf.numPages; n++) {
    alProgreso?.(n, pdf.numPages);
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    // Los nombres reales de las fuentes (para negrita y cursiva) solo están tras cargar la página
    await page.getOperatorList();
    const tc = await page.getTextContent();
    const fuente = (id) => { try { return page.commonObjs.get(id)?.name || ''; } catch { return ''; } };
    const items = tc.items.filter((it) => typeof it.str === 'string' && it.str.length).map((it) => {
      const m = lib.Util.transform(vp.transform, it.transform);
      const tam = Math.hypot(m[2], m[3]) || 10;
      const nombreFuente = `${fuente(it.fontName)} ${tc.styles?.[it.fontName]?.fontFamily || ''}`;
      return { s: it.str, x: m[4], y: m[5], ancho: it.width * (vp.scale || 1), tam, negrita: /bold|black|heavy|semibold|demi/i.test(nombreFuente), cursiva: /italic|oblique/i.test(nombreFuente) };
    }).filter((it) => it.s.trim() || it.s === ' ');
    // 1. Líneas: trozos a la misma altura (de arriba abajo y de izquierda a derecha)
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const lineas = [];
    for (const it of items) {
      const l = lineas.slice(-3).find((x) => Math.abs(x.y - it.y) < Math.max(x.tam, it.tam) * 0.5);
      if (l) l.items.push(it); else lineas.push({ y: it.y, tam: it.tam, items: [it] });
    }
    for (const l of lineas) {
      l.items.sort((a, b) => a.x - b.x);
      l.trozos = [];
      let fin = null;
      for (const it of l.items) {
        let s = it.s;
        // Hueco entre trozos: se añade un espacio si no lo hay
        if (fin != null && it.x - fin > it.tam * 0.22 && !/\s$/.test(l.trozos.at(-1)?.t || '') && !/^\s/.test(s)) s = ` ${s}`;
        const ult = l.trozos.at(-1);
        const tam = Math.round(it.tam * 2) / 2;
        if (ult && ult.negrita === it.negrita && ult.cursiva === it.cursiva && Math.abs(ult.tam - tam) < 0.6) ult.t += s;
        else l.trozos.push({ t: s, negrita: it.negrita, cursiva: it.cursiva, tam });
        fin = it.x + it.ancho;
      }
      l.texto = l.trozos.map((r) => r.t).join('');
      l.x0 = l.items[0].x;
      l.x1 = Math.max(...l.items.map((it) => it.x + it.ancho));
      l.tam = mediana(l.items.map((it) => it.tam));
    }
    // 2. Fuera los números de página (arriba o abajo del todo)
    const utiles = lineas.filter((l) => l.texto.trim() && !((l.y < vp.height * 0.08 || l.y > vp.height * 0.92) && NUM_PAGINA.test(l.texto)));
    caracteres += utiles.reduce((c, l) => c + l.texto.trim().length, 0);
    // 3. Márgenes del texto en esta página
    const izq = percentil(utiles.map((l) => l.x0), 0.1);
    const der = percentil(utiles.map((l) => l.x1), 0.9);
    const anchoTexto = Math.max(1, der - izq);
    const centro = (izq + der) / 2;
    const alineacion = (l) => {
      const holguraIzq = l.x0 - izq;
      if (Math.abs((l.x0 + l.x1) / 2 - centro) < anchoTexto * 0.04 && holguraIzq > anchoTexto * 0.08) return 'centro';
      if (Math.abs(l.x1 - der) < anchoTexto * 0.03 && holguraIzq > anchoTexto * 0.3) return 'derecha';
      return 'izquierda';
    };
    // 4. Párrafos: se juntan las líneas seguidas con el mismo tamaño, alineación y margen
    const parrafos = [];
    let actual = null;
    let previa = null;
    for (const l of utiles) {
      const alin = alineacion(l);
      let nuevo = !actual;
      if (actual && previa) {
        const salto = l.y - previa.y;
        const corta = previa.x1 < der - anchoTexto * 0.12;
        nuevo = salto > Math.max(previa.tam, l.tam) * 1.75
          || Math.abs(l.tam - previa.tam) > previa.tam * 0.15
          || alin !== actual.alinear || alin !== 'izquierda'
          || (corta && /[.:;!?»”"]\s*$/.test(previa.texto))
          || previa.x1 < der - anchoTexto * 0.3
          || VINETA.test(l.texto)
          // Más metido que la línea anterior: empieza párrafo, salvo que siga el texto de un punto de lista
          || (l.x0 - previa.x0 > Math.max(10, l.tam * 0.9) && !(actual.xTexto != null && Math.abs(l.x0 - actual.xTexto) < Math.max(6, l.tam * 0.6)));
      }
      if (nuevo) {
        const salto = previa ? l.y - previa.y : 0;
        // En un punto de lista, dónde empieza el texto tras la viñeta (ahí siguen sus líneas)
        const xTexto = VINETA.test(l.texto) && l.items.length > 1 ? l.items.find((it, k) => k > 0 && it.s.trim())?.x ?? null : null;
        actual = {
          xTexto, alinear: alin, sangria: Math.max(0, Math.round(l.x0 - izq)), lineas: 0, llenas: 0,
          espacioAntes: previa && salto > l.tam * 1.75 ? Math.min(24, Math.round(salto - l.tam * 1.2)) : 0, trozos: [],
        };
        parrafos.push(actual);
      } else {
        // Unión entre líneas: guion de fin de línea + minúscula → palabra partida; si no, un espacio
        const ult = actual.trozos.at(-1);
        if (ult && /[a-záéíóúñü]-$/i.test(ult.t) && /^[a-záéíóúñü]/.test(l.texto)) ult.t = ult.t.slice(0, -1);
        else if (ult && !/\s$/.test(ult.t)) ult.t += ' ';
      }
      if (!nuevo && previa && previa.x1 >= der - anchoTexto * 0.03) actual.llenas++;
      actual.lineas++;
      for (const r of l.trozos) {
        const ult = actual.trozos.at(-1);
        if (ult && ult.negrita === r.negrita && ult.cursiva === r.cursiva && Math.abs(ult.tam - r.tam) < 0.6) ult.t += r.t;
        else actual.trozos.push({ ...r });
      }
      previa = l;
    }
    // Justificado: párrafos de varias líneas que llegan todas al margen derecho (menos la última)
    for (const p of parrafos) {
      if (p.alinear === 'izquierda' && p.lineas >= 3 && p.llenas >= p.lineas - 1) p.alinear = 'justificado';
      if (p.alinear !== 'izquierda' && p.alinear !== 'justificado') p.sangria = 0;
      for (const r of p.trozos) r.t = r.t.replace(/\s{2,}/g, ' ');
      delete p.lineas;
      delete p.llenas;
      delete p.xTexto;
    }
    paginas.push({ parrafos });
    page.cleanup();
  }
  return { estructura: { paginas }, caracteres, numPaginas: pdf.numPages };
}

async function vistaConvertir(el, q = {}) {
  const volver = '#/e/documentos/herramientas';
  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver(volver)}<div><h1>${ico('arrow-left-right')}PDF ↔ Word</h1><div class="sub"><a href="${volver}">Herramientas de documentos</a></div></div></div></div>
    <section class="seccion cv">
      <div class="cv-inicio">
        <div class="cv-sentidos">
          <div class="cv-sentido">${ico('file')}<span><strong>PDF → Word</strong><small>${t('Para editar el texto. Se mantienen párrafos, títulos, negritas y alineación; las imágenes y tablas no se pasan.')}</small></span></div>
          <div class="cv-sentido">${ico('file-text')}<span><strong>Word → PDF</strong><small>${t('Para enviarlo o firmarlo tal cual. Admite .docx, .doc, .odt y .rtf.')}</small></span></div>
        </div>
        ${campoSubida({ id: 'cvArchivo', accept: '.pdf,.docx,.doc,.odt,.rtf', titulo: 'Elige o arrastra el documento', pista: `PDF o Word · máximo ${MAX_MB} MB` })}
      </div>
      <div class="cv-resultado" id="cvResultado" hidden aria-live="polite"></div>
    </section>`;
  prepararSubidas(el);
  const caja = $('#cvResultado', el);
  const inicio = $('.cv-inicio', el);
  let origen = {}; // cliente y asunto del documento de Venia que se convierte (para proponerlos al guardar)

  const procesar = async (archivo, nombreBase) => {
    const ext = (archivo.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
    const aWord = ext === 'pdf';
    if (!aWord && !DE_WORD.includes(ext)) return toast('Solo se pueden convertir PDF y documentos Word (.docx, .doc, .odt, .rtf)', 'error');
    if (archivo.size > MAX_MB * 1048576) return toast(`El archivo supera el máximo de ${MAX_MB} MB`, 'error');
    const base = (nombreBase || archivo.name.replace(/\.[^.]+$/, '')).trim() || 'Documento';
    inicio.hidden = true;
    caja.hidden = false;
    caja.innerHTML = `<div class="cv-progreso"><span class="cv-girando">${ico('refresh-cw')}</span><span id="cvEstado">${t(aWord ? 'Leyendo el PDF…' : 'Convirtiendo a PDF…')}</span></div>`;
    const estado = (txt) => { const e = $('#cvEstado', caja); if (e) e.textContent = txt; };
    let blob;
    const avisos = [];
    try {
      if (aWord) {
        const r = await pdfAEstructura(await archivo.arrayBuffer(), (n, total) => estado(`${t('Leyendo la página')} ${n} ${t('de')} ${total}…`));
        if (!r.caracteres) throw new Error('Este PDF es una imagen escaneada: no tiene texto que pasar a Word.');
        if (r.caracteres < r.numPaginas * 40) avisos.push(t('Parte del PDF parece escaneada: solo se ha pasado el texto que se puede leer.'));
        estado(t('Creando el Word…'));
        blob = await api('/convertir/a-word', { method: 'POST', body: { estructura: r.estructura, nombre: base }, archivo: true });
        avisos.push(`${r.numPaginas} ${r.numPaginas === 1 ? t('página') : t('páginas')}. ${t('Revisa el resultado: las imágenes, tablas y columnas no se pasan, y el formato puede variar.')}`);
      } else {
        const fd = new FormData();
        fd.append('nombre', base);
        fd.append('archivo', archivo, archivo.name);
        blob = await api('/convertir/a-pdf', { method: 'POST', form: fd, archivo: true });
      }
    } catch (err) {
      caja.innerHTML = `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${esc(err.message || 'No se pudo convertir')}</span></p>
        <div class="form-acciones"><button type="button" class="btn" data-otro>${ico('arrow-left-right')}${t('Convertir otro')}</button></div>`;
      $('[data-otro]', caja).onclick = () => vistaConvertir(el);
      return;
    }
    const extFinal = aWord ? '.docx' : '.pdf';
    caja.innerHTML = `
      <div class="cv-hecho">
        <span class="cv-icono">${ico(aWord ? 'file-text' : 'file')}</span>
        <div><strong>${t(aWord ? 'Listo: ya es un Word' : 'Listo: ya es un PDF')}</strong><small>${esc(archivo.name)} → ${esc(base)}${extFinal} · ${esc(fTam(blob.size))}</small></div>
      </div>
      ${avisos.map((a) => `<p class="nota">${ico('triangle-alert', 'sm')}<span>${esc(a)}</span></p>`).join('')}
      <div class="campo"><label for="cvNombre">${t('Nombre del archivo')}</label><input id="cvNombre" maxlength="150" value="${esc(base)}"></div>
      <div class="form-acciones">
        <button type="button" class="btn" data-otro>${ico('arrow-left-right')}${t('Convertir otro')}</button>
        <button type="button" class="btn" data-guardar-como>${ico('download')}${t('Guardar como…')}</button>
        <button type="button" class="btn" data-descargar>${ico('download')}${t(aWord ? 'Descargar Word' : 'Descargar PDF')}</button>
        <button type="button" class="btn primary" data-cliente>${ico('paperclip')}${t('Guardar en un cliente')}</button>
      </div>`;
    const nombre = () => `${($('#cvNombre', caja).value.trim() || base).replace(/[\\/:*?"<>|]/g, '-')}${extFinal}`;
    $('[data-otro]', caja).onclick = () => vistaConvertir(el);
    $('[data-guardar-como]', caja).onclick = () => guardarComo(nombre(), () => blob).catch((err) => toast(err.message, 'error'));
    $('[data-descargar]', caja).onclick = () => { descargarBlob(blob, nombre()); toast('Documento descargado'); };
    $('[data-cliente]', caja).onclick = () => dialogoGuardarEnCliente({
      nombre: nombre().slice(0, -extFinal.length), crear: async () => blob, ext: extFinal, clienteId: origen.cliente_id, expedienteId: origen.expediente_id, categoria: origen.categoria,
    });
  };

  $('#cvArchivo', el).addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) procesar(f); });

  // Desde la ficha de un documento (?doc=id): se convierte ese documento
  if (q.doc) {
    const D = await datos();
    const doc = D.documentos.find((x) => x.id === Number(q.doc));
    if (!doc || doc.url) return toast('Ese documento no se puede convertir', 'error');
    origen = { cliente_id: doc.cliente_id, expediente_id: doc.expediente_id, categoria: doc.categoria };
    try {
      const r = await fetch(`/api/documentos/${doc.id}/archivo?descargar`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('No se pudo abrir el documento');
      const ext = extDe(doc);
      await procesar(new File([await r.blob()], `${doc.nombre}.${ext}`), doc.nombre);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
}

// ----- Sombrear un archivo suelto (Documentos → «Sombrear»): se sube, se tapa y se descarga o se guarda -----
// Mientras se sombrea, el archivo solo está en el navegador; el servidor lo recibe al terminar.
async function vistaSombrearSuelto(el) {
  const volver = '#/e/documentos/herramientas';
  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver(volver)}<div><h1>${ico('file-pen-line')}Sombrear un documento</h1><div class="sub"><a href="${volver}">Herramientas de documentos</a></div></div></div></div>
    <section class="seccion sb-inicio">
      <ol class="sb-pasos">
        <li><span class="sb-num">1</span><span><strong>Sube un Word o un PDF.</strong> Mientras lo sombreas no se guarda en Venia.</span></li>
        <li><span class="sb-num">2</span><span><strong>Tapa lo que no se deba leer:</strong> toca las palabras o busca un nombre o DNI.</span></li>
        <li><span class="sb-num">3</span><span><strong>Elige qué hacer:</strong> descargarlo o guardarlo en un cliente, en Word o en PDF.</span></li>
      </ol>
      ${campoSubida({ id: 'sbArchivo', accept: '.docx,.pdf', titulo: 'Elige o arrastra el documento', pista: `Word (.docx) o PDF · máximo ${MAX_MB} MB` })}
    </section>`;
  prepararSubidas(el);
  const inp = $('#sbArchivo', el);
  inp.addEventListener('change', async () => {
    const archivo = inp.files[0];
    if (!archivo) return;
    const ext = archivo.name.split('.').pop().toLowerCase();
    if (!['docx', 'pdf'].includes(ext)) return toast('Solo se pueden sombrear documentos Word (.docx) y PDF', 'error');
    if (archivo.size > MAX_MB * 1048576) return toast(`El archivo supera el máximo de ${MAX_MB} MB`, 'error');
    try {
      let info = { tipo: 'pdf', marcas: [] };
      if (ext === 'docx') {
        const fd = new FormData();
        fd.append('archivo', archivo, archivo.name);
        info = await api('/sombrear/texto', { method: 'POST', form: fd });
      }
      editorSuelto(el, archivo, info);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function editorSuelto(el, archivo, info) {
  const ed = editorSombreado(el, {
    info,
    original: () => archivo.arrayBuffer(),
    cabecera: `
    <div class="page-head">
      <div class="titulo-volver">${botonVolver('#/e/documentos/herramientas')}<div><h1>${ico('file-pen-line')}Sombrear un documento</h1><div class="sub"><span>${esc(archivo.name)}</span></div></div></div>
      <div class="acciones">
        <button type="button" class="btn" id="sbOtro">${ico('upload')}Otro documento</button>
        <button type="button" class="btn" id="sbQuitarTodo">${ico('rotate-ccw')}Quitar todo el sombreado</button>
        <button type="button" class="btn primary" id="sbTerminar">${ico('download')}Descargar o guardar</button>
      </div>
    </div>`,
  });
  $('#sbOtro', el).onclick = async () => {
    if (ed.marcas().length && !(await confirmar(t('¿Empezar con otro documento? Lo que has tapado en este se perderá.'), { boton: t('Empezar de nuevo') }))) return;
    vistaSombrearSuelto(el);
  };
  $('#sbTerminar', el).onclick = () => {
    if (!ed.listo()) return toast('Espera a que se cargue el documento', 'error');
    dialogoResultadoSombreado(archivo, info, ed);
  };
}

// Al terminar: formato (Word o PDF) y destino (descargar o guardar en la documentación de un cliente)
async function dialogoResultadoSombreado(archivo, info, ed) {
  const D = await datos();
  const dDoc = def('documentos');
  const marcas = ed.marcas();
  const n = marcas.length;
  let formato = info.tipo;
  let destino = 'descargar';
  const base = archivo.name.replace(/\.[^.]+$/, '');
  const campoDoc = (nombreCampo, valor) => campoHTML({ ...dDoc.fields.find((f) => f.name === nombreCampo) }, valor, D);
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo sb-resultado';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('file-pen-line')}Documento sombreado</h2>
      <p class="muted sb-resumen">${n ? `${n} ${n === 1 ? 'fragmento tapado' : 'fragmentos tapados'}.` : 'No has tapado nada: saldrá igual que el original.'}</p>
      <div class="campo">
        <span class="etiqueta-campo">Formato</span>
        <div class="segmentado" role="group" aria-label="Formato">
          <button type="button" class="seg-opcion" data-formato="docx">${ico('file-text', 'sm')}Word</button>
          <button type="button" class="seg-opcion" data-formato="pdf">${ico('file', 'sm')}PDF</button>
        </div>
        <small data-aviso-formato></small>
      </div>
      <div class="campo"><label for="sbNombre">Nombre del archivo</label><input id="sbNombre" maxlength="150" autocomplete="off" spellcheck="false" value="${esc(`${base} (sombreado)`)}"></div>
      <div class="campo">
        <span class="etiqueta-campo">¿Qué quieres hacer?</span>
        <div class="segmentado sb-destino" role="group" aria-label="Qué hacer con el documento">
          <button type="button" class="seg-opcion" data-destino="descargar">${ico('download', 'sm')}Descargar</button>
          <button type="button" class="seg-opcion" data-destino="guardar">${ico('paperclip', 'sm')}Guardar en un cliente</button>
        </div>
      </div>
      <div class="sb-guardar">
        ${campoDoc('cliente_id', '')}
        ${campoDoc('expediente_id', '')}
        ${campoDoc('categoria', 'Otro')}
      </div>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>Volver a sombrear</button>
        <button type="button" class="btn" id="sbGuardarComo">${ico('download')}${t('Guardar como…')}</button>
        <button type="submit" class="btn primary" id="sbHacer"></button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  const selCliente = form.elements.namedItem('cliente_id');
  enlazarClienteAsunto(form);
  const pintar = () => {
    for (const b of $$('[data-formato]', dlg)) b.setAttribute('aria-pressed', String(b.dataset.formato === formato));
    for (const b of $$('[data-destino]', dlg)) b.setAttribute('aria-pressed', String(b.dataset.destino === destino));
    $('.sb-guardar', dlg).hidden = destino !== 'guardar';
    selCliente.required = destino === 'guardar';
    $('[data-aviso-formato]', dlg).textContent = t(info.tipo === 'pdf' && formato === 'docx'
      ? 'Cada página irá como imagen dentro del Word: lo tapado no se puede recuperar y el texto no se podrá editar.'
      : info.tipo === 'docx' && formato === 'pdf'
        ? 'El PDF se crea a partir del Word, con lo tapado en negro.'
        : destino === 'guardar' && n ? 'Podrás seguir cambiando lo tapado desde la ficha del documento.' : '');
    $('#sbHacer', dlg).innerHTML = destino === 'guardar' ? `${ico('paperclip')}${t('Guardar en el cliente')}` : `${ico('download')}${t(formato === 'pdf' ? 'Descargar PDF' : 'Descargar Word')}`;
  };
  const nombreArchivo = () => $('#sbNombre', dlg).value.trim() || `${base} (sombreado)`;
  // Lo que se envía al servidor para hacer el documento tapado
  // `soloArchivo`: para «Guardar como…», que devuelve el archivo aunque esté elegido «Guardar en un cliente»
  const prepararEnvio = async (soloArchivo = false) => {
    const dest = soloArchivo ? 'descargar' : destino;
    const fd = new FormData();
    fd.append('tipo', info.tipo);
    fd.append('formato', formato);
    fd.append('destino', dest);
    fd.append('nombre', nombreArchivo());
    fd.append('marcas', JSON.stringify(marcas));
    if (dest === 'guardar') {
      for (const k of ['cliente_id', 'expediente_id', 'categoria']) fd.append(k, form.elements.namedItem(k).value);
    }
    fd.append('original', archivo, archivo.name);
    // PDF: lo tapado se hace aquí (cada página como imagen); el servidor no ve el texto debajo
    if (info.tipo === 'pdf' && formato === 'docx') {
      const pags = await ed.paginasTapadas();
      pags.forEach((p, i) => fd.append('paginas', p.jpg, `pagina${i + 1}.jpg`));
      fd.append('tamanos', JSON.stringify(pags.map(({ ancho, alto }) => ({ ancho, alto }))));
    } else if (info.tipo === 'pdf' && n) {
      fd.append('tapado', await ed.pdfTapado(), 'tapado.pdf');
    }
    return fd;
  };
  $('#sbGuardarComo', dlg).onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      const nombre = `${nombreArchivo().replace(/[\\/:*?"<>|]/g, '-')}.${formato}`;
      if (await guardarComo(nombre, async () => api('/sombrear/resultado', { method: 'POST', form: await prepararEnvio(true), archivo: true })) && destino !== 'guardar') dlg.close(); // con «Guardar en un cliente» elegido, el diálogo sigue abierto para guardarlo también allí
    } catch (err) {
      toast(err.message, 'error');
    }
    b.disabled = false;
  };
  for (const b of $$('[data-formato]', dlg)) b.onclick = () => { formato = b.dataset.formato; pintar(); };
  for (const b of $$('[data-destino]', dlg)) b.onclick = () => { destino = b.dataset.destino; pintar(); if (destino === 'guardar') selCliente.focus(); };
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  pintar();

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    const boton = $('#sbHacer', dlg);
    boton.disabled = true;
    boton.textContent = t(destino === 'guardar' ? 'Guardando…' : 'Preparando…');
    try {
      const fd = await prepararEnvio();
      if (destino === 'guardar') {
        const doc = await api('/sombrear/resultado', { method: 'POST', form: fd });
        invalidar('documentos');
        dlg.close();
        toast('Documento guardado');
        go(`#/e/documentos/${doc.id}`);
        return;
      }
      const blob = await api('/sombrear/resultado', { method: 'POST', form: fd, archivo: true });
      descargarBlob(blob, `${nombreArchivo().replace(/[\\/:*?"<>|]/g, '-')}.${formato}`);
      toast('Documento descargado');
      dlg.close();
    } catch (err) {
      toast(err.message, 'error');
      boton.disabled = false;
      pintar();
    }
  };
  dlg.showModal();
}

// Editor de sombreado: lo usan el sombreado de un documento guardado y el de un archivo suelto.
// `cabecera` es el HTML de arriba (debe tener el botón #sbQuitarTodo); `original()` da el PDF original.
function editorSombreado(el, { info, cabecera, original }) {
  let marcas = (info.marcas || []).map((m) => ({ ...m }));
  el.innerHTML = `${cabecera}
    <ol class="sb-pasos">
      <li><span class="sb-num">1</span><span><strong>Toca una palabra</strong> para taparla. Tócala otra vez para destaparla.</span></li>
      <li><span class="sb-num">2</span><span><strong>¿Un trozo más largo?</strong> <span class="solo-tactil">Mantén el dedo pulsado sobre el texto, ajusta la selección y pulsa «Tapar» abajo.</span><span class="solo-raton">Selecciónalo arrastrando el ratón y pulsa «Tapar».</span></span></li>
      <li><span class="sb-num">3</span><span><strong>¿Un nombre o DNI que se repite?</strong> Escríbelo en el buscador y pulsa «Tapar todas».</span></li>
      ${info.tipo === 'pdf' ? `<li><span class="sb-num">4</span><span><strong>¿Una imagen o un texto que no se deja seleccionar?</strong> Pulsa «Recuadro» y arrastra de una esquina a otra: se tapa esa zona entera.</span></li>` : ''}
    </ol>
    <div class="sb-herramientas" id="sbHerr">
      <form class="sb-buscar" id="sbBuscar" role="search">
        <input type="search" id="sbTexto" placeholder="Nombre, DNI, teléfono…" aria-label="Texto que tapar en todo el documento" enterkeyhint="done" autocomplete="off" spellcheck="false">
        <button class="btn small" type="submit">${ico('eye-off', 'sm')}Tapar todas</button>
      </form>
      <div class="sb-herr-fin">
        <span class="sb-estado muted" id="sbEstado" aria-live="polite"></span>
        ${info.tipo === 'pdf' ? `<button type="button" class="btn small sb-recuadro" id="sbRecuadro" aria-pressed="false" title="Arrastra de una esquina a otra para tapar una zona (imágenes, sellos, firmas…)">${ico('square-dashed', 'sm')}Recuadro</button>` : ''}
        <button type="button" class="btn small" id="sbDeshacer" disabled>${ico('undo-2', 'sm')}Deshacer</button>
      </div>
    </div>
    <div class="sb-hoja ${info.tipo}" id="sbHoja"><div class="cargando">Cargando…</div></div>
    <p class="muted sb-pie">Al abrir, descargar o compartir el documento, lo tapado sale en negro y no se puede leer. El original se conserva en Venia y lo puedes cambiar cuando quieras.</p>
    <div class="sb-barra" id="sbBarra" hidden role="toolbar" aria-label="Texto seleccionado">
      <button type="button" class="btn small sb-sombrear" data-sb="sombrear">${ico('eye-off', 'sm')}Tapar</button>
      <button type="button" class="btn small" data-sb="todas" title="Tapa todas las veces que aparece este texto en el documento">${ico('eye-off', 'sm')}Todas las veces</button>
      <button type="button" class="btn small" data-sb="desombrear">${ico('eye', 'sm')}Destapar</button>
    </div>`;
  const hoja = $('#sbHoja', el);
  const barra = $('#sbBarra', el);
  let cambios = false;
  // Deshacer: copia de las marcas antes de cada cambio
  const historial = [];
  const apuntar = () => {
    historial.push(marcas.map((m) => ({ ...m })));
    if (historial.length > 100) historial.shift();
    cambios = true;
  };
  const estado = () => {
    $('#sbEstado', el).textContent = marcas.length
      ? `${marcas.length} fragmento${marcas.length === 1 ? '' : 's'} sombreado${marcas.length === 1 ? '' : 's'}${cambios ? ' · sin guardar' : ''}`
      : (cambios ? 'Nada sombreado · sin guardar' : 'Nada sombreado');
    $('#sbDeshacer', el).disabled = !historial.length;
  };
  const repintar = () => (info.tipo === 'docx' ? pintarDocx() : pintarMarcasPdf());

  // ---------- Word: el texto por párrafos; cada trozo sabe su posición en el texto completo ----------
  const pintarDocx = () => {
    hoja.innerHTML = info.parrafos.map((p) => {
      const ini = p.ini;
      const fin = ini + p.texto.length;
      const cortes = new Set([ini, fin]);
      for (const m of marcas) { if (m.fin > ini && m.ini < fin) { cortes.add(Math.max(ini, m.ini)); cortes.add(Math.min(fin, m.fin)); } }
      const pos = [...cortes].sort((a, b) => a - b);
      let html = '';
      for (let i = 0; i < pos.length - 1; i++) {
        const a = pos[i];
        const b = pos[i + 1];
        const tapado = marcas.some((m) => m.ini <= a && m.fin >= b);
        html += `<span data-ini="${a}" class="${tapado ? 'sb-marca' : ''}">${esc(p.texto.slice(a - ini, b - ini))}</span>`;
      }
      return `<p class="sb-p">${html || '&nbsp;'}</p>`;
    }).join('') || '<div class="vacio">Este documento no tiene texto.</div>';
    estado();
  };
  // Posición en el texto completo de un punto de la selección
  const posicion = (nodo, off) => {
    if (nodo.nodeType !== 3) {
      const hijo = nodo.childNodes[off];
      if (hijo) { const w = document.createTreeWalker(hijo, NodeFilter.SHOW_TEXT); const t = hijo.nodeType === 3 ? hijo : w.nextNode(); if (t) return posicion(t, 0); }
      const w = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT);
      let ultimo = null;
      for (let t = w.nextNode(); t; t = w.nextNode()) ultimo = t;
      return ultimo ? posicion(ultimo, ultimo.length) : null;
    }
    const span = nodo.parentElement?.closest('[data-ini]');
    return span ? Number(span.dataset.ini) + off : null;
  };
  const rangoDocx = (r) => {
    const a = posicion(r.startContainer, r.startOffset);
    const b = posicion(r.endContainer, r.endOffset);
    return a == null || b == null || b <= a ? null : { ini: a, fin: b };
  };
  const textoEntre = (a, b) => info.parrafos.filter((p) => p.ini < b && p.ini + p.texto.length > a)
    .map((p) => p.texto.slice(Math.max(0, a - p.ini), b - p.ini)).join(' ');
  const sombrearDocx = (r, poner) => {
    // Se quita lo que se solape y, si es «sombrear», se añade el tramo uniendo los contiguos
    const fuera = [];
    for (const m of marcas) {
      if (m.fin <= r.ini || m.ini >= r.fin) { fuera.push(m); continue; }
      if (m.ini < r.ini) fuera.push({ ini: m.ini, fin: r.ini });
      if (m.fin > r.fin) fuera.push({ ini: r.fin, fin: m.fin });
    }
    if (poner) fuera.push({ ini: r.ini, fin: r.fin });
    fuera.sort((x, y) => x.ini - y.ini);
    const unidas = [];
    for (const m of fuera) {
      const u = unidas.at(-1);
      if (u && m.ini <= u.fin) u.fin = Math.max(u.fin, m.fin); else unidas.push({ ...m });
    }
    marcas = unidas.map((m) => ({ ...m, texto: textoEntre(m.ini, m.fin).slice(0, 300) }));
  };

  // ---------- PDF: páginas dibujadas con su capa de texto seleccionable y los recuadros encima ----------
  let pdf = null;
  const paginas = [];
  const pintarMarcasPdf = () => {
    for (const pg of paginas) {
      pg.capa.innerHTML = marcas.filter((m) => m.pagina === pg.n)
        .map((m) => `<div class="sb-caja" style="left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%"></div>`).join('');
    }
    estado();
  };
  const cargarPdf = async () => {
    const lib = await cargarPdfjs();
    const datosPdf = await original();
    pdf = await lib.getDocument({ data: datosPdf }).promise;
    hoja.innerHTML = '';
    const ancho = Math.min(hoja.clientWidth || 860, 900);
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: ancho / base.width });
      const div = document.createElement('div');
      div.className = 'sb-pagina';
      div.style.width = `${vp.width}px`;
      div.style.height = `${vp.height}px`;
      div.style.setProperty('--scale-factor', vp.scale);
      const canvas = document.createElement('canvas');
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = `${vp.width}px`;
      canvas.style.height = `${vp.height}px`;
      const capa = document.createElement('div');
      capa.className = 'sb-cajas';
      const texto = document.createElement('div');
      texto.className = 'textLayer';
      div.append(canvas, capa, texto);
      hoja.append(div);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: texto, viewport: vp }).render();
      paginas.push({ n, div, capa, page, base });
    }
    pintarMarcasPdf();
  };
  // Recuadros (en fracciones de la página) de la selección, uno por trozo de texto.
  // Solo cuenta el texto: si la selección cruza de una página a otra, el rango abarca
  // también elementos enteros (la capa de pdf.js que ocupa toda la página) y se taparía todo.
  const rectsTexto = (r) => {
    const rects = [];
    const w = document.createTreeWalker(hoja, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (!t.data.trim() || !r.intersectsNode(t) || !t.parentElement.closest('.textLayer')) continue;
      const sub = document.createRange();
      sub.selectNodeContents(t);
      if (t === r.startContainer) sub.setStart(t, r.startOffset);
      if (t === r.endContainer) sub.setEnd(t, r.endOffset);
      if (sub.collapsed) continue;
      rects.push(...sub.getClientRects());
    }
    return rects;
  };
  const cajasSeleccion = (r) => {
    const out = [];
    for (const rc of rectsTexto(r)) {
      if (rc.width < 1 || rc.height < 1) continue;
      for (const pg of paginas) {
        const b = pg.div.getBoundingClientRect();
        if (rc.bottom <= b.top || rc.top >= b.bottom || rc.right <= b.left || rc.left >= b.right) continue;
        const x = (Math.max(rc.left, b.left) - b.left) / b.width;
        const y = (Math.max(rc.top, b.top) - b.top) / b.height;
        const w = (Math.min(rc.right, b.right) - Math.max(rc.left, b.left)) / b.width;
        const h = (Math.min(rc.bottom, b.bottom) - Math.max(rc.top, b.top)) / b.height;
        // Un poco de margen para que no asome el borde de las letras
        const mx = 1.5 / b.width;
        const my = 1.5 / b.height;
        out.push({ pagina: pg.n, x: Math.max(0, x - mx), y: Math.max(0, y - my), w: Math.min(1, w + 2 * mx), h: Math.min(1, h + 2 * my) });
      }
    }
    return out;
  };
  const cruza = (a, b) => a.pagina === b.pagina && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  // ---------- Tapar todas las veces que aparece un texto ----------
  const taparTodas = (buscado, seleccion = null) => {
    let n = 0;
    if (info.tipo === 'docx') {
      for (const p of info.parrafos) {
        for (let i = p.texto.indexOf(buscado); i >= 0; i = p.texto.indexOf(buscado, i + buscado.length)) {
          if (!n) apuntar();
          sombrearDocx({ ini: p.ini + i, fin: p.ini + i + buscado.length }, true);
          n++;
        }
      }
    } else {
      const w = document.createTreeWalker(hoja, NodeFilter.SHOW_TEXT);
      const nodos = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.parentElement.closest('.textLayer')) nodos.push(t);
      for (const t of nodos) {
        for (let i = t.data.indexOf(buscado); i >= 0; i = t.data.indexOf(buscado, i + buscado.length)) {
          const rr = document.createRange();
          rr.setStart(t, i);
          rr.setEnd(t, i + buscado.length);
          const cajas = cajasSeleccion(rr).filter((c) => !marcas.some((m) => cruza(m, c) && Math.abs(m.x - c.x) < 0.002 && Math.abs(m.y - c.y) < 0.002));
          if (!n) apuntar();
          marcas.push(...cajas.map((c) => ({ ...c, texto: buscado.slice(0, 300) })));
          n++;
        }
      }
      // Si el texto ocupa varias líneas no se encuentra trozo a trozo: al menos se tapa la selección
      if (!n && seleccion) {
        apuntar();
        marcas.push(...cajasSeleccion(seleccion).map((c) => ({ ...c, texto: buscado.slice(0, 300) })));
        n = 1;
      }
    }
    repintar();
    return n;
  };

  // ---------- Tocar una palabra: la tapa; tocar algo tapado: lo destapa ----------
  const LETRA = /[\p{L}\p{N}@._\-/]/u;
  const BORDE = /[._\-/]/;
  const palabraEn = (s, i) => {
    let a = Math.min(i, s.length);
    if (!LETRA.test(s[a] ?? '') && LETRA.test(s[a - 1] ?? '')) a--; // tocado justo al final de la palabra
    if (!LETRA.test(s[a] ?? '')) return null;
    let b = a;
    while (a > 0 && LETRA.test(s[a - 1])) a--;
    while (b < s.length && LETRA.test(s[b])) b++;
    // Sin el punto final ni guiones sueltos en los extremos
    while (b > a && BORDE.test(s[b - 1])) b--;
    while (a < b && BORDE.test(s[a])) a++;
    return b > a ? { a, b } : null;
  };
  const caretEn = (x, y) => {
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      return p?.offsetNode ? { nodo: p.offsetNode, off: p.offset } : null;
    }
    const r = document.caretRangeFromPoint?.(x, y);
    return r ? { nodo: r.startContainer, off: r.startOffset } : null;
  };
  // La palabra tiene que estar bajo el dedo (no la más cercana a un margen en blanco)
  const bajoElDedo = (rango, x, y) => [...rango.getClientRects()].some((rc) => x >= rc.left - 6 && x <= rc.right + 6 && y >= rc.top - 6 && y <= rc.bottom + 6);

  const tocar = (ev) => {
    const { clientX: x, clientY: y } = ev;
    if (info.tipo === 'docx') {
      const tapada = ev.target.closest?.('.sb-marca');
      if (tapada) {
        const pos = Number(tapada.dataset.ini);
        const m = marcas.find((mm) => pos >= mm.ini && pos < mm.fin);
        if (!m) return;
        apuntar();
        sombrearDocx({ ini: m.ini, fin: m.fin }, false);
        return repintar();
      }
      const c = caretEn(x, y);
      if (!c || c.nodo.nodeType !== 3 || !hoja.contains(c.nodo)) return;
      const w = palabraEn(c.nodo.data, c.off);
      if (!w) return;
      const rr = document.createRange();
      rr.setStart(c.nodo, w.a);
      rr.setEnd(c.nodo, w.b);
      if (!bajoElDedo(rr, x, y)) return;
      // La palabra puede seguir en el trozo de al lado (si una parte ya estaba tapada): se amplía en el párrafo
      const pos = posicion(c.nodo, c.off);
      const p = info.parrafos.find((pp) => pos >= pp.ini && pos <= pp.ini + pp.texto.length);
      const wp = p && palabraEn(p.texto, pos - p.ini);
      if (!wp) return;
      apuntar();
      sombrearDocx({ ini: p.ini + wp.a, fin: p.ini + wp.b }, true);
      return repintar();
    }
    const pg = paginas.find((pp) => pp.div.contains(ev.target));
    if (!pg) return;
    const b = pg.div.getBoundingClientRect();
    const fx = (x - b.left) / b.width;
    const fy = (y - b.top) / b.height;
    const tocadas = marcas.filter((m) => m.pagina === pg.n && fx >= m.x && fx <= m.x + m.w && fy >= m.y && fy <= m.y + m.h);
    if (tocadas.length) {
      apuntar();
      marcas = marcas.filter((m) => !tocadas.includes(m));
      return repintar();
    }
    const c = caretEn(x, y);
    if (!c || c.nodo.nodeType !== 3 || !c.nodo.parentElement?.closest('.textLayer')) return;
    const w = palabraEn(c.nodo.data, c.off);
    if (!w) return;
    const rr = document.createRange();
    rr.setStart(c.nodo, w.a);
    rr.setEnd(c.nodo, w.b);
    if (!bajoElDedo(rr, x, y)) return;
    const cajas = cajasSeleccion(rr);
    if (!cajas.length) return;
    apuntar();
    marcas.push(...cajas.map((cj) => ({ ...cj, texto: c.nodo.data.slice(w.a, w.b) })));
    repintar();
  };

  // ---------- Barra para el texto seleccionado (junto a la selección; en el móvil, fija abajo) ----------
  const tactil = matchMedia('(pointer: coarse)');
  const seleccionEnHoja = () => {
    const s = getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return null;
    const r = s.getRangeAt(0);
    if (hoja.contains(r.commonAncestorContainer)) return r;
    // Se soltó el ratón fuera del documento (entre páginas, en el margen…): vale la parte que cae dentro
    const ini = hoja.contains(r.startContainer);
    const fin = hoja.contains(r.endContainer);
    if (!ini && !fin) return null;
    const c = r.cloneRange();
    if (!ini) c.setStart(hoja, 0);
    if (!fin) c.setEnd(hoja, hoja.childNodes.length);
    return c;
  };
  let puntero = null; // dónde se soltó el ratón, para poner la barra a mano
  const mostrarBarra = () => {
    const r = seleccionEnHoja();
    if (!r) { barra.hidden = true; return; }
    barra.hidden = false;
    if (tactil.matches) { barra.style.top = ''; barra.style.left = ''; return; }
    const rc = r.getBoundingClientRect();
    const h = barra.offsetHeight;
    const bw = barra.offsetWidth;
    const maxTop = innerHeight - h - 8;
    let top = rc.top - h - 8 < 8 ? rc.bottom + 8 : rc.top - h - 8;
    let left = rc.left + rc.width / 2 - bw / 2;
    // Selección más alta que la pantalla (varias páginas): la barra va junto al ratón, siempre a la vista
    if ((top < 8 || top > maxTop) && puntero) {
      top = puntero.y - h - 12 < 8 ? puntero.y + 16 : puntero.y - h - 12;
      left = puntero.x - bw / 2;
    }
    barra.style.top = `${Math.max(8, Math.min(maxTop, top))}px`;
    barra.style.left = `${Math.max(8, Math.min(innerWidth - bw - 8, left))}px`;
  };
  const alSoltar = (ev) => {
    if (ev?.clientX != null) puntero = { x: ev.clientX, y: ev.clientY };
    setTimeout(mostrarBarra, 10);
  };
  // En el documento entero: la selección puede terminar fuera de la hoja
  let pulsadoEnHoja = false;
  hoja.addEventListener('mousedown', () => { pulsadoEnHoja = true; });
  const alSoltarFuera = (ev) => {
    if (!pulsadoEnHoja) return;
    pulsadoEnHoja = false;
    if (!hoja.contains(ev.target)) alSoltar(ev);
  };
  document.addEventListener('mouseup', alSoltarFuera);
  hoja.addEventListener('mouseup', (ev) => { pulsadoEnHoja = false; alSoltar(ev); });
  hoja.addEventListener('keyup', alSoltar);
  // En el móvil la selección se ajusta con los tiradores del sistema: la barra sigue a la selección
  let esperaSel = 0;
  const alMoverSeleccion = () => {
    if (tactil.matches) { clearTimeout(esperaSel); esperaSel = setTimeout(mostrarBarra, 120); return; }
    if (!seleccionEnHoja()) barra.hidden = true;
  };
  document.addEventListener('selectionchange', alMoverSeleccion);
  const alDesplazar = () => { if (!tactil.matches) barra.hidden = true; };
  addEventListener('scroll', alDesplazar, { passive: true });
  addEventListener('hashchange', () => {
    document.removeEventListener('selectionchange', alMoverSeleccion);
    document.removeEventListener('mouseup', alSoltarFuera);
    removeEventListener('scroll', alDesplazar);
  }, { once: true });

  // Un toque (sin selección en curso) tapa o destapa la palabra
  let habiaSeleccion = false;
  hoja.addEventListener('pointerdown', () => { habiaSeleccion = !!seleccionEnHoja(); });
  hoja.addEventListener('click', (ev) => {
    if (modoRecuadro || habiaSeleccion || ev.detail > 1 || seleccionEnHoja()) return;
    tocar(ev);
  });

  // ---------- PDF: recuadro a mano (imágenes, sellos o texto escaneado que el OCR no reconoce) ----------
  // Con «Recuadro» activo se arrastra de una esquina a otra; un toque sobre un recuadro lo quita.
  let modoRecuadro = false;
  const bRecuadro = $('#sbRecuadro', el);
  const ponerModo = (si) => {
    modoRecuadro = si;
    bRecuadro?.setAttribute('aria-pressed', String(si));
    hoja.classList.toggle('sb-dibujando', si);
    if (si) { getSelection().removeAllRanges(); barra.hidden = true; }
  };
  if (bRecuadro) bRecuadro.onclick = () => ponerModo(!modoRecuadro);
  let trazo = null;
  const zonaDe = (tz, ev) => {
    const b = tz.pg.div.getBoundingClientRect();
    const dentro = (v, a, z) => Math.max(a, Math.min(z, v));
    const x1 = dentro(tz.x0, b.left, b.right);
    const x2 = dentro(ev.clientX, b.left, b.right);
    const y1 = dentro(tz.y0, b.top, b.bottom);
    const y2 = dentro(ev.clientY, b.top, b.bottom);
    return {
      x: (Math.min(x1, x2) - b.left) / b.width, y: (Math.min(y1, y2) - b.top) / b.height,
      w: Math.abs(x2 - x1) / b.width, h: Math.abs(y2 - y1) / b.height, px: Math.abs(x2 - x1), py: Math.abs(y2 - y1), b,
    };
  };
  const moverTrazo = (ev) => {
    if (!trazo || ev.pointerId !== trazo.id) return;
    const z = zonaDe(trazo, ev);
    Object.assign(trazo.div.style, { left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.w * 100}%`, height: `${z.h * 100}%` });
  };
  hoja.addEventListener('pointerdown', (ev) => {
    if (!modoRecuadro || ev.button > 0) return;
    const pg = paginas.find((pp) => pp.div.contains(ev.target));
    if (!pg) return;
    ev.preventDefault();
    const div = document.createElement('div');
    div.className = 'sb-caja sb-caja-nueva';
    pg.capa.append(div);
    trazo = { pg, x0: ev.clientX, y0: ev.clientY, div, id: ev.pointerId };
    pg.div.setPointerCapture?.(ev.pointerId);
    moverTrazo(ev);
  });
  hoja.addEventListener('pointermove', moverTrazo);
  const terminarTrazo = (ev) => {
    if (!trazo || ev.pointerId !== trazo.id) return;
    const tz = trazo;
    trazo = null;
    tz.div.remove();
    if (ev.type === 'pointercancel') return;
    const z = zonaDe(tz, ev);
    if (z.px < 6 || z.py < 6) {
      // Un toque sin arrastrar: quita el recuadro que haya debajo
      const fx = (ev.clientX - z.b.left) / z.b.width;
      const fy = (ev.clientY - z.b.top) / z.b.height;
      const tocadas = marcas.filter((m) => m.pagina === tz.pg.n && fx >= m.x && fx <= m.x + m.w && fy >= m.y && fy <= m.y + m.h);
      if (!tocadas.length) return;
      apuntar();
      marcas = marcas.filter((m) => !tocadas.includes(m));
      return repintar();
    }
    apuntar();
    marcas.push({ pagina: tz.pg.n, x: z.x, y: z.y, w: z.w, h: z.h, texto: 'Zona tapada a mano' });
    repintar();
  };
  hoja.addEventListener('pointerup', terminarTrazo);
  hoja.addEventListener('pointercancel', terminarTrazo);

  barra.addEventListener('mousedown', (ev) => ev.preventDefault()); // que no se pierda la selección
  barra.onclick = (ev) => {
    const b = ev.target.closest('[data-sb]');
    const r = seleccionEnHoja();
    if (!b || !r) return;
    if (b.dataset.sb === 'todas') {
      const buscado = r.toString().trim();
      if (!buscado) return;
      const n = taparTodas(buscado, r);
      toast(`Sombreado ${n} ${n === 1 ? 'vez' : 'veces'}`);
      getSelection().removeAllRanges();
      barra.hidden = true;
      return;
    }
    const poner = b.dataset.sb === 'sombrear';
    if (info.tipo === 'docx') {
      const rango = rangoDocx(r);
      if (!rango) return;
      apuntar();
      sombrearDocx(rango, poner);
    } else {
      const cajas = cajasSeleccion(r);
      if (!cajas.length) return;
      apuntar();
      if (poner) {
        const texto = r.toString().trim().slice(0, 300);
        marcas.push(...cajas.map((c) => ({ ...c, texto })));
      } else {
        marcas = marcas.filter((m) => !cajas.some((c) => cruza(m, c)));
      }
    }
    repintar();
    getSelection().removeAllRanges();
    barra.hidden = true;
  };

  // Buscador: tapa todas las veces que aparece lo escrito
  $('#sbBuscar', el).onsubmit = (ev) => {
    ev.preventDefault();
    const inp = $('#sbTexto', el);
    const buscado = inp.value.trim();
    if (!buscado) { inp.focus(); return; }
    if (info.tipo === 'pdf' && !paginas.length) return toast('Espera a que se cargue el documento', 'error');
    const n = taparTodas(buscado);
    if (!n) return toast(`No aparece «${buscado}» en el documento`, 'error');
    toast(`Sombreado ${n} ${n === 1 ? 'vez' : 'veces'}`);
    inp.value = '';
    inp.blur();
  };

  $('#sbDeshacer', el).onclick = () => {
    if (!historial.length) return;
    marcas = historial.pop();
    repintar();
  };

  $('#sbQuitarTodo', el).onclick = () => {
    if (!marcas.length) return;
    apuntar();
    marcas = [];
    repintar();
  };

  // PDF: cada página como imagen JPEG con los recuadros negros (el texto tapado no queda en el archivo).
  // Devuelve [{ jpg, ancho, alto }] con el tamaño de la página en puntos.
  const paginasTapadas = async () => {
    const out = [];
    for (const pg of paginas) {
      const vp = pg.page.getViewport({ scale: Math.min(2.2, 1800 / pg.base.width) });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      await pg.page.render({ canvasContext: ctx, viewport: vp }).promise;
      ctx.fillStyle = '#000';
      for (const m of marcas.filter((x) => x.pagina === pg.n)) ctx.fillRect(m.x * c.width, m.y * c.height, m.w * c.width, m.h * c.height);
      out.push({ jpg: await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9)), ancho: pg.base.width, alto: pg.base.height });
    }
    return out;
  };
  const pdfTapado = async () => {
    const { PDFDocument } = await cargarPdfLib();
    const salida = await PDFDocument.create();
    for (const { jpg, ancho, alto } of await paginasTapadas()) {
      const img = await salida.embedJpg(await jpg.arrayBuffer());
      const p = salida.addPage([ancho, alto]);
      p.drawImage(img, { x: 0, y: 0, width: ancho, height: alto });
    }
    return new Blob([await salida.save()], { type: 'application/pdf' });
  };

  if (info.tipo === 'docx') pintarDocx();
  else {
    // Se dibuja cuando la vista ya está en la página (hace falta su ancho)
    setTimeout(() => cargarPdf().catch((err) => { hoja.innerHTML = `<div class="error">${esc(err.message || 'No se pudo abrir el PDF')}</div>`; }), 0);
  }
  return {
    marcas: () => marcas,
    pdfTapado,
    paginasTapadas,
    listo: () => info.tipo === 'docx' || paginas.length > 0,
  };
}

function visor(doc) {
  const ext = extDe(doc);
  const url = `/api/documentos/${doc.id}/archivo`;
  let html;
  if (IMAGENES.includes(ext)) html = `<img class="visor-img" src="${url}" alt="${esc(doc.nombre)}">`;
  else if (ext === 'pdf') html = `<iframe class="visor" src="${url}" title="${esc(doc.nombre)}"></iframe><p class="muted">Si no se ve (en algunos móviles pasa), usa el botón «Abrir».</p>`;
  else html = `<div class="nota">${ico('file', 'sm')}<span>Los archivos ${esc(ext.toUpperCase())} no se pueden previsualizar aquí. Usa «Descargar» para abrirlo.</span></div>`;
  const n = numFragmentos(doc);
  const aviso = n ? `<p class="nota">${ico('file-pen-line', 'sm')}<span>Tiene ${n} fragmento${n === 1 ? '' : 's'} sombreado${n === 1 ? '' : 's'}: es lo que se ve, se descarga y se comparte. El original sigue en Venia; para cambiarlo usa «Sombrear».</span></p>` : '';
  return `${aviso}${html}<p class="muted" style="margin-bottom:0">${esc(doc.nombre_original || '')} · ${fTam(doc.tamano)}</p>`;
}

async function vistaFicha(el, e, id, q = {}) {
  const d = def(e);
  const conPlantillas = e === 'clientes' || e === 'expedientes';
  const [D, plantillas] = await Promise.all([datos(), conPlantillas ? api('/plantillas').catch(() => []) : null]);
  const r = D[e].find((x) => x.id === id);
  if (!r) throw new Error(`${d.singular} no encontrado`);

  const acciones = [];
  if (e === 'facturas') {
    acciones.push(`<a class="btn" href="#/e/facturas/${id}/imprimir">${ico('printer')}Imprimir o PDF</a>`);
    acciones.push(`<a class="btn" href="/api/facturas/${id}/docx" download>${ico('file-text')}Descargar Word</a>`);
    if (r.estado === 'Borrador') acciones.push(`<button class="btn primary" data-estado="Emitida">${ico('send')}Emitir minuta</button>`);
    if (r.estado === 'Emitida' && moduloVisible('pagos')) {
      const q2 = new URLSearchParams({ cliente_id: r.cliente_id, factura_id: r.id, importe: String(pendienteFactura(D, r)), volver: `#/e/facturas/${r.id}` });
      if (r.expediente_id) q2.set('expediente_id', r.expediente_id);
      acciones.push(`<a class="btn primary" href="#/e/pagos/nuevo?${q2}">${ico('wallet')}Registrar pago</a>`);
    }
    if (r.estado === 'Emitida') acciones.push(`<button class="btn primary" data-estado="Pagada">${ico('circle-check')}Marcar como pagada</button>`);
    // Enviar la factura por email (desde el correo del abogado) y reclamarla si está vencida
    if (funcion('emails') && ['Emitida', 'Pagada'].includes(r.estado)) acciones.push(`<button class="btn" data-email-factura="factura">${ico('send')}Enviar por email</button>`);
    if (funcion('emails') && r.estado === 'Emitida' && r.vencimiento && r.vencimiento < hoy() && pendienteFactura(D, r) > 0) {
      acciones.push(`<button class="btn" data-email-factura="recordatorio">${ico('mail')}Reclamar pago</button>`);
    }
  }
  // Generar un documento desde una plantilla activa, guardarlo y enviarlo
  if ((e === 'clientes' || (e === 'expedientes' && r.cliente_id)) && moduloVisible('plantillas')) {
    acciones.push(`<button class="btn primary" data-enviar-docs ${e === 'expedientes' ? `data-asunto="${r.id}"` : ''}>${ico('file-pen-line')}Enviar documentos</button>`);
  }
  if (e === 'clientes') {
    if (funcion('emails')) acciones.push(`<button class="btn" data-email-cliente>${ico('send')}Enviar email</button>`);
    if (funcion('pedir-documentos', 'documentos')) acciones.push(`<button class="btn" data-pedir-docs>${ico('upload')}Pedir documentos</button>`);
  }
  // Documento: a la vista abrir, guardar como, editar y borrar; enviar, firmar, sombrear y convertir van en «Más acciones»
  const mas = [];
  const itemMas = (attrs, icono, texto, enlace) => (enlace
    ? `<a class="menu-item" role="menuitem" href="${enlace}">${ico(icono)}${texto}</a>`
    : `<button type="button" class="menu-item" role="menuitem" ${attrs}>${ico(icono)}${texto}</button>`);
  if (e === 'documentos' && r.cliente_id && funcion('emails')) mas.push(itemMas('data-email-doc', 'send', 'Enviar por email'));
  if (e === 'documentos' && r.cliente_id && !r.url) mas.push(itemMas('data-whatsapp-doc', 'message-circle', 'Enviar por WhatsApp'));
  const firmable = e === 'documentos' && !r.url && ['pdf', ...DE_WORD].includes(extDe(r)) && funcion('firma');
  if (firmable) mas.push(itemMas('data-pedir-firma', 'signature', 'Pedir firma'));
  if (e === 'expedientes') {
    const cliente = D.clientes.find((c) => c.id === r.cliente_id);
    if (cliente && funcion('emails')) acciones.push(`<button class="btn" data-email-cliente data-asunto="${r.id}">${ico('send')}Enviar email</button>`);
    if (cliente && funcion('pedir-documentos', 'documentos')) acciones.push(`<button class="btn" data-pedir-docs>${ico('upload')}Pedir documentos</button>`);
    if (!['Cerrado', 'Archivado'].includes(r.estado)) acciones.push(`<button class="btn" data-cerrar-asunto>${ico('circle-check')}Cerrar asunto</button>`);
  }
  if (e === 'documentos' && r.url) {
    acciones.push(`<a class="btn primary" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${ico('external-link')}Abrir en ${esc(servicioEnlace(r.url))}</a>`);
  } else if (e === 'documentos') {
    acciones.push(`<a class="btn" href="/api/documentos/${id}/archivo" target="_blank" rel="noopener">${ico('external-link')}Abrir</a>`);
    acciones.push(`<button type="button" class="btn" data-guardar-como>${ico('download')}Guardar como…</button>`);
    if (puedeSombrear(r) && funcion('sombrear')) mas.push(itemMas('', 'file-pen-line', 'Sombrear', `#/e/documentos/${id}/sombrear`));
    if (!funcion('convertir')) { /* PDF ↔ Word oculto */ } else if (extDe(r) === 'pdf') mas.push(itemMas('', 'arrow-left-right', 'Convertir a Word', `#/e/documentos/convertir?doc=${id}`));
    else if (DE_WORD.includes(extDe(r))) mas.push(itemMas('', 'arrow-left-right', 'Convertir a PDF', `#/e/documentos/convertir?doc=${id}`));
  }
  if (mas.length) {
    acciones.push(`<div class="menu-mas">
      <button type="button" class="btn" data-mas aria-haspopup="menu" aria-expanded="false" aria-controls="menuMas">${ico('ellipsis-vertical')}Más acciones${ico('chevron-down', 'sm menu-mas-flecha')}</button>
      <div class="menu-mas-lista" id="menuMas" role="menu" hidden>${mas.join('')}</div>
    </div>`);
  }
  if (e === 'plazos' && !r.completado) acciones.push(`<button class="btn primary" data-completar>${ico('check')}Marcar como hecho</button>`);
  if (e === 'provisiones' && !provRecibida(r)) acciones.push(`<button class="btn primary" data-recibida>${ico('circle-check')}Marcar como recibida</button>`);
  if (!(e === 'facturas' && r.estado === 'Anulada')) {
    acciones.push(`<a class="btn" href="#/e/${e}/${id}/editar">${ico('pencil')}${e === 'facturas' && r.estado !== 'Borrador' ? 'Cambiar estado' : 'Editar'}</a>`);
  }
  if (!(e === 'facturas' && r.estado !== 'Borrador')) acciones.push(`<button class="btn danger" data-borrar>${ico('trash-2')}Borrar</button>`);

  // El campo que da nombre a la ficha ya está en el título, no se repite.
  const campos = d.fields.filter((f) => f.type !== 'lines' && !(e === 'facturas' && f.computed) && f.name !== d.display
    && !(e === 'clientes' && f.name === 'nif') // el DNI ya va en la cabecera
    && !f.soloEnlace // el enlace tiene su propio bloque
    && f.name !== 'nota_entregada' // va en la barra de estado
    && r[f.name] != null && r[f.name] !== '' && !(f.type === 'checkbox' && !r[f.name]));
  // Resumen (agenda y cobros) dentro del bloque de datos de la ficha de cliente o asunto
  const ctxResumen = e === 'clientes' ? 'cliente' : e === 'expedientes' ? 'asunto' : null;
  const resumenArriba = ctxResumen && visible(`${ctxResumen}:resumen-arriba`) ? resumenFicha(D, e, r) : '';
  const pieRegistro = r.creado_por || r.created_at
    ? `<p class="pie-registro">${ico('clock', 'sm')}<span>Creado</span>${r.creado_por ? ` <span>por</span> <strong>${esc(r.creado_por)}</strong>` : ''}${r.created_at ? ` · ${esc(fFechaHora(r.created_at))}` : ''}</p>`
    : '';
  // Cliente y asunto: las notas van a la derecha de los datos (aprovechan el hueco); debajo, el resumen
  const notasAparte = !!ctxResumen && campos.some((f) => f.name === 'notas');
  const celda = (f) => `
    <div class="${f.type === 'textarea' && !notasAparte ? 'full' : ''}"><dt>${esc(f.label)}</dt><dd>${fmtValor(f, r[f.name], D)}</dd></div>`;
  const datosHtml = `<dl class="ficha">${campos.filter((f) => !(notasAparte && f.name === 'notas')).map(celda).join('')}</dl>`;
  const fNotas = campos.find((f) => f.name === 'notas');
  let cuerpo = `<section class="seccion">${e === 'expedientes' ? barraEstadoAsunto(D, r, { editable: true }) : ''}${notasAparte
    ? `<div class="ficha-con-notas">${datosHtml}<dl class="ficha ficha-notas">${celda(fNotas)}</dl></div>`
    : datosHtml}${resumenArriba}${pieRegistro}</section>`;
  if (e === 'facturas') {
    cuerpo += seccion('Conceptos', `${tablaLineas(r)}<div class="totales">${htmlTotales(r, r.iva, r.irpf, r.provision_aplicada)}</div>`);
    const envios = [
      r.enviada ? `Enviada por email el ${fFechaHora(r.enviada)}${r.enviada_a ? ` a ${r.enviada_a}` : ''}` : '',
      r.recordatorios ? `${r.recordatorios} ${r.recordatorios === 1 ? 'recordatorio de pago enviado' : 'recordatorios de pago enviados'}${r.recordatorio_ultimo ? ` (el último, el ${fFecha(r.recordatorio_ultimo)})` : ''}` : '',
    ].filter(Boolean);
    if (envios.length) cuerpo = cuerpo.replace('</section>', `<p class="nota envios-factura">${ico('mail', 'sm')}<span>${envios.map(esc).join('. ')}.</span></p></section>`);
  }
  if (e === 'documentos' && r.url) {
    cuerpo += seccion('Documento externo', `<p class="enlace-externo">${ico('external-link', 'sm')}<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a></p>
      <p class="muted" style="margin:0">Está guardado en ${esc(servicioEnlace(r.url))}. Para verlo necesitas tener acceso a ese sitio.</p>`);
  } else if (e === 'documentos') cuerpo += `<div id="firmasDoc"></div>${seccion('Vista previa', visor(r))}`;
  // La documentación va primero, justo debajo de los datos.
  // Solo las secciones visibles según Configuración (módulo y sección de esa ficha)
  const ctx = e === 'clientes' ? 'cliente' : e === 'expedientes' ? 'asunto' : null;
  const relacionadas = (d.related || []).filter((re) => (ctx ? seccionVisible(ctx, re) : moduloVisible(re)));
  if (relacionadas[0] === 'documentos') cuerpo += seccionRelacionada(D, e, r, relacionadas.shift());
  if (e === 'expedientes' || e === 'clientes') cuerpo += resumenEconomico(D, e, r);
  for (const re of relacionadas) cuerpo += seccionRelacionada(D, e, r, re);

  // Cliente: DNI en la cabecera (con aviso si falta) y dos vistas, general y por asuntos.
  let sub = `<a href="#/e/${e}">${esc(d.label)}</a>${e === 'facturas' ? badgeEstado(r.estado) : ''}`;
  let pestanas = '';
  let avisoDni = '';
  if (e === 'clientes') {
    const tipoDoc = r.tipo === 'Empresa' ? 'CIF' : 'DNI';
    sub += r.nif ? `<span class="dni">${tipoDoc} <strong>${esc(r.nif)}</strong></span>` : `<span class="badge warn">Falta ${tipoDoc}</span>`;
    if (!r.nif) {
      avisoDni = `
        <form class="aviso aviso-dni" id="fDni" novalidate>
          ${ico('triangle-alert', 'sm')}
          <label for="dniRapido">Falta el ${tipoDoc} de este cliente. Añádelo para que salga en minutas y plantillas:</label>
          <div class="fila"><input id="dniRapido" name="nif" placeholder="${r.tipo === 'Empresa' ? 'B12345678' : '12345678Z'}" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
          <button class="btn small primary" type="submit">Guardar</button></div>
        </form>`;
    }
    const nAsuntos = D.expedientes.filter((x) => x.cliente_id === r.id).length;
    // La pestaña «Por asuntos» se puede ocultar en Configuración
    const conPestana = visible('cliente:por-asuntos');
    const porAsuntos = conPestana && q.vista === 'asuntos';
    pestanas = conPestana ? `
      <div class="pestanas" role="tablist" aria-label="Vistas del cliente">
        <a role="tab" href="#/e/clientes/${r.id}" aria-selected="${!porAsuntos}" ${porAsuntos ? '' : 'aria-current="page"'}>${ico('layout-dashboard', 'sm')}Vista general</a>
        <a role="tab" href="#/e/clientes/${r.id}?vista=asuntos" aria-selected="${porAsuntos}" ${porAsuntos ? 'aria-current="page"' : ''}>${ico('folder-open', 'sm')}Por asuntos <span class="cuenta">${nAsuntos}</span></a>
      </div>` : '';
    if (porAsuntos) cuerpo = vistaPorAsuntos(D, r, q.asunto === 'sin' ? 'sin' : Number(q.asunto) || null);
  }

  el.innerHTML = `
    <div class="page-head">
      <div class="titulo-volver">${botonVolver(destinoVolver(`#/e/${e}/${id}`, `#/e/${e}`))}<div><h1>${ico(d.icon)}${esc(nombre(e, r))}</h1><div class="sub">${sub}</div></div></div>
      <div class="acciones">${acciones.join('')}</div>
    </div>
    ${avisoDni}
    ${pestanas}
    ${cuerpo}`;

  const fDni = $('#fDni', el);
  if (fDni) {
    fDni.onsubmit = async (ev) => {
      ev.preventDefault();
      const nif = $('#dniRapido', el).value.trim().toUpperCase().replace(/[\s.-]/g, '');
      if (!nif) return toast('Escribe el DNI, NIE o CIF', 'error');
      const fallo = errorNif(nif);
      if (fallo) return toast(fallo, 'error');
      try {
        await api(`/clientes/${r.id}`, { method: 'PUT', body: { nif } });
        invalidar('clientes');
        toast('DNI guardado');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  // Se hace después de que la vista entre en la página (render la inserta al terminar).
  if (e === 'clientes' || e === 'expedientes') prepararPlegables(el);
  for (const b of $$('.resumen-ficha [data-ir]', el)) {
    b.onclick = () => {
      if (b.dataset.ir === 'por-asuntos') return go(`#/e/clientes/${r.id}?vista=asuntos`);
      const d2 = $(`[data-plegable="${b.dataset.ir}"]`, el);
      if (!d2) return;
      d2.open = true;
      d2.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    };
  }
  if (q.asunto) setTimeout(() => document.getElementById(`asunto-${q.asunto === 'sin' ? 'sin' : Number(q.asunto)}`)?.scrollIntoView({ block: 'start' }), 0);

  // Documento: «Guardar como…» (elegir carpeta y nombre)
  const bGuardarComo = $('[data-guardar-como]', el);
  if (bGuardarComo) bGuardarComo.onclick = () => guardarComo(nombreDescarga(r), () => `/api/documentos/${id}/archivo?descargar`).catch((err) => toast(err.message, 'error'));
  // «Más acciones» del documento: se abre y cierra con el botón, fuera, con Escape o al elegir; flechas para moverse
  const bMas = $('[data-mas]', el);
  if (bMas) {
    const lista = $('#menuMas', el);
    const items = () => $$('.menu-item', lista);
    const cerrar = (foco) => { lista.hidden = true; bMas.setAttribute('aria-expanded', 'false'); if (foco) bMas.focus(); };
    bMas.onclick = (ev) => {
      ev.stopPropagation();
      lista.hidden = !lista.hidden;
      bMas.setAttribute('aria-expanded', String(!lista.hidden));
      if (!lista.hidden) items()[0]?.focus();
    };
    lista.addEventListener('click', (ev) => { if (ev.target.closest('.menu-item')) cerrar(); });
    lista.addEventListener('keydown', (ev) => {
      const l = items();
      const i = l.indexOf(document.activeElement);
      if (ev.key === 'Escape') { ev.preventDefault(); cerrar(true); }
      else if (ev.key === 'ArrowDown') { ev.preventDefault(); l[(i + 1) % l.length].focus(); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); l[(i - 1 + l.length) % l.length].focus(); }
      else if (ev.key === 'Home' || ev.key === 'End') { ev.preventDefault(); l[ev.key === 'Home' ? 0 : l.length - 1].focus(); }
      else if (ev.key === 'Tab') cerrar();
    });
    document.addEventListener('click', function fuera(ev) {
      if (!document.contains(lista)) return document.removeEventListener('click', fuera);
      if (!lista.hidden && !ev.target.closest('.menu-mas')) cerrar();
    });
  }
  const bWhats = $('[data-whatsapp-doc]', el);
  if (bWhats) bWhats.onclick = () => enviarPorWhatsApp(r, D.clientes.find((c) => c.id === r.cliente_id) || {}, bMas || bWhats);
  // Emails a clientes y enlace para que suban documentos
  const tras = () => { invalidar('contactos', 'facturas'); render({ mantenerScroll: true }); };
  for (const b of $$('[data-email-factura]', el)) b.onclick = () => dialogoEmail({ tipo: b.dataset.emailFactura, facturaId: r.id, alTerminar: tras });
  // Email al cliente; desde un asunto salen primero los documentos de ese asunto
  for (const b of $$('[data-email-cliente]', el)) {
    b.onclick = () => dialogoEmail({ tipo: 'documentos', clienteId: e === 'clientes' ? r.id : r.cliente_id, expedienteId: Number(b.dataset.asunto) || null, alTerminar: tras });
  }
  for (const b of $$('[data-enviar-docs]', el)) {
    b.onclick = () => dialogoEnviarDocumentos({
      clienteId: e === 'clientes' ? r.id : r.cliente_id, expedienteId: Number(b.dataset.asunto) || null,
      plantillas: plantillas || [], alTerminar: () => render({ mantenerScroll: true }),
    });
  }
  const bEmailDoc = $('[data-email-doc]', el);
  if (bEmailDoc) bEmailDoc.onclick = () => dialogoEmail({ tipo: 'documentos', clienteId: r.cliente_id, documentos: [r.id], alTerminar: tras });
  enlazarPasos(el);
  const bCerrar = $('[data-cerrar-asunto]', el);
  if (bCerrar) bCerrar.onclick = () => cerrarAsuntos([r], () => render({ mantenerScroll: true }));
  const bFirma = $('[data-pedir-firma]', el);
  if (bFirma) bFirma.onclick = () => dialogoPedirFirma(r, D.clientes.find((c) => c.id === r.cliente_id), () => render({ mantenerScroll: true }));
  if (firmable) pintarFirmasDoc($('#firmasDoc', el), r.id);
  const bPedir = $('[data-pedir-docs]', el);
  if (bPedir) bPedir.onclick = () => (e === 'expedientes' ? dialogoPedirDocumentos(D.clientes.find((c) => c.id === r.cliente_id), r.id) : dialogoPedirDocumentos(r));
  // Desde el panel («Reclamar») o un enlace: la factura se abre con el email ya preparado
  if (e === 'facturas' && q.reclamar && funcion('emails') && ['Emitida', 'Pagada'].includes(r.estado)) {
    setTimeout(() => dialogoEmail({ tipo: 'recordatorio', facturaId: r.id, alTerminar: () => { invalidar('contactos', 'facturas'); go(`#/e/facturas/${r.id}`); } }), 0);
  }

  const borrar = $('[data-borrar]', el);
  if (borrar && e === 'clientes') {
    borrar.onclick = () => dialogoBorrarCliente(r);
  } else if (borrar) {
    borrar.onclick = async () => {
      // Un gasto se borra con sus justificantes
      const nJust = e === 'gastos' ? D.documentos.filter((x) => x.gasto_id === r.id).length : 0;
      const conJust = nJust ? (ING() ? ` Its ${nJust === 1 ? 'receipt' : `${nJust} receipts`} will also be deleted.` : ` También se ${nJust === 1 ? 'borrará su justificante' : `borrarán sus ${nJust} justificantes`}.`) : '';
      if (!(await confirmar(ING() ? `Delete “${nombre(e, r)}”?${conJust} This cannot be undone.` : `¿Borrar ${d.singular.toLowerCase()} «${nombre(e, r)}»?${conJust} No se puede deshacer.`))) return;
      try {
        await api(`/${e}/${id}`, { method: 'DELETE' });
        invalidar(e, ...(e === 'facturas' ? ['gastos'] : e === 'pagos' ? ['facturas'] : e === 'gastos' ? ['documentos'] : []));
        toast('Borrado');
        const padre = r.expediente_id ? `#/e/expedientes/${r.expediente_id}` : r.cliente_id ? `#/e/clientes/${r.cliente_id}` : `#/e/${e}`;
        go(destinoVolver(`#/e/${e}/${id}`, padre));
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  for (const b of $$('[data-estado]', el)) {
    b.onclick = async () => {
      if (b.dataset.estado === 'Emitida' && !(await confirmar(t('Al emitirla se le asigna número y ya no se podrá modificar ni borrar (solo anular). ¿Emitir?'), { boton: t('Emitir') }))) return;
      try {
        await api(`/facturas/${id}`, { method: 'PUT', body: { estado: b.dataset.estado } });
        invalidar('facturas', 'gastos');
        toast(b.dataset.estado === 'Emitida' ? 'Minuta emitida' : 'Minuta marcada como pagada');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  // Provisión solicitada que el cliente ya ha pagado: pasa a recibida con la fecha de hoy
  const bRecibida = $('[data-recibida]', el);
  if (bRecibida) {
    bRecibida.onclick = async () => {
      bRecibida.disabled = true;
      try {
        await api(`/provisiones/${id}`, { method: 'PUT', body: { estado: 'Recibida', fecha: hoy() } });
        invalidar('provisiones');
        toast(t('Provisión marcada como recibida'));
        render({ mantenerScroll: true });
      } catch (err) {
        bRecibida.disabled = false;
        toast(err.message, 'error');
      }
    };
  }
  const completar = $('[data-completar]', el);
  if (completar) {
    completar.onclick = async () => {
      try {
        await api(`/plazos/${id}`, { method: 'PUT', body: { completado: true } });
        invalidar('plazos');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  if (conPlantillas) prepararGenerar(el, plantillas || []);
}

// Activa cada bloque «Generar documento desde plantilla» de la pantalla (puede haber uno por asunto).
// Solo salen las plantillas activas. Las de membrete piden sus datos (importe, trabajos…). Al terminar se elige
// qué hacer con el documento: descargarlo, mandarlo por email o por WhatsApp.
// opts.alGenerar(doc): aviso de que se ha guardado un documento nuevo
let nGenerar = 0;
function prepararGenerar(el, todas, { alGenerar } = {}) {
  const plantillas = todas.filter((p) => p.activa !== false);
  for (const bloque of $$('.generar[data-cliente]', el)) {
    const uid = ++nGenerar;
    const sel = $('[data-g-plantilla]', bloque);
    const btn = $('[data-g-btn]', bloque);
    sel.innerHTML = plantillas.length
      ? plantillas.map((p) => `<option value="${esc(p.id)}">${esc(p.nombre)}${p.base ? '' : ` (${t('propia')})`}</option>`).join('')
      : `<option value="">${t('No hay plantillas activas')}</option>`;
    const asunto = $('[data-g-asunto]', bloque);
    const tapar = $('[data-g-sombrear]', bloque);
    const campoNombre = $('[data-g-nombre]', bloque);
    const cajaExtras = $('[data-g-extras]', bloque);
    const hecho = $('[data-g-hecho]', bloque);
    let formato = $('[data-g-formato][aria-pressed="true"]', bloque)?.dataset.gFormato || 'docx';
    if (!plantillas.length) btn.disabled = true;
    const actual = () => plantillas.find((p) => p.id === sel.value);
    const textoBoton = () => `${ico('file-pen-line')}${t('Generar')} ${formato === 'pdf' ? 'PDF' : 'Word'}`;
    btn.innerHTML = textoBoton();
    // Nombre propuesto: plantilla - cliente - asunto (sin el cliente si los datos van tapados). Se puede cambiar.
    const propuesto = () => {
      const plantilla = actual()?.nombre || '';
      const num = asunto.selectedOptions[0]?.dataset.numero;
      return tapar.checked
        ? `${plantilla}${num ? ` - ${num}` : ''} (datos tapados)`
        : `${plantilla} - ${bloque.dataset.clienteNombre}${num ? ` - ${num}` : ''}`;
    };
    const proponer = () => { if (!campoNombre.dataset.editado) campoNombre.value = propuesto(); };
    // Datos propios de la plantilla (las de membrete): honorarios del asunto propuestos
    const valorExtra = (x) => {
      if (x.default === '@honorarios') return asunto.selectedOptions[0]?.dataset.honorarios || '';
      if (x.default === '@motivo') return '';
      return x.default ?? '';
    };
    const pintarExtras = () => {
      const ex = actual()?.extras || [];
      cajaExtras.hidden = !ex.length;
      cajaExtras.innerHTML = ex.map((x) => {
        const id = `gx_${uid}_${x.name}`;
        const ph = x.default === '@motivo' ? t('Si lo dejas vacío: «para el asunto …» con su título, procedimiento y juzgado') : x.placeholder || '';
        const campo = x.type === 'textarea'
          ? `<textarea id="${id}" data-extra="${x.name}" rows="3" placeholder="${esc(ph)}">${esc(valorExtra(x))}</textarea>`
          : `<input id="${id}" data-extra="${x.name}" type="${x.type === 'text' ? 'text' : 'number'}" ${x.type === 'money' ? 'step="0.01" min="0"' : x.type === 'number' ? 'step="0.01" min="0" max="100"' : ''} value="${esc(valorExtra(x))}" placeholder="${esc(ph)}" ${x.required ? 'required' : ''}>`;
        return `<div class="campo ${x.type === 'textarea' ? 'full' : ''}"><label for="${id}">${esc(x.label)}${x.required ? ' *' : ''}</label>${campo}${x.help ? `<small>${esc(x.help)}</small>` : ''}</div>`;
      }).join('');
      for (const i of $$('[data-extra]', cajaExtras)) i.addEventListener('input', () => { i.dataset.editado = '1'; });
    };
    campoNombre.oninput = () => { campoNombre.dataset.editado = campoNombre.value.trim() ? '1' : ''; };
    sel.addEventListener('change', () => { proponer(); pintarExtras(); hecho.hidden = true; });
    asunto.addEventListener('change', () => {
      proponer();
      for (const i of $$('[data-extra]', cajaExtras)) {
        const x = actual()?.extras?.find((e) => e.name === i.dataset.extra);
        if (x?.default === '@honorarios' && !i.dataset.editado) i.value = valorExtra(x);
      }
    });
    tapar.addEventListener('change', proponer);
    proponer();
    pintarExtras();
    for (const b of $$('[data-g-formato]', bloque)) {
      b.onclick = () => {
        formato = b.dataset.gFormato;
        for (const x of $$('[data-g-formato]', bloque)) x.setAttribute('aria-pressed', String(x === b));
        btn.innerHTML = textoBoton();
      };
    }
    btn.onclick = async () => {
      if (!sel.value) return;
      const extras = Object.fromEntries($$('[data-extra]', cajaExtras).map((i) => [i.dataset.extra, i.value]));
      const falta = $$('[data-extra][required]', cajaExtras).find((i) => !i.value.trim());
      if (falta) { falta.focus(); return toast(`${t('Falta')}: ${$(`label[for="${falta.id}"]`, cajaExtras)?.textContent.replace(' *', '')}`, 'error'); }
      btn.disabled = true;
      btn.innerHTML = `${ico('file-pen-line')}${formato === 'pdf' ? t('Creando PDF…') : t('Generando…')}`;
      try {
        const clienteId = Number(bloque.dataset.cliente);
        const expedienteId = Number(asunto.value) || null;
        const doc = await api(`/plantillas/${encodeURIComponent(sel.value)}/generar`, {
          method: 'POST',
          body: { cliente_id: clienteId, expediente_id: expedienteId, sombrear: tapar.checked, formato, nombre: campoNombre.value.trim() || propuesto(), extras },
        });
        invalidar('documentos', 'expedientes', ...(doc.factura ? ['facturas'] : []), ...(doc.provision ? ['provisiones'] : []), ...(doc.nota ? ['notas_informativas'] : []));
        alGenerar?.(doc);
        await mostrarGenerado(hecho, doc, clienteId, expedienteId);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = textoBoton();
      }
    };
  }
}

// «Enviar documentos» (fichas de cliente y de asunto): se elige una plantilla activa, se genera con los datos del
// cliente y del asunto y queda guardada en su documentación. Después se envía como cualquier documento: email,
// WhatsApp o descarga (cada uno con su propio toque: compartir en el móvil lo necesita).
async function dialogoEnviarDocumentos({ clienteId, expedienteId = null, plantillas, alTerminar }) {
  let D;
  try {
    [D, plantillas] = await Promise.all([datos(), plantillas?.length ? plantillas : api('/plantillas')]);
  } catch (err) {
    return toast(err.message, 'error');
  }
  const cliente = D.clientes.find((c) => c.id === clienteId);
  if (!cliente) return toast('Cliente no encontrado', 'error');
  const exps = D.expedientes.filter((x) => x.cliente_id === clienteId);
  let generado = false;
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-email dlg-enviar-docs';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('file-pen-line')}${t('Enviar documentos')}</h2>
      <p class="muted em-de">${esc(cliente.nombre)}</p>
      <div class="generar g-dialogo" data-cliente="${cliente.id}" data-cliente-nombre="${esc(cliente.nombre)}">
        ${camposGenerar({ exps, expedienteId, formato: 'pdf', conBoton: false })}
        <small class="muted">${exps.length ? 'Se rellena con los datos del cliente y del asunto, y queda guardado en su documentación.' : 'Se rellena con los datos del cliente y queda guardado en su documentación.'} <a href="#/plantillas">Gestionar plantillas</a></small>
        <div class="g-hecho" data-g-hecho hidden></div>
        <div class="dialogo-acciones">
          <button type="button" class="btn" data-cancelar>Cerrar</button>
          <button type="button" class="btn primary" data-g-btn>Generar</button>
        </div>
      </div>
    </form>`;
  document.body.append(dlg);
  $('form', dlg).onsubmit = (ev) => ev.preventDefault();
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  // Los enlaces de la app («Gestionar plantillas», «Ver el documento») llevan a otra pantalla: se cierra
  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg || ev.target.closest('a[href^="#"]')) dlg.close();
  });
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (generado) alTerminar?.();
  });
  prepararGenerar(dlg, plantillas, { alGenerar: () => { generado = true; } });
  dlg.showModal();
  $('[data-g-plantilla]', dlg).focus();
}

// Documento recién generado: descargar, email o WhatsApp
async function mostrarGenerado(caja, doc, clienteId, expedienteId = null) {
  const D = await datos();
  const cliente = D.clientes.find((c) => c.id === clienteId) || {};
  caja.hidden = false;
  caja.innerHTML = `
    <p class="nota ok">${ico('circle-check', 'sm')}<span>${t('Listo')}: <strong>${esc(doc.nombre)}</strong>. ${t('Está guardado en su documentación, en')} <strong>${esc(t(doc.categoria || 'Otro'))}</strong>.${doc.factura ? ` ${t('Y la minuta')} <strong>${esc(doc.factura.numero)}</strong> ${t('ya está emitida en «Minutas»')}.` : ''}${doc.provision ? ` ${t('Y la provisión de')} <strong>${esc(fDinero(doc.provision.importe))}</strong> ${t('queda solicitada en «Provisiones»; cuando te paguen, márcala como recibida')}.` : ''}${doc.nota ? ` ${t('Y queda apuntada en «Notas informativas»')}${expedienteId ? ` ${t('y marcada en el progreso del asunto')}` : ''}.` : ''} ${t('¿Qué quieres hacer con él?')}</span></p>
    <div class="acciones g-acciones">
      <button type="button" class="btn" data-g-guardar-como>${ico('download')}${t('Guardar como…')}</button>
      ${funcion('emails') ? `<button type="button" class="btn" data-g-email>${ico('send')}Enviar por email</button>` : ''}
      <button type="button" class="btn" data-g-whatsapp>${ico('message-circle')}Enviar por WhatsApp</button>
      <a class="btn ghost" href="#/e/documentos/${doc.id}">${ico('external-link')}Ver el documento</a>
      ${doc.factura ? `<a class="btn ghost" href="#/e/facturas/${doc.factura.id}">${ico('receipt')}${t('Ver la minuta')}</a>` : ''}
      ${doc.nota ? `<a class="btn ghost" href="#/e/notas_informativas/${doc.nota.id}">${ico('file-text')}${t('Ver la nota informativa')}</a>` : ''}
      ${doc.provision ? `<a class="btn ghost" href="#/e/provisiones/${doc.provision.id}">${ico('piggy-bank')}${t('Ver la provisión')}</a>` : ''}
    </div>`;
  $('[data-g-guardar-como]', caja).onclick = () => guardarComo(nombreDescarga(doc), () => `/api/documentos/${doc.id}/archivo?descargar`).catch((err) => toast(err.message, 'error'));
  const bEmail = $('[data-g-email]', caja);
  if (bEmail) bEmail.onclick = () => dialogoEmail({ tipo: 'documentos', clienteId, expedienteId, documentos: [doc.id], alTerminar: () => toast('Documento enviado') });
  $('[data-g-whatsapp]', caja).onclick = (ev) => enviarPorWhatsApp(doc, cliente, ev.currentTarget);
  caja.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// Teléfono para wa.me: los móviles españoles (9 cifras) llevan delante el 34
function telWhatsApp(telefono) {
  const tel = String(telefono || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');
  const t2 = /^[6789]\d{8}$/.test(tel) ? `34${tel}` : tel;
  return t2.length >= 9 ? t2 : '';
}
// En el móvil se comparte el archivo (se elige WhatsApp en la lista y va adjunto). En el ordenador se abre
// WhatsApp con un mensaje y un enlace de descarga que caduca en 14 días.
async function enviarPorWhatsApp(doc, cliente, boton) {
  const pila = String(cliente.nombre || '').trim().split(/\s+/)[0];
  boton.disabled = true;
  try {
    if (!conRaton.matches && navigator.canShare) {
      const r = await fetch(`/api/documentos/${doc.id}/archivo?descargar`);
      const blob = await r.blob();
      const ext = (doc.nombre_original || '').match(/\.[^.]+$/)?.[0] || (blob.type.includes('pdf') ? '.pdf' : '.docx');
      const archivo = new File([blob], `${doc.nombre}${ext}`.replace(/[\\/:*?"<>|]/g, '-'), { type: blob.type });
      if (navigator.canShare({ files: [archivo] })) {
        await navigator.share({ files: [archivo], text: `Hola${pila ? `, ${pila}` : ''}. Te envío «${doc.nombre}».` }).catch(() => {});
        return;
      }
    }
    const e = await api(`/documentos/${doc.id}/enlace-descarga`, { method: 'POST' });
    const texto = [`Hola${pila ? `, ${pila}` : ''}:`, '', `Te envío «${doc.nombre}». Puedes descargarlo aquí:`, e.url, '', `El enlace vale ${e.dias} días.`, '', 'Un saludo,'].join('\n');
    window.open(`https://wa.me/${telWhatsApp(cliente.telefono)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    boton.disabled = false;
  }
}

// ===================== Formularios =====================
function valorPorDefecto(f) {
  if (f.default === '@today') return hoy();
  if (f.default === '@now') return ahora();
  return f.default ?? '';
}

// Campo obligatorio solo si no hay otro (`requiredUnless`): el cliente de un justificante de gasto
const segunValores = (f, valores) => (f.required && f.requiredUnless && valores[f.requiredUnless] ? { ...f, required: false } : f);

function campoHTML(f, v, D) {
  const id = `f_${f.name}`;
  const req = f.required ? 'required' : '';
  const val = v ?? '';
  const ph = f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '';
  const ayuda = f.help ? `<small>${esc(f.help)}</small>` : '';
  if (f.type === 'checkbox') {
    return `<div class="campo"><label class="check"><input type="checkbox" id="${id}" name="${f.name}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>${ayuda}</div>`;
  }
  let input;
  switch (f.type) {
    case 'textarea':
      input = `<textarea id="${id}" name="${f.name}" rows="3" ${req} ${ph}>${esc(val)}</textarea>`;
      break;
    case 'select':
      input = `<select id="${id}" name="${f.name}" ${req}>
        ${!f.required && f.default === undefined ? '<option value=""></option>' : ''}
        ${f.options.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>`;
      break;
    case 'ref': {
      const opciones = [...(D[f.ref] || [])].sort((a, b) => nombre(f.ref, a).localeCompare(nombre(f.ref, b), 'es'));
      input = `<select id="${id}" name="${f.name}" ${req} data-ref="${f.ref}">
        <option value="">${f.required ? '— Selecciona —' : '— Ninguno —'}</option>
        ${opciones.map((o) => `<option value="${o.id}" ${o.id === Number(val) ? 'selected' : ''} ${f.ref === 'expedientes' ? `data-cliente="${o.cliente_id ?? ''}" ${['Cerrado', 'Archivado'].includes(o.estado) ? 'data-cerrado="1"' : ''}` : ''}${f.ref === 'facturas' ? ` data-cliente="${o.cliente_id ?? ''}" data-pendiente="${pendienteFactura(D, o)}" ${['Emitida', 'Pagada'].includes(o.estado) ? '' : 'data-cerrado="1"'}` : ''}>${esc(nombre(f.ref, o))}</option>`).join('')}
      </select>`;
      break;
    }
    case 'number':
    case 'money':
      input = `<input type="number" id="${id}" name="${f.name}" step="${f.type === 'money' ? '0.01' : 'any'}" inputmode="decimal" value="${esc(val)}" ${req} ${ph}>`;
      if (f.type === 'money') input = `<div class="con-unidad">${input}<span aria-hidden="true">€</span></div>`;
      break;
    case 'date': input = `<input type="date" id="${id}" name="${f.name}" value="${esc(val)}" ${req}>`; break;
    case 'datetime': input = `<input type="datetime-local" id="${id}" name="${f.name}" value="${esc(val)}" ${req}>`; break;
    case 'time': input = `<input type="time" id="${id}" name="${f.name}" value="${esc(val)}" ${req}>`; break;
    case 'email': input = `<input type="email" id="${id}" name="${f.name}" value="${esc(val)}" autocomplete="off" ${req} ${ph}>`; break;
    case 'url': input = `<input type="url" id="${id}" name="${f.name}" value="${esc(val)}" inputmode="url" autocapitalize="none" autocorrect="off" ${req} ${ph}>`; break;
    case 'tel': input = `<input type="tel" id="${id}" name="${f.name}" value="${esc(val)}" ${req} ${ph}>`; break;
    default: input = `<input type="text" id="${id}" name="${f.name}" value="${esc(val)}" ${req} ${ph}>`;
  }
  return `<div class="campo ${f.type === 'textarea' ? 'full' : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${ayuda}</div>`;
}

function leerFormulario(form, campos) {
  const body = {};
  for (const f of campos) {
    if (f.type === 'lines' || f.readonly || f.computed) continue;
    const input = form.elements.namedItem(f.name);
    if (!input) continue;
    body[f.name] = f.type === 'checkbox' ? input.checked : input.value;
  }
  return body;
}

const lineaHTML = (l = {}) => `
  <div class="linea ${l.suplido ? 'es-suplido' : ''}" data-gasto="${l.gasto_id || ''}" data-hora="${l.hora_id || ''}">
    <input class="l-concepto" placeholder="Concepto" value="${esc(l.concepto || '')}" aria-label="Concepto">
    <input class="l-cantidad" type="number" step="any" inputmode="decimal" value="${esc(l.cantidad ?? 1)}" aria-label="Cantidad">
    <input class="l-precio" type="number" step="0.01" inputmode="decimal" value="${esc(l.precio ?? '')}" placeholder="Precio €" aria-label="Precio">
    <label class="l-sup" title="Suplido: gasto pagado en nombre del cliente, sin IVA ni retención"><input type="checkbox" class="l-suplido" ${l.suplido ? 'checked' : ''}><span class="solo-movil">Suplido</span></label>
    <button type="button" class="btn small icono l-quitar" aria-label="Quitar concepto">${ico('x', 'sm')}</button>
  </div>`;

function leerLineas(cont) {
  return $$('.linea', cont).map((row) => ({
    concepto: $('.l-concepto', row).value.trim(),
    cantidad: Number($('.l-cantidad', row).value || 0),
    precio: Number($('.l-precio', row).value || 0),
    suplido: $('.l-suplido', row).checked,
    gasto_id: Number(row.dataset.gasto) || null,
    hora_id: Number(row.dataset.hora) || null,
  })).filter((l) => l.concepto || l.precio);
}

// Cliente y asunto coherentes en un formulario: el desplegable de asuntos solo muestra
// los del cliente elegido, y al elegir un asunto se rellena su cliente.
// Cliente y asunto enlazados: el desplegable de asuntos solo ofrece los abiertos del cliente elegido.
// Si el registro no tiene campo cliente (juicios, plazos), hay un selector «Cliente» solo para filtrar.
function enlazarFactura(form) {
  const selF = form.elements.namedItem('factura_id');
  const selC = form.elements.namedItem('cliente_id');
  if (!selF || !selC) return;
  const elegida = selF.value;
  const filtrar = () => {
    for (const o of selF.options) {
      if (!o.value) continue;
      o.hidden = (!!selC.value && o.dataset.cliente !== selC.value) || (o.dataset.cerrado === '1' && o.value !== elegida);
    }
    if (selF.selectedOptions[0]?.hidden) selF.value = '';
  };
  selC.addEventListener('change', filtrar);
  selF.addEventListener('change', () => {
    const o = selF.selectedOptions[0];
    if (!o?.value) return;
    if (o.dataset.cliente && selC.value !== o.dataset.cliente) { selC.value = o.dataset.cliente; selC.dispatchEvent(new Event('change', { bubbles: true })); }
    const imp = form.elements.namedItem('importe');
    if (imp && !imp.value && Number(o.dataset.pendiente) > 0) imp.value = o.dataset.pendiente;
  });
  filtrar();
}

function enlazarClienteAsunto(form) {
  const filtro = form.querySelector('[data-filtro-cliente]');
  const selCliente = form.elements.namedItem('cliente_id') || filtro;
  const selExp = form.elements.namedItem('expediente_id');
  if (!selExp) return;
  const elegido = selExp.value;
  const filtrar = () => {
    const c = selCliente?.value || '';
    for (const o of selExp.options) {
      if (!o.value) continue;
      const delCliente = c === '__sin' ? !o.dataset.cliente : !c || o.dataset.cliente === c || (!filtro && !o.dataset.cliente);
      // Los cerrados y archivados no se ofrecen (salvo el que ya tenía el registro)
      o.hidden = !delCliente || (o.dataset.cerrado === '1' && o.value !== elegido);
    }
    if (selExp.selectedOptions[0]?.hidden) selExp.value = '';
  };
  selExp.addEventListener('change', () => {
    if (!selCliente) return;
    const c = selExp.selectedOptions[0]?.dataset.cliente;
    if (!selExp.value) return;
    const nuevo = c || (filtro ? '__sin' : selCliente.value);
    if (selCliente.value !== nuevo) { selCliente.value = nuevo; filtrar(); }
  });
  selCliente?.addEventListener('change', filtrar);
  // Al editar, el filtro arranca en el cliente del asunto que ya tiene
  if (filtro && selExp.value) filtro.value = selExp.selectedOptions[0]?.dataset.cliente || '__sin';
  filtrar();
}

function provisionDisponible(D, clienteId, expId, facturaId) {
  const k = expId ? 'expediente_id' : 'cliente_id';
  const v = expId || clienteId;
  if (!v) return 0;
  const recibidas = sum(D.provisiones.filter((p) => p[k] === v && provRecibida(p)), 'importe');
  const aplicadas = sum(D.facturas.filter((f) => f[k] === v && f.id !== facturaId && f.estado !== 'Anulada'), 'provision_aplicada');
  return red(recibidas - aplicadas);
}

// ----- Convertir citas, plazos y juicios entre sí -----
const TIPOS_AGENDA = [['citas', 'Cita'], ['plazos', 'Plazo'], ['juicios', 'Juicio o vista']];
// Registros que vienen de una cita importada: «Importado de Outlook» (o Google)
const textoImportado = (proveedor) => `Importado de ${PROVEEDORES_CAL[proveedor]?.nombre || 'tu calendario'}`;
const badgeImportado = (proveedor, cls = '') => `<span class="badge-origen ${cls}">${ico('calendar-days', 'sm')}<span>${esc(textoImportado(proveedor))}</span></span>`;
// Cita importada (de /outlook/eventos) por su clave «uid|inicio»
const claveExterno = (o) => `${o.uid}|${o.inicio}`;
function valoresConvertidos(de, r, a) {
  // Desde una cita importada: se toma como una cita (título, fecha, lugar y su nota)
  if (de === 'externo') {
    const fecha = r.todo_el_dia ? r.inicio.slice(0, 10) : r.inicio.slice(0, 16);
    if (a === 'citas') return { titulo: r.titulo, fecha: fecha.length === 10 ? `${fecha}T10:00` : fecha, lugar: r.lugar || '', notas: r.nota || '' };
    return valoresConvertidos('citas', { titulo: r.titulo, fecha, lugar: r.lugar, notas: r.nota }, a);
  }
  const texto = de === 'citas' ? r.titulo : de === 'plazos' ? r.descripcion : [r.tipo, r.juzgado].filter(Boolean).join(' · ');
  const fechaHora = r.fecha?.length === 10 ? `${r.fecha}T10:00` : r.fecha;
  const notas = [r.notas, de === 'juicios' && r.resultado ? `Resultado: ${r.resultado}` : '', de === 'citas' && r.lugar && a !== 'citas' ? `Lugar: ${r.lugar}` : '']
    .filter(Boolean).join('\n');
  const v = { expediente_id: r.expediente_id || '' };
  if (a === 'citas') Object.assign(v, { titulo: texto, fecha: fechaHora, cliente_id: r.cliente_id || '', lugar: de === 'juicios' ? [r.juzgado, r.sala && `Sala ${r.sala}`].filter(Boolean).join(', ') : '', notas });
  if (a === 'plazos') Object.assign(v, { descripcion: texto, fecha: (r.fecha || '').slice(0, 10), notas });
  if (a === 'juicios') Object.assign(v, { tipo: 'Juicio', fecha: fechaHora, notas: [de === 'citas' ? r.titulo : r.descripcion, notas].filter(Boolean).join('\n') });
  return v;
}
function enlaceConvertir(de, id, a, volver) {
  if (a === de) return de === 'externo' ? volver || '#/agenda' : `#/e/${de}/${id}${volver ? `?volver=${encodeURIComponent(volver)}` : ''}`;
  const params = new URLSearchParams({ convertir: `${de}:${id}` });
  if (volver) params.set('volver', volver);
  return `#/e/${a}/nuevo?${params}`;
}

async function vistaForm(el, e, id, q) {
  const d = def(e);
  const D = await datos();
  const r = id ? D[e].find((x) => x.id === id) : null;
  if (id && !r) throw new Error(`${d.singular} no encontrado`);
  const bloqueada = e === 'facturas' && r && r.estado !== 'Borrador';
  if (e === 'facturas' && r?.estado === 'Anulada') throw new Error('Una minuta anulada no se puede modificar');
  // Sin ficha propia (plazos, citas, juicios): al terminar se vuelve a la pantalla de la que se vino
  const anterior = S.anterior && !S.anterior.startsWith(`#/e/${e}/${id}`) ? S.anterior : null;
  const volver = volverValido(q.volver) || (SIN_FICHA.has(e) && id ? volverValido(anterior) : null);
  const cancelar = volver || (id && !SIN_FICHA.has(e) ? `#/e/${e}/${id}` : `#/e/${e}`);

  // Convertir: ?convertir=citas:12 en el formulario nuevo de otro tipo
  const conv = String(q.convertir || '');
  const deConv = conv.slice(0, conv.indexOf(':'));
  const idConv = conv.slice(conv.indexOf(':') + 1);
  const original = !r && SIN_FICHA.has(e) && deConv !== e
    ? (deConv === 'externo' ? D.externos.find((x) => claveExterno(x) === idConv) : SIN_FICHA.has(deConv) ? D[deConv]?.find((x) => x.id === Number(idConv)) : null)
    : null;
  // De qué calendario viene (si viene de una cita importada)
  const proveedorOrigen = r?.origen || (deConv === 'externo' && original ? D.calendario?.proveedor || 'outlook' : null);
  const convertidos = original ? valoresConvertidos(deConv, original, e) : {};
  const valores = {};
  for (const f of d.fields) {
    if (r) valores[f.name] = r[f.name];
    else if (f.name in convertidos) valores[f.name] = convertidos[f.name];
    else if (q[f.name] != null) valores[f.name] = q[f.name];
    else valores[f.name] = valorPorDefecto(f);
  }
  // Selector «Tipo» (cita, plazo o juicio) al editar uno existente o al convertirlo
  const tipoBase = original ? deConv : e;
  const idBase = original ? (deConv === 'externo' ? claveExterno(original) : original.id) : id;
  // El tipo es cita, plazo o juicio; que venga del calendario lo indica la etiqueta fija de arriba a la derecha
  const opcionesTipo = TIPOS_AGENDA.filter(([t]) => moduloVisible(t));
  const selectorTipo = SIN_FICHA.has(e) && (r || original) ? `
    <div class="tipo-agenda campo full">
      <span class="etiqueta-campo">Tipo de registro</span>
      <div class="segmentado" role="group" aria-label="Tipo de registro">
        ${opcionesTipo.map(([t, txt]) => `<a class="seg-opcion tipo-${t}" href="${enlaceConvertir(tipoBase, idBase, t, volver)}" aria-pressed="${t === e}">${esc(txt)}</a>`).join('')}
      </div>
      ${original ? `<p class="nota">${ico('refresh-cw', 'sm')}<span>${deConv === 'externo'
        ? `La cita «${esc(original.titulo)}» pasa a ser ${esc(TIPOS_AGENDA.find(([t]) => t === e)[1].toLowerCase())}. Completa los datos y guarda. En tu calendario no cambia nada.`
        : `Vas a convertir ${esc(def(deConv).singular.toLowerCase())} «${esc(nombre(deConv, original, false))}» en ${esc(TIPOS_AGENDA.find(([t]) => t === e)[1].toLowerCase())}. Revisa los datos: al guardar se crea con este tipo y se borra ${FEMENINOS.has(def(deConv).singular) ? 'la' : 'el'} ${esc(def(deConv).singular.toLowerCase())} anterior.`}</span></p>` : ''}
    </div>` : '';

  let campos = d.fields.filter((f) => !f.computed && !(f.readonly && !r) && !(f.soloEnlace && !r?.url)).map((f) => segunValores(f, valores));
  if (bloqueada) campos = [{ ...campo('facturas', 'estado'), options: ['Emitida', 'Pagada', 'Anulada'] }];
  // Gastos: fotos y archivos (tickets, facturas…) que se suben como justificantes al guardar
  const conJustificantes = e === 'gastos' && moduloVisible('documentos');

  const htmlCampo = (f) => {
    if (f.readonly) return `<div class="campo"><label>${esc(f.label)}</label><div class="solo-lectura">${fmtValor(f, valores[f.name], D) || '—'}</div></div>`;
    if (f.type === 'lines') {
      const lineas = valores.lineas?.length ? valores.lineas : [{}];
      return `<div class="campo full">
        <label>${esc(f.label)}</label>
        <div class="lineas" id="lineas">
          <div class="linea-head"><span>Concepto</span><span>Cantidad</span><span>Precio (€)</span><span>Suplido</span><span></span></div>
          ${lineas.map(lineaHTML).join('')}
        </div>
        <div class="lineas-acciones">
          <button type="button" class="btn small" id="addLinea">${ico('plus', 'sm')}Concepto</button>
          ${moduloVisible('gastos') ? `<button type="button" class="btn small" id="addGastos">${ico('banknote', 'sm')}Añadir gastos pendientes como suplidos</button>` : ''}
          ${moduloVisible('horas') ? `<button type="button" class="btn small" id="addHoras">${ico('timer', 'sm')}Añadir horas pendientes</button>` : ''}
        </div>
        <small>Marca «Suplido» en los gastos pagados en nombre del cliente (tasas, procurador…): no llevan IVA ni retención.</small>
        <div class="totales" id="totales"></div>
        <div id="provHint"></div>
      </div>`;
    }
    // Plazo: en lugar de la casilla «Completado», el botón verde «Marcar como hecho» (o deshacerlo si ya lo está)
    if (e === 'plazos' && f.name === 'completado') {
      if (!r) return '';
      return `<div class="campo campo-hecho"><span class="etiqueta-campo">Estado</span>${r.completado
        ? `<div class="hecho-fila"><span class="badge ok">${ico('check', 'sm')}Hecho</span><button type="button" class="btn small" data-hecho-form="0">${ico('refresh-cw', 'sm')}Marcar como pendiente</button></div>`
        : `<div><button type="button" class="btn btn-completar" data-hecho-form="1">${ico('check')}Marcar como hecho</button></div>`}</div>`;
    }
    if (f.name === 'expediente_id' && !d.fields.some((x) => x.name === 'cliente_id')) {
      // Clientes con algún asunto abierto (y el del asunto ya elegido)
      const actual = D.expedientes.find((x) => x.id === Number(valores.expediente_id));
      const abiertos = D.expedientes.filter((x) => !['Cerrado', 'Archivado'].includes(x.estado) || x === actual);
      const ids = new Set(abiertos.map((x) => x.cliente_id).filter(Boolean));
      const clientes = D.clientes.filter((c) => ids.has(c.id)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      const haySinCliente = abiertos.some((x) => !x.cliente_id);
      return `<div class="campo"><label for="filtroCliente">Cliente</label>
        <select id="filtroCliente" data-filtro-cliente aria-describedby="filtroClienteAyuda">
          <option value="">— Todos los clientes —</option>
          ${haySinCliente ? '<option value="__sin">Asuntos sin cliente</option>' : ''}
          ${clientes.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}
        </select><small id="filtroClienteAyuda">Para elegir entre sus asuntos abiertos</small></div>${campoHTML(f, valores[f.name], D)}`;
    }
    return campoHTML(f, valores[f.name], D);
  };

  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver(cancelar)}<div><h1>${ico(d.icon)}${r ? esc(nombre(e, r)) : esc(nuevoTxt(d))}</h1><div class="sub"><a href="#/e/${e}">${esc(d.label)}</a>${r ? ` · ${bloqueada ? 'Cambiar estado' : 'Editar'}` : ''}</div></div></div></div>
    <section class="seccion ${proveedorOrigen ? 'con-origen' : ''}">
      ${proveedorOrigen ? badgeImportado(proveedorOrigen, 'esquina') : ''}
      <form class="formulario" id="form" novalidate>
        ${bloqueada ? '<p class="nota campo full">Esta minuta ya está emitida: su contenido no se puede modificar. Puedes marcarla como pagada o anularla (si hay un error, anúlala y crea una nueva).</p>' : ''}
        ${selectorTipo}
        ${campos.map(htmlCampo).join('')}
        ${conJustificantes ? bloqueJustificantes(D, r) : ''}
        <div class="form-acciones">
          ${r && SIN_FICHA.has(e) ? `<button type="button" class="btn danger form-borrar" id="bBorrarForm">${ico('trash-2', 'sm')}Borrar</button>` : ''}
          <a class="btn" href="${cancelar}">Cancelar</a>
          <button class="btn primary" type="submit">Guardar</button>
        </div>
      </form>
    </section>`;

  const form = $('#form', el);
  // El estado del plazo se cambia con su botón, no con el formulario
  const camposLeer = e === 'plazos' ? campos.filter((f) => f.name !== 'completado') : campos;
  // Plazo: completarlo directamente (el mismo botón verde que en el panel y en la lista)
  const bHecho = $('[data-hecho-form]', el);
  if (bHecho) {
    bHecho.onclick = async () => {
      const hecho = bHecho.dataset.hechoForm === '1';
      bHecho.disabled = true;
      try {
        // Se guardan también los cambios que hubiera en el formulario
        await api(`/plazos/${id}`, { method: 'PUT', body: { ...leerFormulario(form, camposLeer), completado: hecho } });
        invalidar('plazos');
        toast(hecho ? 'Plazo marcado como hecho' : 'Plazo marcado como pendiente');
        go(volver || '#/e/plazos');
      } catch (err) {
        toast(err.message, 'error');
        bHecho.disabled = false;
      }
    };
  }
  const bBorrar = $('#bBorrarForm', el);
  if (bBorrar) {
    bBorrar.onclick = async () => {
      if (!(await confirmar(ING() ? `Delete “${nombre(e, r)}”? This cannot be undone.` : `¿Borrar ${d.singular.toLowerCase()} «${nombre(e, r)}»? No se puede deshacer.`))) return;
      try {
        await api(`/${e}/${id}`, { method: 'DELETE' });
        invalidar(e);
        toast('Borrado');
        go(volver || `#/e/${e}`);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  enlazarClienteAsunto(form);
  if (e === 'pagos') enlazarFactura(form);
  // Plazo: calcular la fecha de vencimiento
  const inpFechaPlazo = e === 'plazos' && funcion('calculadora') ? form.elements.namedItem('fecha') : null;
  if (inpFechaPlazo) {
    inpFechaPlazo.insertAdjacentHTML('afterend', `<button type="button" class="btn small cp-abrir" data-calcular>${ico('hourglass', 'sm')}${t('Calcular la fecha')}</button>`);
    $('[data-calcular]', form).onclick = () => dialogoCalculadoraPlazos({
      alUsar: (fecha, texto) => {
        inpFechaPlazo.value = fecha;
        const notas = form.elements.namedItem('notas');
        if (notas && !notas.value.includes('Cómputo:')) notas.value = `${notas.value ? `${notas.value}\n` : ''}Cómputo: ${texto}.`;
        toast('Fecha de vencimiento puesta');
      },
    });
  }
  if (e === 'facturas' && !bloqueada) prepararFactura(form, D, r);
  const justificantes = conJustificantes ? prepararJustificantes(form) : null;

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    if (justificantes?.ocupado()) return toast('Espera a que se preparen los archivos', 'error');
    const body = leerFormulario(form, camposLeer);
    if (e === 'facturas' && !bloqueada) body.lineas = leerLineas(form);
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const guardado = original
        ? await api('/convertir', { method: 'POST', body: deConv === 'externo'
          ? { de: 'externo', uid: original.uid, inicio: original.inicio, a: e, datos: body }
          : { de: deConv, id: original.id, a: e, datos: body } })
        : await api(id ? `/${e}/${id}` : `/${e}`, { method: id ? 'PUT' : 'POST', body });
      // Al cambiar el cliente o el asunto de un gasto, sus justificantes cambian con él
      invalidar(e, ...(e === 'facturas' ? ['gastos'] : e === 'pagos' ? ['facturas'] : e === 'gastos' ? ['documentos'] : []), ...(original && deConv !== 'externo' ? [deConv] : []));
      if (deConv === 'externo') delete S.cache.calendario;
      if (justificantes?.archivos().length) {
        // El gasto ya está guardado: si falla algún archivo se avisa, pero no se pierde el gasto
        btn.textContent = t('Subiendo justificantes…');
        const fallos = await justificantes.subir(guardado);
        invalidar('documentos');
        if (fallos.length) toast(`Gasto guardado, pero no se pudo subir «${fallos[0].nombre}»: ${fallos[0].error}`, 'error');
        else toast('Gasto y justificantes guardados');
        go(volver || `#/e/${e}/${guardado.id}`);
        return;
      }
      toast(original ? 'Convertido' : 'Guardado');
      go(volver || (SIN_FICHA.has(e) ? `#/e/${e}` : `#/e/${e}/${guardado.id}`));
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  };
}

function prepararFactura(form, D, r) {
  const cont = $('#lineas', form);
  const num = (n) => Number(form.elements.namedItem(n)?.value || 0);
  const selCliente = form.elements.namedItem('cliente_id');
  const selExp = form.elements.namedItem('expediente_id');

  const actualizar = () => {
    for (const row of $$('.linea', cont)) row.classList.toggle('es-suplido', $('.l-suplido', row).checked);
    const t = calcularTotales(leerLineas(form), num('iva'), num('irpf'), num('provision_aplicada'));
    $('#totales', form).innerHTML = htmlTotales(t, num('iva'), num('irpf'), num('provision_aplicada'));
    const disp = provisionDisponible(D, Number(selCliente.value), Number(selExp.value), r?.id);
    $('#provHint', form).innerHTML = disp > 0 && moduloVisible('provisiones') ? `<p class="nota">${ico('piggy-bank', 'sm')}<span>Provisión de fondos disponible ${selExp.value ? 'en este asunto' : 'de este cliente'}: <strong>${esc(fDinero(disp))}</strong>. Puedes aplicarla en «Provisión de fondos aplicada».</span></p>` : '';
  };

  cont.addEventListener('input', actualizar);
  cont.addEventListener('change', actualizar);
  cont.addEventListener('click', (ev) => {
    const b = ev.target.closest('.l-quitar');
    if (!b) return;
    b.closest('.linea').remove();
    if (!$('.linea', cont)) cont.insertAdjacentHTML('beforeend', lineaHTML());
    actualizar();
  });
  for (const n of ['iva', 'irpf', 'provision_aplicada']) form.elements.namedItem(n)?.addEventListener('input', actualizar);

  $('#addLinea', form).onclick = () => {
    cont.insertAdjacentHTML('beforeend', lineaHTML());
    $$('.l-concepto', cont).pop().focus();
  };

  if ($('#addGastos', form)) $('#addGastos', form).onclick = () => {
    const cli = Number(selCliente.value);
    const exp = Number(selExp.value);
    if (!cli && !exp) return toast('Elige primero el cliente o el asunto', 'error');
    const yaIncluidos = new Set(leerLineas(form).map((l) => l.gasto_id).filter(Boolean));
    const candidatos = D.gastos.filter((g) => g.repercutible && (!g.factura_id || g.factura_id === r?.id)
      && !yaIncluidos.has(g.id) && (exp ? g.expediente_id === exp : g.cliente_id === cli));
    if (!candidatos.length) return toast('No hay gastos pendientes de facturar para este cliente o asunto');
    for (const row of $$('.linea', cont)) if (!$('.l-concepto', row).value && !$('.l-precio', row).value) row.remove();
    for (const g of candidatos) {
      cont.insertAdjacentHTML('beforeend', lineaHTML({ concepto: `${g.concepto} (${fFecha(g.fecha)})`, cantidad: 1, precio: g.importe, suplido: true, gasto_id: g.id }));
    }
    toast(`${candidatos.length} gasto${candidatos.length === 1 ? '' : 's'} añadido${candidatos.length === 1 ? '' : 's'} como suplido`);
    actualizar();
  };

  // Horas sin facturar del asunto (o del cliente): cada registro, una línea (horas × tarifa)
  if ($('#addHoras', form)) $('#addHoras', form).onclick = () => {
    const cli = Number(selCliente.value);
    const exp = Number(selExp.value);
    if (!cli && !exp) return toast('Elige primero el cliente o el asunto', 'error');
    const yaIncluidas = new Set(leerLineas(form).map((l) => l.hora_id).filter(Boolean));
    const candidatas = D.horas.filter((h) => h.facturable && (!h.factura_id || h.factura_id === r?.id)
      && !yaIncluidas.has(h.id) && (exp ? h.expediente_id === exp : h.cliente_id === cli));
    if (!candidatas.length) return toast('No hay horas pendientes de facturar para este cliente o asunto');
    const sinTarifa = candidatas.filter((h) => h.tarifa == null).length;
    for (const row of $$('.linea', cont)) if (!$('.l-concepto', row).value && !$('.l-precio', row).value) row.remove();
    for (const h of [...candidatas].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
      cont.insertAdjacentHTML('beforeend', lineaHTML({ concepto: `${h.descripcion} (${fFecha(h.fecha)})`, cantidad: h.horas, precio: h.tarifa ?? '', suplido: false, hora_id: h.id }));
    }
    toast(`${candidatas.length} ${candidatas.length === 1 ? 'registro de horas añadido' : 'registros de horas añadidos'}${sinTarifa ? `; ${sinTarifa} sin tarifa: pon el precio por hora` : ''}`);
    actualizar();
  };

  if (!r) {
    // Sugerencias al crear: retención si el cliente es empresa y honorarios del asunto.
    selCliente.addEventListener('change', () => {
      const c = D.clientes.find((x) => x.id === Number(selCliente.value));
      const irpf = form.elements.namedItem('irpf');
      if (c?.tipo === 'Empresa' && Number(irpf.value) === 0) {
        irpf.value = 15;
        toast('Cliente empresa: se aplica retención de IRPF del 15 % (puedes cambiarla)');
      }
      actualizar();
    });
    selExp.addEventListener('change', () => {
      const x = D.expedientes.find((ex) => ex.id === Number(selExp.value));
      if (x && !leerLineas(form).length) {
        $$('.linea', cont).forEach((row) => row.remove());
        $('.linea-head', cont).insertAdjacentHTML('afterend', lineaHTML({ concepto: `Honorarios profesionales: ${x.titulo}`, cantidad: 1, precio: x.honorarios ?? '' }));
      }
      actualizar();
    });
    // Si el cliente o el asunto llegan ya elegidos (desde su ficha), aplica las sugerencias.
    if (selCliente.value) selCliente.dispatchEvent(new Event('change'));
    if (selExp.value) selExp.dispatchEvent(new Event('change'));
  } else {
    selCliente.addEventListener('change', actualizar);
    selExp.addEventListener('change', actualizar);
  }
  actualizar();
}

// ===================== Hacer foto =====================
// Los botones «Hacer foto» abren la cámara dentro de Venia (camara.js): con el atributo «capture» muchos
// navegadores abren el explorador de archivos. La foto entra por el mismo <input> que un archivo elegido.
// Si no hay cámara o no hay permiso, se abre el selector de archivos de siempre.
function abrirSelector(inp) {
  if (!inp) return;
  if (!/capture/.test(inp.outerHTML) || !window.veniaCamara?.disponible()) return inp.click();
  window.veniaCamara.abrir({ cancelar: t('Cancelar'), repetir: t('Repetir'), usar: t('Usar foto'), hacer: t('Hacer foto'), girar: t('Cambiar de cámara'), cargando: t('Abriendo la cámara…') })
    .then((f) => {
      if (!f) return;
      const dt = new DataTransfer();
      dt.items.add(f);
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change'));
    })
    .catch(() => inp.click());
}

// ===================== Justificantes en el formulario del gasto =====================
// Fotos y archivos elegidos mientras se rellena el gasto; se suben como documentos («Justificante») al guardarlo.
function bloqueJustificantes(D, r) {
  const n = r ? D.documentos.filter((x) => x.gasto_id === r.id).length : 0;
  return `
    <div class="campo full justificantes">
      <span class="etiqueta-campo">Justificantes</span>
      <div class="subida">
        <button type="button" class="btn" data-j-abrir="foto">${ico('camera')}Hacer foto</button>
        <button type="button" class="btn" data-j-abrir="archivo">${ico('upload')}Elegir archivos</button>
        <input type="file" accept="image/*" capture="environment" hidden data-j-archivo="foto">
        <input type="file" accept="${ACCEPT}" multiple hidden data-j-archivo="archivo">
      </div>
      <ul class="j-lista" id="jLista"></ul>
      ${n ? `<small><span>Ya tiene</span> <a href="#/e/gastos/${r.id}">${n} ${n === 1 ? 'justificante' : 'justificantes'}</a>. <span>Los que añadas aquí se suman a los que ya hay.</span></small>` : ''}
      <small>Ticket, factura del procurador, recibo de la tasa… Si el gasto es de un cliente, quedan también en su documentación.</small>
    </div>`;
}

function prepararJustificantes(form) {
  const lista = []; // { archivo, url }
  let preparando = 0;
  const ul = $('#jLista', form);
  const pintar = () => {
    ul.innerHTML = lista.map((x, i) => {
      const esImg = x.archivo.type.startsWith('image/') && !/hei[cf]/.test(x.archivo.type);
      return `<li>
        ${esImg ? `<img src="${x.url}" alt="">` : `<span class="j-icono">${ico('file-text', 'sm')}</span>`}
        <span class="j-nombre" title="${esc(x.archivo.name)}">${esc(x.archivo.name)}</span>
        <span class="muted j-tam">${fTam(x.archivo.size)}</span>
        <button type="button" class="btn small icono" data-j-quitar="${i}" aria-label="Quitar ${esc(x.archivo.name)}">${ico('x', 'sm')}</button>
      </li>`;
    }).join('');
  };
  for (const b of $$('[data-j-abrir]', form)) b.onclick = () => abrirSelector($(`[data-j-archivo="${b.dataset.jAbrir}"]`, form));
  for (const inp of $$('[data-j-archivo]', form)) {
    inp.onchange = async () => {
      const elegidos = [...inp.files];
      const esFoto = inp.dataset.jArchivo === 'foto';
      inp.value = '';
      preparando++;
      try {
        for (const f of elegidos) {
          const archivo = await comprimirImagen(f);
          if (archivo.size > MAX_MB * 1048576) { toast(`«${f.name}» supera ${MAX_MB} MB`, 'error'); continue; }
          // Las fotos de la cámara llegan como «image.jpg»: se les pone un nombre con la fecha
          const nombreFinal = esFoto ? new File([archivo], `Foto ${fFechaHora(ahora()).replace(/[/:]/g, '-')}.jpg`, { type: archivo.type }) : archivo;
          lista.push({ archivo: nombreFinal, url: URL.createObjectURL(nombreFinal) });
        }
      } finally {
        preparando--;
      }
      pintar();
    };
  }
  ul.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-j-quitar]');
    if (!b) return;
    const [x] = lista.splice(Number(b.dataset.jQuitar), 1);
    if (x) URL.revokeObjectURL(x.url);
    pintar();
  });
  return {
    ocupado: () => preparando > 0,
    archivos: () => lista.map((x) => x.archivo),
    // Sube uno a uno (el servidor admite un archivo por petición). Devuelve los que fallaron.
    async subir(gasto) {
      const fallos = [];
      for (const [i, { archivo }] of lista.entries()) {
        const fd = new FormData();
        fd.append('nombre_original', archivo.name);
        fd.append('nombre', lista.length > 1 ? `${gasto.concepto} (${i + 1})` : gasto.concepto);
        fd.append('categoria', 'Justificante');
        fd.append('gasto_id', String(gasto.id));
        if (gasto.fecha) fd.append('fecha', gasto.fecha);
        fd.append('archivo', archivo, archivo.name);
        try {
          await api('/documentos', { method: 'POST', form: fd });
        } catch (err) {
          fallos.push({ nombre: archivo.name, error: err.message });
        }
      }
      for (const x of lista) URL.revokeObjectURL(x.url);
      return fallos;
    },
  };
}

// ===================== Subida de documentos =====================
async function comprimirImagen(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1048576) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const escala = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * escala);
    c.height = Math.round(bmp.height * escala);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

async function vistaSubida(el, q) {
  const D = await datos();
  const d = def('documentos');
  const volver = volverValido(q.volver);
  const valores = Object.fromEntries(d.fields.map((f) => [f.name, q[f.name] ?? valorPorDefecto(f)]));
  const campos = d.fields.map((f) => segunValores(f, valores));
  const gasto = valores.gasto_id ? D.gastos.find((g) => g.id === Number(valores.gasto_id)) : null;

  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver(volver || destinoVolver('#/e/documentos/nuevo', '#/e/documentos'))}<div><h1>${ico('paperclip')}${gasto ? 'Añadir justificante' : 'Añadir documento'}</h1><div class="sub">${gasto ? `<a href="#/e/gastos/${gasto.id}">${esc(nombre('gastos', gasto))}</a>` : '<a href="#/e/documentos">Documentos</a>'}</div></div></div></div>
    <section class="seccion">
      <div class="segmentado modo-doc" role="group" aria-label="Tipo de documento">
        <button type="button" class="seg-opcion" data-modo="archivo" aria-pressed="${q.modo !== 'enlace'}">${ico('upload', 'sm')}Subir archivo</button>
        <button type="button" class="seg-opcion" data-modo="enlace" aria-pressed="${q.modo === 'enlace'}">${ico('external-link', 'sm')}Añadir enlace</button>
      </div>
      <form class="formulario" id="fDoc" novalidate>
        <div class="subida solo-archivo">
          <button type="button" class="btn big primary" data-abrir="foto">${ico('camera')}Hacer foto</button>
          <button type="button" class="btn big" data-abrir="archivo">${ico('upload')}Elegir archivo</button>
          <input type="file" accept="image/*" capture="environment" hidden data-archivo="foto">
          <input type="file" accept="${ACCEPT}" hidden data-archivo="archivo">
        </div>
        <div class="preview solo-archivo" id="preview"><div class="vacio">Ningún archivo seleccionado (máximo ${MAX_MB} MB).</div></div>
        <p class="nota solo-enlace">${ico('external-link', 'sm')}<span>Para documentos que ya tienes en OneDrive, Google Drive, Dropbox… Pega su enlace: se abrirá en otra pestaña y quien lo abra necesitará acceso a ese sitio.</span></p>
        ${campos.filter((f) => f.soloEnlace).map((f) => campoHTML({ ...f, type: 'url', label: `${f.label} *` }, valores[f.name], D).replace('<div class="campo ', '<div class="campo full solo-enlace ')).join('')}
        ${campos.filter((f) => !f.soloEnlace).map((f) => campoHTML(f, valores[f.name], D)).join('')}
        <div class="form-acciones">
          <a class="btn" href="${volver || '#/e/documentos'}">Cancelar</a>
          <button class="btn primary" type="submit">${ico('upload')}Subir documento</button>
        </div>
      </form>
    </section>`;

  const form = $('#fDoc', el);
  enlazarClienteAsunto(form);
  let archivo = null;
  // Archivo o enlace: se muestra lo de cada modo
  let modo = q.modo === 'enlace' ? 'enlace' : 'archivo';
  const ponerModo = (m) => {
    modo = m;
    for (const b of $$('[data-modo]', el)) b.setAttribute('aria-pressed', String(b.dataset.modo === m));
    for (const x of $$('.solo-archivo', el)) x.hidden = m !== 'archivo';
    for (const x of $$('.solo-enlace', el)) x.hidden = m !== 'enlace';
    const urlInp = form.elements.namedItem('url');
    if (urlInp) urlInp.required = m === 'enlace';
    $('button[type=submit]', form).innerHTML = m === 'enlace' ? `${ico('external-link')}Guardar enlace` : `${ico('upload')}Subir documento`;
  };
  for (const b of $$('[data-modo]', el)) b.onclick = () => ponerModo(b.dataset.modo);
  ponerModo(modo);
  for (const b of $$('[data-abrir]', el)) b.onclick = () => abrirSelector($(`[data-archivo="${b.dataset.abrir}"]`, el));
  for (const inp of $$('[data-archivo]', el)) {
    inp.onchange = async () => {
      const f = inp.files[0];
      if (!f) return;
      $('#preview', el).innerHTML = '<div class="vacio">Preparando…</div>';
      archivo = await comprimirImagen(f);
      const esImg = archivo.type.startsWith('image/') && !/hei[cf]/.test(archivo.type);
      $('#preview', el).innerHTML = `${esImg ? `<img src="${URL.createObjectURL(archivo)}" alt="Vista previa">` : ''}
        <div class="muted">${esImg ? '' : ico('file-text', 'sm')} ${esc(archivo.name)} · ${fTam(archivo.size)}</div>`;
      const nom = form.elements.namedItem('nombre');
      if (!nom.value) nom.value = inp.dataset.archivo === 'foto' ? `Foto ${fFechaHora(ahora())}` : f.name.replace(/\.[^.]+$/, '');
      inp.value = '';
    };
  }

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (modo === 'enlace') {
      if (!form.reportValidity()) return;
      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      try {
        const doc = await api('/documentos/enlace', { method: 'POST', body: leerFormulario(form, d.fields) });
        invalidar('documentos');
        toast('Enlace guardado');
        go(volver || `#/e/documentos/${doc.id}`);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
      return;
    }
    if (!archivo) return toast('Haz una foto o elige un archivo', 'error');
    if (archivo.size > MAX_MB * 1048576) return toast(`El archivo supera ${MAX_MB} MB`, 'error');
    if (!form.reportValidity()) return;
    const fd = new FormData();
    fd.append('nombre_original', archivo.name);
    for (const [k, v] of Object.entries(leerFormulario(form, d.fields))) fd.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : v);
    fd.append('archivo', archivo, archivo.name);
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    btn.innerHTML = `${ico('upload')}Subiendo…`;
    try {
      const doc = await api('/documentos', { method: 'POST', form: fd });
      invalidar('documentos');
      toast('Documento guardado');
      go(volver || `#/e/documentos/${doc.id}`);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = `${ico('upload')}Subir documento`;
    }
  };
}

// ===================== Plantillas =====================
async function vistaPlantillas(el) {
  const [plantillas, marcadores, franjas] = await Promise.all([api('/plantillas'), api('/plantillas/marcadores'), api('/plantillas/franjas')]);
  const categorias = campo('documentos', 'categoria').options;
  el.innerHTML = `
    <div class="page-head"><div><h1>${ico('file-pen-line')}Plantillas</h1><div class="sub">Documentos que se rellenan con los datos del cliente y del asunto, en Word o en PDF. Se generan desde la ficha de cada cliente o asunto, en «Documentos». Las desactivadas no salen al generar.</div></div></div>
    <div class="config-lista">
    ${plegable('pl-disponibles', 'Plantillas disponibles', 'file-text', `${plantillas.filter((p) => p.activa).length} de ${plantillas.length} activas`, `
      ${listaItems(plantillas.map((p) => `
        <div class="item plantilla-item ${p.activa ? '' : 'inactiva'}">
          <span class="item-fecha">${p.membrete ? '<span class="badge warn">Con membrete</span>' : p.base ? '<span class="badge info">De serie</span>' : '<span class="badge ok">Propia</span>'}</span>
          <span class="item-texto">${esc(p.nombre)}<span class="item-sub">${esc(p.descripcion || '')}${p.categoria ? ` · se guarda como «${esc(p.categoria)}»` : ''}</span></span>
          <span class="acciones">
            <label class="interruptor-mini" title="${p.activa ? 'Activa: sale al generar documentos' : 'Desactivada: no sale al generar'}"><input type="checkbox" role="switch" data-activa="${esc(p.id)}" ${p.activa ? 'checked' : ''} aria-label="Activa: ${esc(p.nombre)}"></label>
            <a class="btn small" href="#/plantillas/${encodeURIComponent(p.id)}" title="Ver cómo es la plantilla">${ico('eye', 'sm')}Ver</a>
            <a class="btn small" href="#/plantillas/${encodeURIComponent(p.id)}/editar" title="${p.base ? 'Cambiarla: se guarda como plantilla propia' : 'Cambiar el texto o las imágenes'}">${ico('pencil', 'sm')}Editar</a>
            <a class="btn small" href="/api/plantillas/${encodeURIComponent(p.id)}/archivo">Descargar</a>
            ${p.base ? '' : `<button class="btn small danger" data-borrar="${esc(p.id)}">Borrar</button>`}
          </span>
        </div>`), 'No hay plantillas.')}
      ${plantillas.some((p) => p.membrete) ? `<p class="nota" style="margin:1rem 0 0">${ico('image', 'sm')}<span>Las plantillas con membrete llevan tu pie de página, que se cambia en <a href="#/perfil?seccion=despacho">Configuración → Datos del despacho</a>. Tu logo arriba se pone aquí debajo, en «Imágenes de cabecera y pie».</span></p>` : ''}
      <p class="nota" style="margin:1rem 0 0">${ico('triangle-alert', 'sm')}<span>Las plantillas de serie son modelos orientativos: revísalas y adáptalas. Para personalizar una, pulsa «Editar»: se guarda como plantilla propia y la de serie se desactiva. También puedes descargarla, cambiarla en Word y subirla.</span></p>`)}
    ${plegable('pl-franjas', 'Imágenes de cabecera y pie', 'image', resumenFranjas(franjas, plantillas), htmlFranjas(plantillas))}
    ${plegable('pl-subir', 'Subir plantilla propia', 'upload', 'Un archivo Word (.docx) con marcadores', `
      <form class="formulario" id="fPlantilla" novalidate>
        <div class="campo full"><span class="etiqueta-campo">Archivo Word (.docx) *</span>${campoSubida({ id: 'pArchivo', accept: '.docx', titulo: 'Elige un archivo Word', pista: 'o arrástralo aquí · .docx' })}</div>
        <div class="campo"><label for="pNombre">Nombre</label><input id="pNombre" placeholder="Ej.: Demanda de desahucio"></div>
        <div class="campo"><label for="pCategoria">Al generarla, se guarda como</label><select id="pCategoria">${categorias.map((c) => `<option ${c === 'Otro' ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="campo full"><label for="pDesc">Descripción</label><input id="pDesc"></div>
        <div class="form-acciones"><button class="btn primary" type="submit">Subir plantilla</button></div>
      </form>`)}
    ${plegable('pl-marcadores', 'Marcadores que puedes usar', 'file-pen-line', `${marcadores.length} marcadores, como {cliente_nombre}`, `
      <p class="muted">Escribe estos marcadores en tu documento Word, con las llaves, donde quieras que aparezca cada dato. Si un dato está vacío, se deja una línea para rellenarlo a mano.</p>
      <div class="tabla-wrap"><table class="tabla">
        <thead><tr><th>Marcador</th><th>Se sustituye por</th></tr></thead>
        <tbody>${marcadores.map((m) => `<tr style="cursor:default"><td><code>{${esc(m.tag)}}</code></td><td data-label="">${esc(m.descripcion)}</td></tr>`).join('')}</tbody>
      </table></div>`)}
    </div>`;
  // Recuerda qué apartados están abiertos (subir una plantilla repinta la vista)
  for (const d of $$('details.plegable', el)) d.addEventListener('toggle', () => (d.open ? CONFIG_ABIERTAS.add(d.id) : CONFIG_ABIERTAS.delete(d.id)));

  prepararFranjas($('#pl-franjas', el), plantillas, franjas);

  // Activar o desactivar: se guarda en las preferencias del abogado
  for (const c of $$('[data-activa]', el)) {
    c.onchange = async () => {
      const off = new Set(S.user.preferencias?.plantillas_off || []);
      if (c.checked) off.delete(c.dataset.activa); else off.add(c.dataset.activa);
      try {
        S.user = await api('/auth/preferencias', { method: 'PUT', body: { plantillas_off: [...off] } });
        c.closest('.item').classList.toggle('inactiva', !c.checked);
        toast(c.checked ? 'Plantilla activada' : 'Plantilla desactivada: ya no sale al generar documentos');
      } catch (err) {
        c.checked = !c.checked;
        toast(err.message, 'error');
      }
    };
  }
  for (const b of $$('[data-borrar]', el)) {
    b.onclick = async () => {
      if (!(await confirmar(t('¿Borrar esta plantilla? Los documentos ya generados no se borran.')))) return;
      try {
        await api(`/plantillas/${encodeURIComponent(b.dataset.borrar)}`, { method: 'DELETE' });
        toast('Plantilla borrada');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  const form = $('#fPlantilla', el);
  prepararSubidas(form);
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const file = $('#pArchivo', el).files[0];
    if (!file) return toast('Elige un archivo .docx', 'error');
    const fd = new FormData();
    fd.append('nombre', $('#pNombre', el).value);
    fd.append('descripcion', $('#pDesc', el).value);
    fd.append('categoria', $('#pCategoria', el).value);
    fd.append('nombre_original', file.name);
    fd.append('archivo', file, file.name);
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      await api('/plantillas', { method: 'POST', form: fd });
      toast('Plantilla subida');
      render();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  };
}

// ----- Imágenes de cabecera y pie -----
// Una imagen arriba y otra abajo (un logo, un membrete, una franja de color) que se añaden al generar los
// documentos de todas las plantillas o de las que se elijan. Los archivos de las plantillas no se cambian.
const FRANJA_POS = [['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha'], ['completa', 'De borde a borde']];
const franjaSrc = (zona, z) => z && (z.imagen || (z.logo ? `/api/auth/logo?v=${S.user?.logo_v || 0}` : `/api/plantillas/franjas/${zona}?v=${z.v}`));
const franjasEnPlantilla = (f, id) => !!(f && (f.sup || f.inf) && (f.todas || f.plantillas.includes(String(id))));

function resumenFranjas(f, plantillas) {
  if (!f.sup && !f.inf) return 'Sin imágenes';
  const que = f.sup && f.inf ? 'Arriba y abajo' : f.sup ? 'Arriba' : 'Abajo';
  const n = plantillas.filter((p) => franjasEnPlantilla(f, p.id)).length;
  return `${que} · ${f.todas ? 'en todas las plantillas' : `en ${n} de ${plantillas.length} plantillas`}`;
}

function htmlFranjas(plantillas) {
  const zona = (z, titulo, pista) => `
    <div class="franja-zona" data-zona="${z}">
      <div class="franja-titulo"><strong>${titulo}</strong><small>${pista}</small></div>
      <div class="franja-img" data-img></div>
      <div class="franja-botones">
        <button type="button" class="btn small" data-elegir>${ico('image-plus', 'sm')}<span data-elegir-txt>Elegir imagen</span></button>
        ${z === 'sup' && S.user?.logo_v ? `<button type="button" class="btn small" data-usar-logo title="${esc(t('El de Configuración → Datos del despacho. Si lo cambias allí, cambia aquí también.'))}">${ico('image', 'sm')}Usar el logo del despacho</button>` : ''}
        <button type="button" class="btn small danger" data-quitar>${ico('trash-2', 'sm')}Quitar</button>
        <input type="file" accept="image/png,image/jpeg" hidden data-archivo>
      </div>
      <div class="franja-opciones" data-opciones>
        <div class="segmentado franja-pos" role="group" aria-label="${esc(t('Posición de la imagen'))}">
          ${FRANJA_POS.map(([v, txt]) => `<button type="button" class="seg-opcion" data-alinear="${v}" aria-pressed="false">${txt}</button>`).join('')}
        </div>
        <label class="franja-ancho">Ancho <input type="range" min="1" max="15" step="0.5" data-ancho><output data-ancho-txt></output></label>
      </div>
    </div>`;
  return `
    <p class="muted" style="margin-top:0">Pon una imagen arriba (tu logo o un membrete) y otra abajo, y elige en qué plantillas salen. Se añaden al generar cada documento: las plantillas no se cambian y, si cambias la imagen, sale la nueva en todas.</p>
    <div class="franjas">
      <div class="franjas-zonas">${zona('sup', 'Arriba', 'En la cabecera de cada página')}${zona('inf', 'Abajo', 'En el pie de cada página')}</div>
      <figure class="franjas-muestra" aria-hidden="true">
        <div class="franjas-hoja" data-hoja><span class="franjas-lineas"></span></div>
        <figcaption>Vista aproximada</figcaption>
      </figure>
    </div>
    <fieldset class="franjas-donde">
      <legend>En qué plantillas</legend>
      <label class="check"><input type="radio" name="frDonde" value="todas"> En todas, también en las que añadas después</label>
      <label class="check"><input type="radio" name="frDonde" value="elegir"> Solo en las que elija</label>
      <div class="franjas-lista" data-lista>
        <div class="franjas-lista-acciones"><button type="button" class="btn small" data-marcar="1">Marcar todas</button><button type="button" class="btn small" data-marcar="0">Ninguna</button></div>
        ${plantillas.map((p) => `<label class="check"><input type="checkbox" value="${esc(p.id)}" data-plantilla> <span>${esc(p.nombre)}${p.activa ? '' : ` <span class="muted">· desactivada</span>`}</span></label>`).join('')}
      </div>
    </fieldset>
    <div class="form-acciones"><button type="button" class="btn primary" data-guardar>${ico('save', 'sm')}Guardar imágenes</button></div>`;
}

function prepararFranjas(raiz, plantillas, inicial) {
  if (!raiz) return;
  const copia = (z) => z && { ...z };
  // Sin nada guardado: «solo en las que elija», con todas marcadas
  const nuevo = !inicial.sup && !inicial.inf && inicial.todas && !inicial.plantillas.length;
  const est = {
    sup: copia(inicial.sup), inf: copia(inicial.inf),
    todas: nuevo ? false : inicial.todas,
    plantillas: new Set(nuevo ? plantillas.map((p) => p.id) : inicial.plantillas),
  };
  const cm = (v) => `${String(v).replace('.', ',')} cm`;
  const muestra = $('[data-hoja]', raiz);

  function pintarMuestra() {
    for (const i of $$('img', muestra)) i.remove();
    for (const zona of ['sup', 'inf']) {
      const z = est[zona];
      if (!z) continue;
      const img = document.createElement('img');
      img.src = franjaSrc(zona, z);
      img.alt = '';
      img.className = `franjas-m franjas-m-${zona} franjas-m-${z.alinear}`;
      // La hoja de muestra es un A4 con márgenes de 3 cm: el ancho va en proporción
      if (z.alinear !== 'completa') img.style.width = `${(Math.min(z.ancho, 15) / 21) * 100}%`;
      muestra.append(img);
    }
  }
  function pintarZona(zona) {
    const caja = $(`[data-zona="${zona}"]`, raiz);
    const z = est[zona];
    $('[data-img]', caja).innerHTML = z ? `<img src="${esc(franjaSrc(zona, z))}" alt="">` : `<span>${ico('image')}<small>Sin imagen</small></span>`;
    $('[data-elegir-txt]', caja).textContent = z ? 'Cambiar' : 'Elegir imagen';
    $('[data-quitar]', caja).hidden = !z;
    $('[data-opciones]', caja).hidden = !z;
    const usarLogo = $('[data-usar-logo]', caja);
    if (usarLogo) usarLogo.hidden = !!z?.logo;
    $('[data-img]', caja).title = z?.logo ? t('Tu logo del despacho') : '';
    if (z) {
      for (const b of $$('[data-alinear]', caja)) b.setAttribute('aria-pressed', String(b.dataset.alinear === z.alinear));
      const r = $('[data-ancho]', caja);
      r.value = String(z.ancho);
      r.disabled = z.alinear === 'completa';
      $('[data-ancho-txt]', caja).textContent = z.alinear === 'completa' ? 'toda la página' : cm(z.ancho);
    }
    pintarMuestra();
  }
  function pintarDonde() {
    for (const r of $$('[name="frDonde"]', raiz)) r.checked = (r.value === 'todas') === est.todas;
    $('[data-lista]', raiz).hidden = est.todas;
    for (const c of $$('[data-plantilla]', raiz)) c.checked = est.plantillas.has(c.value);
  }

  for (const zona of ['sup', 'inf']) {
    const caja = $(`[data-zona="${zona}"]`, raiz);
    const archivo = $('[data-archivo]', caja);
    $('[data-elegir]', caja).onclick = () => archivo.click();
    archivo.onchange = async () => {
      const f = archivo.files[0];
      archivo.value = '';
      if (!f) return;
      try {
        // Se reduce en el navegador (como mucho 2000 px de ancho) y se guarda en PNG, o en JPG si pesa mucho
        const bmp = await createImageBitmap(f);
        const k = Math.min(1, 2000 / bmp.width, 1200 / bmp.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * k));
        c.height = Math.max(1, Math.round(bmp.height * k));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        let imagen = c.toDataURL('image/png');
        if (imagen.length > 1.3e6) {
          const j = document.createElement('canvas');
          j.width = c.width; j.height = c.height;
          const g = j.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, j.width, j.height); g.drawImage(c, 0, 0);
          imagen = j.toDataURL('image/jpeg', 0.88);
        }
        // Una imagen muy apaisada (más de 6 veces más ancha que alta) parece una franja: de borde a borde
        const apaisada = c.width / c.height > 6;
        const antes = est[zona];
        est[zona] = {
          imagen, w: c.width, h: c.height,
          alinear: antes?.alinear || (apaisada ? 'completa' : zona === 'sup' ? 'izquierda' : 'centro'),
          ancho: antes?.ancho || (zona === 'sup' ? 6 : 8),
        };
        pintarZona(zona);
      } catch {
        toast('No se pudo leer la imagen', 'error');
      }
    };
    $('[data-quitar]', caja).onclick = () => { est[zona] = null; pintarZona(zona); };
    const usarLogo = $('[data-usar-logo]', caja);
    if (usarLogo) usarLogo.onclick = () => { est[zona] = { logo: true, alinear: est[zona]?.alinear || 'izquierda', ancho: est[zona]?.ancho || 8 }; pintarZona(zona); };
    for (const b of $$('[data-alinear]', caja)) b.onclick = () => { est[zona].alinear = b.dataset.alinear; pintarZona(zona); };
    $('[data-ancho]', caja).oninput = (ev) => { est[zona].ancho = Number(ev.target.value); pintarZona(zona); };
    pintarZona(zona);
  }
  for (const r of $$('[name="frDonde"]', raiz)) r.onchange = () => { est.todas = r.value === 'todas'; pintarDonde(); };
  for (const c of $$('[data-plantilla]', raiz)) c.onchange = () => { if (c.checked) est.plantillas.add(c.value); else est.plantillas.delete(c.value); };
  for (const b of $$('[data-marcar]', raiz)) {
    b.onclick = () => {
      est.plantillas = new Set(b.dataset.marcar === '1' ? plantillas.map((p) => p.id) : []);
      pintarDonde();
    };
  }
  pintarDonde();

  const guardar = $('[data-guardar]', raiz);
  guardar.onclick = async () => {
    const zona = (z) => z && (z.logo ? { logo: true, alinear: z.alinear, ancho: z.ancho } : { imagen: z.imagen, alinear: z.alinear, ancho: z.ancho });
    if (!est.todas && !est.plantillas.size && (est.sup || est.inf) && !(await confirmar(t('No has marcado ninguna plantilla: las imágenes no saldrán en ningún documento. ¿Guardar igualmente?')))) return;
    guardar.disabled = true;
    try {
      const r = await api('/plantillas/franjas', { method: 'PUT', body: { sup: zona(est.sup), inf: zona(est.inf), todas: est.todas, plantillas: [...est.plantillas] } });
      est.sup = copia(r.sup);
      est.inf = copia(r.inf);
      for (const z of ['sup', 'inf']) pintarZona(z);
      $('.plegable-titulo small', raiz).textContent = resumenFranjas(r, plantillas);
      toast(r.sup || r.inf ? 'Imágenes guardadas: saldrán en los documentos que generes' : 'Imágenes quitadas');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      guardar.disabled = false;
    }
  };
}

// ===================== Ver y editar una plantilla =====================
// El visor pinta el Word como una hoja; el editor deja cambiar el texto, el formato básico y las imágenes
// (editor-docx.js). Una plantilla de serie no se cambia: se guarda una copia propia y la de serie se desactiva.
function soltarGuardian() {
  const g = S.guardian;
  S.guardian = null;
  g?.destruir?.();
}
addEventListener('beforeunload', (ev) => {
  if (S.guardian?.sucio()) { ev.preventDefault(); ev.returnValue = ''; }
});

async function vistaPlantillaDoc(el, id, editar) {
  const plantillas = await api('/plantillas');
  const p = plantillas.find((x) => x.id === id);
  if (!p) throw new Error('Plantilla no encontrada');
  const [bytes, marcadores, cabecera, franjas, { abrirDocx }] = await Promise.all([
    api(`/plantillas/${encodeURIComponent(id)}/archivo`, { archivo: true }).then((b) => b.arrayBuffer()),
    editar ? api('/plantillas/marcadores') : [],
    p.membrete ? api('/plantillas/membrete').catch(() => null) : null,
    api('/plantillas/franjas').catch(() => null),
    import('./editor-docx.js'),
  ]);
  const ruta = `#/plantillas/${encodeURIComponent(id)}`;
  // Imágenes de cabecera y pie que lleva
  const vistaFranjas = franjasEnPlantilla(franjas, id) ? {
    // Una copia antigua con membrete trae ya el logo del despacho: el editor no lo repite (omitirSiLogo)
    sup: franjas.sup ? { ...franjas.sup, src: franjaSrc('sup', franjas.sup), omitirSiLogo: !!(p.membrete && franjas.sup.logo) } : null,
    inf: franjas.inf ? { ...franjas.inf, src: franjaSrc('inf', franjas.inf) } : null,
  } : null;
  const conFranjas = !!(vistaFranjas?.sup || vistaFranjas?.inf);
  const tipo = p.membrete ? '<span class="badge warn">Con membrete</span>' : p.base ? '<span class="badge info">De serie</span>' : '<span class="badge ok">Propia</span>';
  const boton = (orden, icono, texto, atajo = '') => `<button type="button" class="dx-b" data-orden="${orden}" title="${esc(texto)}${atajo ? ` (${atajo})` : ''}" aria-label="${esc(texto)}">${ico(icono)}</button>`;
  el.innerHTML = `
    <a class="volver" href="${editar ? ruta : '#/plantillas'}">${ico('arrow-left', 'sm')}${editar ? 'Volver sin guardar' : 'Plantillas'}</a>
    <div class="page-head"><div><h1>${ico('file-pen-line')}${esc(p.nombre)}</h1>
      <div class="sub">${tipo}${editar
    ? (p.base ? '<span>Es una plantilla de serie: al guardar se crea una copia tuya y la de serie se desactiva.</span>' : '<span>Cambia el texto, el formato y las imágenes. Los marcadores entre llaves se rellenan al generar el documento.</span>')
    : (p.descripcion ? `<span>${esc(p.descripcion)}</span>` : '')}</div></div>
      <div class="acciones">${editar
    ? `<a class="btn" href="${ruta}">Cancelar</a><button type="button" class="btn primary" id="dxGuardar">${ico('save', 'sm')}${p.base ? 'Guardar como propia' : 'Guardar'}</button>`
    : `<a class="btn" href="/api/plantillas/${encodeURIComponent(id)}/archivo">${ico('download', 'sm')}Descargar</a><a class="btn primary" href="${ruta}/editar">${ico('pencil', 'sm')}Editar</a>`}</div>
    </div>
    ${editar ? `<div class="dx-barra" role="toolbar" aria-label="Formato del texto">
      <div class="dx-grupo">${boton('deshacer', 'undo-2', 'Deshacer', 'Ctrl+Z')}${boton('rehacer', 'redo-2', 'Rehacer', 'Ctrl+Y')}</div>
      <div class="dx-grupo">${boton('negrita', 'bold', 'Negrita', 'Ctrl+B')}${boton('cursiva', 'italic', 'Cursiva', 'Ctrl+I')}${boton('subrayado', 'underline', 'Subrayado', 'Ctrl+U')}</div>
      <div class="dx-grupo">${boton('izquierda', 'text-align-start', 'Alinear a la izquierda')}${boton('centro', 'text-align-center', 'Centrar')}${boton('derecha', 'text-align-end', 'Alinear a la derecha')}${boton('justificar', 'text-align-justify', 'Justificar')}</div>
      <div class="dx-grupo">
        <button type="button" class="dx-b dx-con-texto" id="dxImagen" title="Añadir una imagen (PNG o JPG) donde está el cursor">${ico('image-plus')}<span>Imagen</span></button>
        <input type="file" id="dxArchivo" accept="image/png,image/jpeg" hidden>
        <label class="dx-marcador">${ico('braces', 'sm')}<select id="dxMarcador" aria-label="Insertar un marcador"><option value="">Marcador…</option>${marcadores.map((m) => `<option value="${esc(m.tag)}">${esc(m.descripcion)} · {${esc(m.tag)}}</option>`).join('')}</select></label>
      </div>
      <div class="dx-grupo dx-img-ctrl" id="dxImgCtrl" hidden>
        <div class="segmentado dx-colocar" role="group" aria-label="Colocación de la imagen">
          <button type="button" class="seg-opcion" data-colocar="linea" aria-pressed="true" title="Va dentro del texto y se mueve con él. Arrástrala a otro punto del texto.">En línea</button>
          <button type="button" class="seg-opcion" data-colocar="libre" aria-pressed="false" title="Arrástrala a cualquier sitio de la hoja (queda delante del texto). Con las flechas se ajusta.">Libre</button>
        </div>
        <label class="dx-ancho">Ancho <input type="range" id="dxAncho" min="16" max="600" step="1"><output id="dxAnchoTxt"></output></label>
        <button type="button" class="dx-b dx-con-texto" id="dxQuitar" title="Quitar la imagen">${ico('trash-2')}<span>Quitar</span></button>
      </div>
    </div>` : ''}
    <div class="dx-marco" id="dxMarco"></div>
    ${conFranjas ? `<p class="nota" style="margin-top:1rem">${ico('image', 'sm')}<span>Las imágenes de arriba y abajo son las tuyas de «Imágenes de cabecera y pie»: se añaden al generar el documento y se cambian en <a href="#/plantillas" data-abrir-franjas>Plantillas</a>.</span></p>` : ''}
    <p class="nota" style="margin-top:1rem">${ico('triangle-alert', 'sm')}<span>${editar
    ? 'Vista aproximada: los saltos de página, las columnas y algunos detalles se ven distintos que en Word. Los párrafos con campos o enlaces de Word se ven en gris y se cambian en Word.'
    : 'Vista aproximada: el documento final puede cortar las páginas en otro sitio. Los marcadores entre llaves se rellenan con los datos del cliente y del asunto al generarlo.'}</span></p>`;

  const enlaceFranjas = $('[data-abrir-franjas]', el);
  if (enlaceFranjas) enlaceFranjas.onclick = () => CONFIG_ABIERTAS.add('pl-franjas');
  const marco = $('#dxMarco', el);
  const cm = (px) => `${((Number(px) / 96) * 2.54).toFixed(1).replace('.', ',')} cm`;
  const ed = await abrirDocx(bytes, {
    contenedor: marco,
    editable: editar,
    membrete: cabecera && { ...cabecera, logo: cabecera.hay_logo ? `/api/auth/logo?v=${Date.now()}` : null },
    franjas: conFranjas ? vistaFranjas : null,
    alCambiar: () => pintarEstado(),
    alError: (e) => toast(e.message, 'error'),
    alImagen: (info) => {
      const ctrl = $('#dxImgCtrl', el);
      if (!ctrl) return;
      ctrl.hidden = !info;
      if (!info) return;
      const r = $('#dxAncho', el);
      r.max = String(info.max);
      r.value = String(Math.min(info.ancho, info.max));
      $('#dxAnchoTxt', el).textContent = cm(r.value);
      for (const b of $$('[data-colocar]', el)) {
        b.setAttribute('aria-pressed', String((b.dataset.colocar === 'libre') === info.libre));
        b.disabled = b.dataset.colocar === 'libre' && !info.puedeLibre && !info.libre;
      }
    },
  });
  if (!editar) { S.guardian = { sucio: () => false, destruir: () => ed.destruir() }; return; }
  if (!ed.editable) {
    toast('Este documento no se puede editar aquí: descárgalo y cámbialo en Word', 'error');
    go(ruta);
    return;
  }
  let guardado = false;
  const alSeleccion = () => pintarEstado();
  document.addEventListener('selectionchange', alSeleccion);
  S.guardian = {
    sucio: () => !guardado && ed.sucio(),
    destruir: () => { document.removeEventListener('selectionchange', alSeleccion); ed.destruir(); },
  };
  function pintarEstado() {
    const e = ed.estado();
    for (const [orden, activo] of Object.entries({ negrita: e?.negrita, cursiva: e?.cursiva, subrayado: e?.subrayado, izquierda: e?.alineacion === 'left', centro: e?.alineacion === 'center', derecha: e?.alineacion === 'right', justificar: e?.alineacion === 'both' })) {
      const b = $(`[data-orden="${orden}"]`, el);
      if (b) b.setAttribute('aria-pressed', String(!!activo));
    }
  }
  // Los botones no se llevan el foco: así no se pierde la selección del texto
  for (const b of $$('.dx-barra button', el)) b.addEventListener('mousedown', (ev) => ev.preventDefault());
  for (const b of $$('[data-orden]', el)) b.onclick = () => { ed.orden(b.dataset.orden); pintarEstado(); };
  const archivo = $('#dxArchivo', el);
  $('#dxImagen', el).onclick = () => archivo.click();
  archivo.onchange = async () => {
    const f = archivo.files[0];
    archivo.value = '';
    if (!f) return;
    try { await ed.insertarImagen(f); } catch (err) { toast(err.message, 'error'); }
  };
  const sel = $('#dxMarcador', el);
  sel.onchange = () => {
    if (sel.value) ed.insertarTexto(`{${sel.value}}`);
    sel.value = '';
  };
  const ancho = $('#dxAncho', el);
  ancho.oninput = () => { ed.anchoImagen(ancho.value); $('#dxAnchoTxt', el).textContent = cm(ancho.value); };
  $('#dxQuitar', el).onclick = () => ed.quitarImagen();
  for (const b of $$('[data-colocar]', el)) b.onclick = () => ed.modoImagen(b.dataset.colocar === 'libre');

  const bGuardar = $('#dxGuardar', el);
  async function guardar() {
    if (bGuardar.disabled) return;
    bGuardar.disabled = true;
    try {
      const blob = await ed.guardar();
      const nombre = `${p.nombre}.docx`;
      const fd = new FormData();
      fd.append('nombre_original', nombre);
      if (p.base) {
        fd.append('nombre', `${p.nombre} (personalizada)`);
        fd.append('descripcion', p.descripcion || '');
        fd.append('categoria', p.categoria || 'Otro');
        fd.append('origen', p.id);
        fd.append('archivo', blob, nombre);
        const nueva = await api('/plantillas', { method: 'POST', form: fd });
        // La de serie se desactiva para que al generar no salgan las dos
        const off = new Set(S.user.preferencias?.plantillas_off || []);
        off.add(p.id);
        S.user = await api('/auth/preferencias', { method: 'PUT', body: { plantillas_off: [...off] } }).catch(() => S.user);
        guardado = true;
        go(`#/plantillas/${encodeURIComponent(nueva.id)}`);
        toast('Guardada como plantilla propia. La de serie queda desactivada.');
      } else {
        fd.append('archivo', blob, nombre);
        await api(`/plantillas/${encodeURIComponent(p.id)}/archivo`, { method: 'PUT', form: fd });
        guardado = true;
        go(ruta);
        toast('Plantilla guardada');
      }
    } catch (err) {
      toast(err.message, 'error');
      bGuardar.disabled = false;
    }
  }
  bGuardar.onclick = guardar;
  el.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 's') { ev.preventDefault(); guardar(); }
  });
  pintarEstado();
}

// ===================== Perfil y avisos =====================
// «hace 3 min», «hace 2 h»… a partir de una fecha ISO en UTC
// ===================== Usuarios e invitaciones (solo administradores) =====================
const ESTADO_INVITACION = { pendiente: ['warn', 'Pendiente'], usada: ['ok', 'Usada'], caducada: ['', 'Caducada'], revocada: ['', 'Anulada'] };
// created_at llega como «AAAA-MM-DD HH:MM:SS» en UTC
const isoUtc = (t) => (t && !t.includes('T') ? `${t.replace(' ', 'T')}Z` : t);

async function vistaUsuarios(el, q = {}) {
  if (!S.user?.es_admin) throw new Error('Solo un administrador puede ver esta página');
  const [usuarios, invitaciones, accesos, despachos, demos] = await Promise.all([
    api('/admin/usuarios'), api('/admin/invitaciones'), api('/admin/accesos'), api('/admin/despachos'), api('/admin/demos'),
  ]);
  const interruptor = (u, campo, txt) => `
    <label class="interruptor-mini" title="${u.yo ? 'No puedes cambiarlo en tu propia cuenta' : ''}">
      <input type="checkbox" role="switch" data-usuario="${u.id}" data-campo="${campo}" ${u[campo] ? 'checked' : ''} ${u.yo ? 'disabled' : ''} aria-label="${esc(txt)} · ${esc(u.nombre || u.email)}">
    </label>`;
  const opcionesDespacho = (actual) => `<option value="">Sin despacho</option>${despachos.map((d) => `<option value="${d.id}" ${d.id === actual ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}`;
  const nuevas = demos.filter((d) => d.estado === 'nueva');
  const otras = demos.filter((d) => d.estado !== 'nueva');
  const ESTADO_DEMO = { nueva: ['warn', 'Nueva'], invitada: ['info', 'Acceso enviado'], alta: ['ok', 'Ya tiene cuenta'], descartada: ['', 'Descartada'] };
  const filaDemo = (d) => {
    const [cls, txt] = ESTADO_DEMO[d.estado] || ['', d.estado];
    return `<article class="demo ${d.estado}">
      <div class="demo-cab">
        <div class="demo-quien"><strong>${esc(d.nombre)}</strong>${d.despacho ? `<span>${esc(d.despacho)}</span>` : ''}</div>
        <span class="badge ${cls}">${txt}</span>
      </div>
      <div class="demo-datos">
        <a href="mailto:${esc(d.email)}">${ico('mail', 'sm')}${esc(d.email)}</a>
        ${d.telefono ? `<a href="tel:${esc(String(d.telefono).replace(/\s/g, ''))}">${ico('phone', 'sm')}${esc(d.telefono)}</a>` : ''}
        ${d.abogados ? `<span>${ico('users', 'sm')}${esc(d.abogados)} ${String(d.abogados).trim() === '1' ? 'abogado' : 'abogados'}</span>` : ''}
        <span>${ico('clock', 'sm')}${esc(hace(d.creada))}</span>
      </div>
      ${d.mensaje ? `<p class="demo-mensaje">${esc(d.mensaje)}</p>` : ''}
      <div class="demo-acciones">
        ${d.estado === 'alta' ? `<span class="muted">${ico('circle-check', 'sm')} Cuenta creada${d.usuario_nombre ? `: ${esc(d.usuario_nombre)}` : ''}</span>` : `
          <button type="button" class="btn small ${d.estado === 'nueva' ? 'primary' : ''}" data-dar-acceso="${d.id}">${ico('user-plus', 'sm')}${d.estado === 'invitada' ? 'Enviar otro acceso' : 'Dar acceso'}</button>
          ${d.estado === 'descartada' ? `<button type="button" class="btn small" data-demo-estado="${d.id}" data-estado="nueva">${ico('rotate-ccw', 'sm')}Recuperar</button>`
            : d.estado === 'nueva' ? `<button type="button" class="btn small ghost" data-demo-estado="${d.id}" data-estado="descartada">${ico('x', 'sm')}Descartar</button>` : ''}`}
      </div>
    </article>`;
  };

  el.innerHTML = `
    <div class="page-head"><div><h1>${ico('users')}Administración</h1>
      <div class="sub">Solicitudes de demo, despachos, usuarios e invitaciones. Desde aquí no se ven los datos de los clientes de nadie: para entrar en una cuenta, pide acceso y espera a que el abogado lo apruebe.</div></div></div>
    <section class="seccion" id="demos">
      <div class="seccion-head"><h2>${ico('sparkles')}Solicitudes de demo${nuevas.length ? ` <span class="badge warn">${nuevas.length} nueva${nuevas.length === 1 ? '' : 's'}</span>` : ''}</h2></div>
      ${demos.length ? `
        <div class="demos">${nuevas.map(filaDemo).join('') || '<p class="muted" style="margin:0">No hay solicitudes nuevas.</p>'}</div>
        ${otras.length ? `<details class="demos-antiguas"><summary>${ico('chevron-right', 'sm')}Atendidas y descartadas (${otras.length})</summary><div class="demos">${otras.map(filaDemo).join('')}</div></details>` : ''}`
        : '<div class="vacio">Aquí aparecerán las personas que pidan una demo desde la web. También te llegará un aviso a la campana.</div>'}
    </section>
    ${seccion('Invitar a un abogado', `
      <form class="invitar invitar-completo" id="fInvitar" novalidate>
        <div class="campo"><label for="invEmail">Email</label><input type="email" id="invEmail" placeholder="email@despacho.es" autocomplete="off" required></div>
        <div class="campo"><label for="invDatos">La cuenta empieza</label><select id="invDatos"><option value="vacio">Vacía</option><option value="ejemplo">Con datos de ejemplo (para probar)</option></select></div>
        <div class="campo"><label for="invDespacho">Despacho</label><select id="invDespacho">${opcionesDespacho(null)}</select></div>
        <div class="campo" id="invRolCampo" hidden><label for="invRol">Papel</label><select id="invRol"><option value="miembro">Trabajador</option><option value="jefe">Jefe del despacho</option></select></div>
        <button class="btn primary" type="submit">${ico('send', 'sm')}Crear invitación</button>
      </form>
      <div id="invResultado"></div>
      <p class="muted" style="margin:.6rem 0 0">El enlace solo sirve para ese email, se puede usar una vez y caduca en 7 días. Con datos de ejemplo, la cuenta empieza con clientes, asuntos, agenda y minutas ficticios que luego se pueden quitar.</p>`, { icon: 'mail' })}
    ${seccion('Despachos', `
      <p class="muted" style="margin-top:0">Agrupa a varios abogados. Cada uno sigue con sus propios datos; el jefe del despacho ve un resumen de todos y puede consultar los datos de cada uno, sin poder cambiarlos. El jefe también puede invitar a sus trabajadores.</p>
      <form class="invitar" id="fDespacho" novalidate>
        <input type="text" id="desNombre" placeholder="Nombre del despacho" aria-label="Nombre del despacho nuevo" autocomplete="off" required>
        <button class="btn" type="submit">${ico('plus', 'sm')}Crear despacho</button>
      </form>
      ${despachos.length ? `<div class="despachos-lista">${despachos.map((d) => `
        <div class="despacho-fila">
          <div class="despacho-nombre">${ico('building-2')}<div><strong>${esc(d.nombre)}</strong><small>${d.miembros.length ? d.miembros.map((m) => `${esc(m.nombre)}${m.rol === 'jefe' ? ' (jefe)' : ''}`).join(', ') : 'Sin abogados todavía'}</small></div></div>
          <div class="acciones-usuario">
            <button type="button" class="btn small" data-renombrar="${d.id}" data-nombre="${esc(d.nombre)}">${ico('pencil', 'sm')}Renombrar</button>
            <button type="button" class="btn small danger" data-borrar-despacho="${d.id}" data-nombre="${esc(d.nombre)}">${ico('trash-2', 'sm')}Borrar</button>
          </div>
        </div>`).join('')}</div>` : ''}`, { icon: 'building-2' })}
    ${seccion('Usuarios', `
      <div class="tabla-wrap"><table class="tabla tabla-usuarios">
        <thead><tr><th>Usuario</th><th>Despacho</th><th>Último acceso</th><th>Administrador</th><th>Cuenta activa</th><th>Acciones</th></tr></thead>
        <tbody>${usuarios.map((u) => `
          <tr class="${u.activo ? '' : 'inactiva'}" style="cursor:default">
            <td data-label=""><div class="celda-usuario"><strong>${esc(u.nombre || '—')}${u.yo ? ' <span class="badge info">Tú</span>' : ''}</strong><small class="muted">${esc(u.email)} · alta el ${esc(fFecha(String(u.created_at || '').slice(0, 10)))}</small></div></td>
            <td data-label="Despacho"><div class="celda-despacho">
              <select data-despacho-de="${u.id}" aria-label="Despacho de ${esc(u.nombre || u.email)}">${opcionesDespacho(u.despacho_id)}</select>
              <select data-rol-de="${u.id}" aria-label="Papel en el despacho" ${u.despacho_id ? '' : 'hidden'}><option value="miembro" ${u.despacho_rol !== 'jefe' ? 'selected' : ''}>Trabajador</option><option value="jefe" ${u.despacho_rol === 'jefe' ? 'selected' : ''}>Jefe</option></select>
            </div></td>
            <td data-label="Último acceso">${u.ultimo_acceso ? esc(hace(u.ultimo_acceso)) : '<span class="muted">Nunca</span>'}</td>
            <td data-label="Administrador">${interruptor(u, 'es_admin', 'Administrador')}</td>
            <td data-label="Cuenta activa">${interruptor(u, 'activo', 'Cuenta activa')}</td>
            <td data-label="Acciones">${!u.activo ? '' : `<div class="acciones-usuario">
              <button type="button" class="btn small" data-apartados="${u.id}" data-nombre="${esc(u.nombre || u.email)}" title="Elegir qué apartados puede usar">${ico('layout-dashboard', 'sm')}Apartados${u.bloqueados ? ` <span class="badge warn">${u.bloqueados}</span>` : ''}</button>
              <button type="button" class="btn small" data-plantillas-u="${u.id}" data-nombre="${esc(u.nombre || u.email)}" title="Plantillas exclusivas (con membrete)">${ico('file-pen-line', 'sm')}Plantillas${u.plantillas_extra ? ` <span class="badge info">${u.plantillas_extra}</span>` : ''}</button>
              <button type="button" class="btn small" data-ejemplo="${u.id}" data-nombre="${esc(u.nombre || u.email)}" title="Cargar o quitar los datos de ejemplo">${ico('database', 'sm')}Datos de ejemplo</button>
              ${u.yo ? '' : `<button type="button" class="btn small" data-restablecer="${u.id}" title="Genera un enlace para que ponga una contraseña nueva">${ico('key-round', 'sm')}Enlace nueva</button>
              ${celdaAcceso(u, accesos)}`}</div>`}</td>
          </tr>`).join('')}</tbody>
      </table></div>`, { icon: 'users' })}
    ${seccion('Invitaciones enviadas', invitaciones.length ? `
      <div class="tabla-wrap"><table class="tabla">
        <thead><tr><th>Email</th><th>Estado</th><th>Cuenta</th><th>Creada</th><th>Caduca</th><th></th></tr></thead>
        <tbody>${invitaciones.map((i) => {
          const [cls, txt] = ESTADO_INVITACION[i.estado] || ['', i.estado];
          return `<tr style="cursor:default">
            <td data-label="">${esc(i.email)}</td>
            <td data-label="Estado"><span class="badge ${cls}">${txt}</span></td>
            <td data-label="Cuenta">${i.datos === 'ejemplo' ? 'Con datos de ejemplo' : 'Vacía'}${i.despacho ? ` · ${esc(i.despacho)}${i.despacho_rol === 'jefe' ? ' (jefe)' : ''}` : ''}</td>
            <td data-label="Creada">${esc(hace(isoUtc(i.creada)))}${i.creada_por ? ` · ${esc(i.creada_por)}` : ''}</td>
            <td data-label="Caduca">${i.estado === 'pendiente' ? esc(fFechaHora(ahora(new Date(Number(i.caduca))))) : '—'}</td>
            <td data-label="">${i.estado === 'pendiente' ? `<button type="button" class="btn small danger" data-anular="${i.id}">${ico('x', 'sm')}Anular</button>` : ''}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : '<div class="vacio">Todavía no has invitado a nadie.</div>', { icon: 'send' })}`;

  // ----- Invitar -----
  const invDespacho = $('#invDespacho', el);
  invDespacho.onchange = () => { $('#invRolCampo', el).hidden = !invDespacho.value; };
  $('#fInvitar', el).onsubmit = async (ev) => {
    ev.preventDefault();
    const email = $('#invEmail', el).value.trim();
    if (!email) return toast('Escribe el email del abogado', 'error');
    const btn = $('#fInvitar button[type=submit]', el);
    btn.disabled = true;
    try {
      const r = await api('/admin/invitaciones', { method: 'POST', body: { email, datos: $('#invDatos', el).value, despacho_id: invDespacho.value || null, rol: $('#invRol', el).value } });
      const resultado = htmlEnlaceInvitacion(r);
      await render({ mantenerScroll: true });
      const nuevo = $('#invResultado');
      if (nuevo) { nuevo.innerHTML = resultado; enlazarCopiar(nuevo); }
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  };

  // ----- Solicitudes de demo -----
  for (const b of $$('[data-dar-acceso]', el)) {
    b.onclick = () => dialogoDarAcceso(demos.find((d) => d.id === Number(b.dataset.darAcceso)));
  }
  for (const b of $$('[data-demo-estado]', el)) {
    b.onclick = async () => {
      try {
        await api(`/admin/demos/${b.dataset.demoEstado}`, { method: 'PUT', body: { estado: b.dataset.estado } });
        toast(b.dataset.estado === 'descartada' ? 'Solicitud descartada' : 'Solicitud recuperada');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  // ----- Despachos -----
  $('#fDespacho', el).onsubmit = async (ev) => {
    ev.preventDefault();
    const nombreD = $('#desNombre', el).value.trim();
    if (!nombreD) return toast('Escribe el nombre del despacho', 'error');
    try {
      await api('/admin/despachos', { method: 'POST', body: { nombre: nombreD } });
      toast(`Despacho «${nombreD}» creado. Añade a sus abogados en la lista de usuarios.`);
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  for (const b of $$('[data-renombrar]', el)) {
    b.onclick = async () => {
      const nuevoNombre = await pedirTexto('Renombrar despacho', 'Nombre del despacho', b.dataset.nombre);
      if (!nuevoNombre || nuevoNombre === b.dataset.nombre) return;
      try {
        await api(`/admin/despachos/${b.dataset.renombrar}`, { method: 'PUT', body: { nombre: nuevoNombre } });
        toast('Despacho renombrado');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  for (const b of $$('[data-borrar-despacho]', el)) {
    b.onclick = async () => {
      if (!(await confirmar(`¿Borrar el despacho «${b.dataset.nombre}»? Sus abogados conservan sus cuentas y todos sus datos; solo dejan de estar agrupados.`, { boton: 'Borrar', peligro: true }))) return;
      try {
        await api(`/admin/despachos/${b.dataset.borrarDespacho}`, { method: 'DELETE' });
        toast('Despacho borrado');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
  // Despacho y papel de cada usuario
  const guardarDespacho = async (id) => {
    const sel = $(`[data-despacho-de="${id}"]`, el);
    const rol = $(`[data-rol-de="${id}"]`, el);
    try {
      await api(`/admin/usuarios/${id}/despacho`, { method: 'PUT', body: { despacho_id: sel.value || null, rol: rol.value } });
      rol.hidden = !sel.value;
      toast(sel.value ? `${rol.value === 'jefe' ? 'Jefe' : 'Trabajador'} de «${sel.options[sel.selectedIndex].text}»` : 'Ya no está en ningún despacho');
      if (Number(id) === S.user.id) S.user = await api('/auth/me');
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  for (const s of $$('[data-despacho-de]', el)) s.onchange = () => guardarDespacho(s.dataset.despachoDe);
  for (const s of $$('[data-rol-de]', el)) s.onchange = () => guardarDespacho(s.dataset.rolDe);
  for (const b of $$('[data-apartados]', el)) b.onclick = () => dialogoApartadosUsuario(Number(b.dataset.apartados), b.dataset.nombre);
  for (const b of $$('[data-plantillas-u]', el)) b.onclick = () => dialogoPlantillasUsuario(Number(b.dataset.plantillasU), b.dataset.nombre);
  for (const b of $$('[data-ejemplo]', el)) b.onclick = () => dialogoDatosEjemplo(Number(b.dataset.ejemplo), b.dataset.nombre);

  enlazarAccesos(el, usuarios);
  for (const c of $$('[data-usuario]', el)) {
    c.onchange = async () => {
      try {
        await api(`/admin/usuarios/${c.dataset.usuario}`, { method: 'PUT', body: { [c.dataset.campo]: c.checked } });
        toast(c.dataset.campo === 'activo' ? (c.checked ? 'Cuenta activada' : 'Cuenta desactivada') : (c.checked ? 'Ahora es administrador' : 'Ya no es administrador'));
        c.closest('tr').classList.toggle('inactiva', c.dataset.campo === 'activo' && !c.checked);
      } catch (err) {
        c.checked = !c.checked;
        toast(err.message, 'error');
      }
    };
  }
  // Enlace para que un abogado ponga una contraseña nueva: se copia y se le envía
  for (const b of $$('[data-restablecer]', el)) {
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await api(`/admin/usuarios/${b.dataset.restablecer}/restablecer`, { method: 'POST' });
        const dlg = abrirDialogo(`
          <form method="dialog">
            <h2 id="dlgTitulo" class="dlg-neutro">${ico('key-round')}Enlace para nueva contraseña</h2>
            <p>Envíaselo a <strong>${esc(r.email)}</strong>. Caduca en 1 hora y solo se puede usar una vez.</p>
            <div class="enlace-copiar"><input type="text" readonly value="${esc(r.enlace)}" aria-label="Enlace para nueva contraseña"><button type="button" class="btn small" data-copiar>${ico('check', 'sm')}Copiar</button></div>
            <div class="dialogo-acciones"><button class="btn" value="cerrar" autofocus>Cerrar</button></div>
          </form>`);
        enlazarCopiar(dlg);
      } catch (err) {
        toast(err.message, 'error');
      }
      b.disabled = false;
    };
  }
  for (const b of $$('[data-anular]', el)) {
    b.onclick = async () => {
      try {
        await api(`/admin/invitaciones/${b.dataset.anular}`, { method: 'DELETE' });
        toast('Invitación anulada');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}

// Ventana con el diseño de la app; se borra al cerrarse
function abrirDialogo(html, cls = '') {
  const dlg = document.createElement('dialog');
  dlg.className = `dialogo ${cls}`;
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = html;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
  return dlg;
}

// Resultado de crear una invitación: el enlace, para copiarlo (solo se ve ahora)
const htmlEnlaceInvitacion = (r) => `
  <div class="nota ok invitacion-lista">
    ${ico('circle-check', 'sm')}
    <div>
      <strong>Invitación creada para ${esc(r.email)}</strong>
      <span>${r.enviado ? 'Se le ha enviado por email. También puedes copiar el enlace:' : 'Copia este enlace y envíaselo (por email o WhatsApp). Solo se muestra ahora:'}</span>
      <div class="enlace-copiar"><input type="text" readonly value="${esc(r.enlace)}" aria-label="Enlace de invitación"><button type="button" class="btn small" data-copiar>${ico('check', 'sm')}Copiar</button></div>
    </div>
  </div>`;
function enlazarCopiar(el) {
  for (const b of $$('[data-copiar]', el)) {
    b.onclick = async () => {
      const campo = $('input', b.closest('.enlace-copiar'));
      try { await navigator.clipboard.writeText(campo.value); } catch { campo.select(); document.execCommand('copy'); }
      toast('Enlace copiado');
    };
  }
}

// Pide un texto en una ventana de la app (null si se cancela)
function pedirTexto(titulo, etiqueta, valor = '') {
  return new Promise((resolve) => {
    const dlg = abrirDialogo(`
      <form method="dialog" novalidate>
        <h2 id="dlgTitulo" class="dlg-neutro">${ico('pencil')}${esc(titulo)}</h2>
        <div class="campo"><label for="ptTexto">${esc(etiqueta)}</label><input type="text" id="ptTexto" value="${esc(valor)}" required autocomplete="off"></div>
        <div class="dialogo-acciones"><button class="btn" value="cancelar" formnovalidate>Cancelar</button><button class="btn primary" value="ok">Guardar</button></div>
      </form>`, 'confirmar');
    const inp = $('#ptTexto', dlg);
    inp.select();
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok' ? inp.value.trim() || null : null));
  });
}

// «Dar acceso» a quien ha pedido una demo: cuenta vacía o con datos de ejemplo, y su despacho
function dialogoDarAcceso(d) {
  if (!d) return;
  const dlg = abrirDialogo(`
    <form method="dialog" id="fAcceso" novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('user-plus')}Dar acceso a ${esc(d.nombre)}</h2>
      <p class="muted">Se crea una invitación para <strong>${esc(d.email)}</strong>${d.estado === 'invitada' ? ' (la anterior deja de valer)' : ''}. Al usarla, la solicitud pasa a «Ya tiene cuenta».</p>
      <fieldset class="opciones-datos">
        <legend>¿Cómo empieza su cuenta?</legend>
        <label class="opcion-datos"><input type="radio" name="datos" value="ejemplo" checked><span>${ico('database')}<strong>Con datos de ejemplo</strong><small>Clientes, asuntos, agenda, horas y minutas ficticios para probarlo todo. Se pueden quitar después.</small></span></label>
        <label class="opcion-datos"><input type="radio" name="datos" value="vacio"><span>${ico('file')}<strong>Vacía</strong><small>Para empezar directamente con sus clientes reales.</small></span></label>
      </fieldset>
      <label class="check"><input type="checkbox" id="accDespacho" ${d.abogados && !/^1$/.test(String(d.abogados).trim()) ? 'checked' : ''}><span>Crear su despacho (será el jefe y podrá invitar a su equipo)</span></label>
      <div class="campo" id="accNombreCampo"><label for="accNombre">Nombre del despacho</label><input type="text" id="accNombre" value="${esc(d.despacho || d.nombre)}" autocomplete="off"></div>
      <div id="accResultado"></div>
      <div class="dialogo-acciones"><button class="btn" value="cerrar" formnovalidate>Cerrar</button><button class="btn primary" type="submit" id="accCrear">${ico('send', 'sm')}Crear acceso</button></div>
    </form>`, 'dlg-acceso');
  const chk = $('#accDespacho', dlg);
  const campo = $('#accNombreCampo', dlg);
  const sync = () => { campo.hidden = !chk.checked; };
  sync();
  chk.onchange = sync;
  $('#fAcceso', dlg).onsubmit = async (ev) => {
    if (ev.submitter?.value === 'cerrar') return;
    ev.preventDefault();
    const btn = $('#accCrear', dlg);
    btn.disabled = true;
    try {
      const r = await api(`/admin/demos/${d.id}/acceso`, { method: 'POST', body: {
        datos: $('input[name=datos]:checked', dlg).value, crear_despacho: chk.checked, nombre_despacho: $('#accNombre', dlg).value.trim(),
      } });
      $('#accResultado', dlg).innerHTML = htmlEnlaceInvitacion(r);
      enlazarCopiar(dlg);
      btn.hidden = true;
      for (const x of $$('fieldset, .check, #accNombreCampo', dlg)) x.hidden = true;
      dlg.addEventListener('close', () => render({ mantenerScroll: true }));
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  };
}

// Apartados que puede usar un abogado (lo que se quita aquí, él no lo puede volver a activar)
async function dialogoApartadosUsuario(id, nombreU) {
  let datos;
  try { datos = await api(`/admin/usuarios/${id}/apartados`); } catch (err) { return toast(err.message, 'error'); }
  let bl = new Set(datos.bloqueados);
  const dlg = abrirDialogo(`
    <form method="dialog" novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('layout-dashboard')}Apartados de ${esc(nombreU)}</h2>
      <p class="muted">Lo que quites aquí desaparece de su cuenta y no lo puede volver a activar. El resto lo sigue eligiendo en su Configuración. No se borra ningún dato.</p>
      <div class="ap-global">
        <button type="button" class="btn small" data-todo="permitir">${ico('check', 'sm')}Permitir todo</button>
        <button type="button" class="btn small" data-todo="quitar">${ico('eye-off', 'sm')}Quitar todo</button>
      </div>
      <div id="apAdmin"></div>
      <div class="dialogo-acciones"><button class="btn" value="cerrar" autofocus>Listo</button></div>
    </form>`, 'dlg-apartados');
  const caja = $('#apAdmin', dlg);
  const guardar = async (lista, msg) => {
    try {
      const r = await api(`/admin/usuarios/${id}/apartados`, { method: 'PUT', body: { bloqueados: lista } });
      bl = new Set(r.bloqueados);
      if (id === S.user.id) S.user = await api('/auth/me');
      toast(msg);
    } catch (err) {
      toast(err.message, 'error');
    }
    pintar();
  };
  const pintar = () => {
    caja.innerHTML = htmlGruposApartados('admin', { bl });
    enlazarGruposApartados(caja, 'admin', { bl }, guardar);
    $('[data-todo="permitir"]', dlg).disabled = !bl.size;
    $('[data-todo="quitar"]', dlg).disabled = bl.size === S.schema.apartados.flatMap((g) => g.items).length;
  };
  $('[data-todo="permitir"]', dlg).onclick = () => guardar([], 'Todo permitido');
  $('[data-todo="quitar"]', dlg).onclick = () => guardar(S.schema.apartados.flatMap((g) => g.items.map((i) => i.clave)), 'Todo quitado');
  pintar();
  dlg.addEventListener('close', () => render({ mantenerScroll: true }));
}

// Plantillas exclusivas de una cuenta (las de membrete): solo las ve quien las tiene asignadas
async function dialogoPlantillasUsuario(id, nombreU) {
  let r;
  try { r = await api(`/admin/usuarios/${id}/plantillas`); } catch (err) { return toast(err.message, 'error'); }
  const asignadas = new Set(r.asignadas);
  const dlg = abrirDialogo(`
    <form method="dialog" novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('file-pen-line')}Plantillas de ${esc(nombreU)}</h2>
      <p class="muted">Plantillas que solo tienen las cuentas a las que se las das. Las demás plantillas de serie las tienen todos.</p>
      <div class="pl-exclusivas">${r.disponibles.map((p) => `
        <label class="interruptor">
          <span class="txt"><strong>${esc(p.nombre)}</strong><small class="muted">${esc(p.descripcion || '')}</small></span>
          <input type="checkbox" role="switch" data-pl="${esc(p.id)}" ${asignadas.has(p.id) ? 'checked' : ''} aria-label="${esc(p.nombre)}">
        </label>`).join('')}</div>
      <h3 class="pl-cab-titulo">Cabecera de sus plantillas</h3>
      <div class="pl-cab" data-cab></div>
      <div class="dialogo-acciones"><button class="btn" value="cerrar" autofocus>Listo</button></div>
    </form>`, 'dlg-apartados');
  // Su logo del despacho arriba en todas sus plantillas (en las de membrete ya está, no se repite)
  const pintarCab = (c) => {
    const caja = $('[data-cab]', dlg);
    const estado = c.arriba === 'logo' ? `Lleva su logo del despacho arriba en ${c.todas ? 'todas sus plantillas' : `${c.plantillas} plantillas`}.`
      : c.arriba === 'imagen' ? 'Lleva arriba una imagen que ha puesto en «Imágenes de cabecera y pie».' : 'Sus plantillas no llevan imagen arriba.';
    caja.innerHTML = `
      ${c.tieneLogo ? `<img class="pl-cab-logo" src="/api/admin/usuarios/${id}/logo?v=${Date.now()}" alt="${esc(t('Logo del despacho'))}">` : ''}
      <p class="muted">${esc(estado)}${c.tieneLogo ? '' : ' No tiene logo del despacho: tiene que subirlo en Configuración → Datos del despacho.'}</p>
      <div class="acciones">
        ${c.arriba === 'logo' && c.todas ? '' : `<button type="button" class="btn small primary" data-cab-logo ${c.tieneLogo ? '' : 'disabled'}>${ico('image', 'sm')}Poner su logo arriba en todas</button>`}
        ${c.arriba ? '<button type="button" class="btn small" data-cab-quitar>Quitar la imagen de arriba</button>' : ''}
      </div>`;
    const accion = (logo, msg) => async (ev) => {
      ev.currentTarget.disabled = true;
      try {
        pintarCab(await api(`/admin/usuarios/${id}/cabecera`, { method: 'PUT', body: { logo } }));
        toast(msg);
      } catch (err) {
        toast(err.message, 'error');
        ev.currentTarget.disabled = false;
      }
    };
    const bl = $('[data-cab-logo]', caja);
    if (bl) bl.onclick = accion(true, 'Listo: sus plantillas llevan su logo arriba');
    const bq = $('[data-cab-quitar]', caja);
    if (bq) bq.onclick = accion(false, 'Imagen de arriba quitada');
  };
  pintarCab(r.cabecera);
  for (const c of $$('[data-pl]', dlg)) {
    c.onchange = async () => {
      if (c.checked) asignadas.add(c.dataset.pl); else asignadas.delete(c.dataset.pl);
      try {
        await api(`/admin/usuarios/${id}/plantillas`, { method: 'PUT', body: { asignadas: [...asignadas] } });
        toast(c.checked ? 'Plantilla dada' : 'Plantilla quitada');
      } catch (err) {
        c.checked = !c.checked;
        toast(err.message, 'error');
      }
    };
  }
  dlg.addEventListener('close', () => render({ mantenerScroll: true }));
}

// Datos de ejemplo de una cuenta: cargarlos o quitarlos
async function dialogoDatosEjemplo(id, nombreU) {
  let n;
  try { n = (await api(`/admin/usuarios/${id}/ejemplo`)).registros; } catch (err) { return toast(err.message, 'error'); }
  const dlg = abrirDialogo(`
    <form method="dialog" novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('database')}Datos de ejemplo de ${esc(nombreU)}</h2>
      ${n ? `<p>Su cuenta tiene ${n} registros de ejemplo (clientes, asuntos, agenda, horas, gastos, minutas y pagos ficticios).</p>
        <p class="muted">Al quitarlos se borran los clientes y asuntos de ejemplo con todo lo que cuelgue de ellos, aunque lo haya añadido él al probar. Lo demás que haya creado se queda.</p>`
      : `<p>Su cuenta no tiene datos de ejemplo.</p>
        <p class="muted">Se añaden 8 clientes, 10 asuntos, citas, juicios, plazos, horas, gastos, minutas y pagos ficticios, con fechas alrededor de hoy. No se toca nada de lo que ya tenga.</p>`}
      <div class="dialogo-acciones"><button class="btn" value="cerrar">Cerrar</button>
        ${n ? `<button type="button" class="btn peligro" data-accion="quitar">${ico('eraser', 'sm')}Quitar datos de ejemplo</button>`
          : `<button type="button" class="btn primary" data-accion="cargar">${ico('database', 'sm')}Cargar datos de ejemplo</button>`}</div>
    </form>`, 'confirmar');
  const b = $('[data-accion]', dlg);
  b.onclick = async () => {
    b.disabled = true;
    try {
      if (b.dataset.accion === 'cargar') {
        const r = await api(`/admin/usuarios/${id}/ejemplo`, { method: 'POST' });
        toast(`${r.registros} registros de ejemplo creados`);
      } else {
        const r = await api(`/admin/usuarios/${id}/ejemplo`, { method: 'DELETE' });
        toast(`${r.borrados} registros de ejemplo quitados`);
      }
      // Si es la cuenta propia, los listados en memoria ya no valen
      if (id === S.user.id) for (const k of Object.keys(S.cache)) delete S.cache[k];
      dlg.close();
    } catch (err) {
      toast(err.message, 'error');
      b.disabled = false;
    }
  };
}

// ===================== Mi despacho (solo el jefe) =====================
// Resumen de todos los abogados del despacho, consultas y el detalle de cada uno, en solo lectura.
const PERIODOS_DESPACHO = [
  ['mes', 'Este mes'], ['mes-pasado', 'Mes pasado'], ['trimestre', 'Últimos 3 meses'], ['ano', 'Este año'],
];
function rangoPeriodo(clave) {
  const h = hoy();
  const inicioMes = `${h.slice(0, 8)}01`;
  if (clave === 'mes-pasado') {
    const fin = sumarDias(inicioMes, -1);
    return [`${fin.slice(0, 8)}01`, fin];
  }
  if (clave === 'trimestre') return [sumarDias(h, -91), h];
  if (clave === 'ano') return [`${h.slice(0, 4)}-01-01`, h];
  return [inicioMes, h];
}
const TEMAS_CONSULTA = [
  // Horas trabajadas: vuelve cuando Horas deje de ser «Próximamente»
  ...(PROXIMAMENTE.has('horas') ? [] : [['horas', 'Horas trabajadas']]), ['facturas', 'Minutas'], ['pagos', 'Cobros'], ['plazos', 'Plazos'],
  ['juicios', 'Juicios y vistas'], ['citas', 'Citas'], ['asuntos', 'Asuntos abiertos'], ['clientes', 'Clientes nuevos'], ['gastos', 'Gastos'],
];
const SITUACION = { Vencido: 'danger', Pendiente: 'warn', Completado: 'ok' };
const fHoras = (n) => `${new Intl.NumberFormat(S.user?.preferencias?.idioma === 'en' ? 'en-GB' : 'es-ES', { maximumFractionDigits: 2 }).format(Number(n) || 0)} h`;
const avatarIniciales = (nombreA, cls = '') => `<span class="avatar ${cls}" aria-hidden="true">${esc(iniciales(nombreA))}</span>`;

// Valor de una celda de consulta según su tipo
function celdaConsulta(col, v) {
  if (v == null || v === '') return '';
  switch (col.tipo) {
    case 'date': return esc(fFecha(String(v)));
    case 'datetime': return esc(fFechaHora(String(v)));
    case 'money': return esc(fDinero(v));
    case 'number': return esc(fHoras(v).replace(' h', ''));
    case 'bool': return v ? '<span class="badge ok">Sí</span>' : '<span class="muted">No</span>';
    case 'estado': return SITUACION[v] ? `<span class="badge ${SITUACION[v]}">${esc(v)}</span>` : badgeEstado(v);
    default: return esc(v);
  }
}

async function vistaDespacho(el, q) {
  if (S.user?.equipo?.rol !== 'jefe') throw new Error('Solo el jefe del despacho puede ver esta página');
  const periodo = PERIODOS_DESPACHO.some(([k]) => k === q.periodo) ? q.periodo : 'mes';
  const [desde, hasta] = rangoPeriodo(periodo);
  const r = await api(`/despacho?desde=${desde}&hasta=${hasta}`);
  const M = r.miembros;
  const suma = (k) => M.reduce((s, m) => s + (Number(m[k]) || 0), 0);
  const nombrePeriodo = PERIODOS_DESPACHO.find(([k]) => k === periodo)[1].toLowerCase();
  const tarjeta = (m) => `
    <a class="miembro" href="#/despacho/m/${m.id}">
      <div class="miembro-cab">
        ${avatarIniciales(m.nombre)}
        <div class="miembro-nombre"><strong>${esc(m.nombre)}${m.yo ? ' <span class="badge info">Tú</span>' : ''}</strong>
          <small>${m.rol === 'jefe' ? 'Jefe del despacho' : 'Trabajador'} · ${m.ultimo_acceso ? `entró ${esc(hace(m.ultimo_acceso))}` : 'todavía no ha entrado'}</small></div>
        ${ico('chevron-right', 'sm miembro-ir')}
      </div>
      <dl class="miembro-cifras">
        ${PROXIMAMENTE.has('horas') ? '' : `<div><dt>Horas</dt><dd>${esc(fHoras(m.horas))}</dd></div>`}
        <div><dt>Facturado</dt><dd>${esc(fDinero(m.facturado))}</dd></div>
        <div><dt>Cobrado</dt><dd>${esc(fDinero(m.cobrado))}</dd></div>
        <div><dt>Pendiente</dt><dd>${esc(fDinero(m.pendiente))}</dd></div>
        <div><dt>Asuntos activos</dt><dd>${m.asuntos}</dd></div>
        <div><dt>Clientes</dt><dd>${m.clientes}</dd></div>
      </dl>
      <div class="miembro-alertas">
        ${m.plazos_vencidos ? `<span class="badge danger">${m.plazos_vencidos} plazo${m.plazos_vencidos === 1 ? '' : 's'} vencido${m.plazos_vencidos === 1 ? '' : 's'}</span>` : ''}
        ${m.plazos_proximos ? `<span class="badge warn">${m.plazos_proximos} plazo${m.plazos_proximos === 1 ? '' : 's'} en 7 días</span>` : ''}
        ${m.juicios_proximos ? `<span class="badge info">${m.juicios_proximos} juicio${m.juicios_proximos === 1 ? '' : 's'} en 30 días</span>` : ''}
        ${!m.plazos_vencidos && !m.plazos_proximos && !m.juicios_proximos ? '<span class="badge ok">Sin urgencias</span>' : ''}
      </div>
    </a>`;
  el.innerHTML = `
    <div class="page-head"><div><h1>${ico('building-2')}${esc(r.despacho.nombre)}</h1>
      <div class="sub">Resumen de tu despacho. Ves los datos de cada abogado en solo lectura: nadie puede cambiar los de otro.</div></div>
      <div class="segmentado" role="group" aria-label="Periodo">${PERIODOS_DESPACHO.map(([k, txt]) => `<a class="seg-opcion" href="#/despacho?periodo=${k}" aria-pressed="${k === periodo}">${txt}</a>`).join('')}</div>
    </div>
    <div class="stats stats-despacho">
      ${PROXIMAMENTE.has('horas') ? '' : stat(esc(fHoras(suma('horas'))), `Horas · ${nombrePeriodo}`)}
      ${stat(esc(fDinero(suma('facturado'))), `Facturado · ${nombrePeriodo}`)}
      ${stat(esc(fDinero(suma('cobrado'))), `Cobrado · ${nombrePeriodo}`)}
      ${stat(esc(fDinero(suma('pendiente'))), 'Pendiente de cobro')}
      <div class="stat"><div class="valor ${suma('plazos_vencidos') ? 'danger' : ''}">${suma('plazos_vencidos')}</div><div class="etiqueta">Plazos vencidos</div></div>
    </div>
    ${seccion(`Tu equipo <span class="badge">${M.length}</span>`, `<div class="miembros">${M.map(tarjeta).join('')}</div>`, { icon: 'users' })}
    ${seccion('Consultas', `
      <form class="consulta" id="fConsulta" novalidate>
        <div class="campo"><label for="coTema">Qué quieres ver</label><select id="coTema">${TEMAS_CONSULTA.map(([k, txt]) => `<option value="${k}" ${k === (q.tema || TEMAS_CONSULTA[0][0]) ? 'selected' : ''}>${txt}</option>`).join('')}</select></div>
        <div class="campo"><label for="coMiembro">De quién</label><select id="coMiembro"><option value="">Todo el despacho</option>${M.map((m) => `<option value="${m.id}">${esc(m.nombre)}</option>`).join('')}</select></div>
        <div class="campo"><label for="coDesde">Desde</label><input type="date" id="coDesde" value="${desde}" required></div>
        <div class="campo"><label for="coHasta">Hasta</label><input type="date" id="coHasta" value="${hasta}" required></div>
      </form>
      <div id="coResultado" aria-live="polite"></div>`, { icon: 'list-filter' })}
    ${seccion('Invitar a tu equipo', `
      <form class="invitar" id="fInvitarEquipo" novalidate>
        <input type="email" id="ieEmail" placeholder="email@despacho.es" aria-label="Email del abogado" autocomplete="off" required>
        <button class="btn primary" type="submit">${ico('user-plus', 'sm')}Invitar</button>
      </form>
      <div id="ieResultado"></div>
      <p class="muted" style="margin:.6rem 0 0">Entrará en «${esc(r.despacho.nombre)}» como trabajador, con su cuenta vacía. Verás sus datos aquí en cuanto se dé de alta.</p>
      ${r.invitaciones.length ? `<div class="pendientes-equipo"><strong>Pendientes de aceptar</strong>${r.invitaciones.map((i) => `
        <div class="pendiente-equipo"><span>${ico('mail', 'sm')}${esc(i.email)}</span><button type="button" class="btn small danger" data-anular-equipo="${i.id}">${ico('x', 'sm')}Anular</button></div>`).join('')}</div>` : ''}`, { icon: 'send' })}`;

  // ----- Consultas -----
  const caja = $('#coResultado', el);
  let ultima = null;
  const consultar = async () => {
    const f = { tema: $('#coTema', el).value, miembro: $('#coMiembro', el).value, desde: $('#coDesde', el).value, hasta: $('#coHasta', el).value };
    if (!f.desde || !f.hasta) return;
    caja.classList.add('cargando-suave');
    try {
      const res = await api(`/despacho/consulta?${new URLSearchParams(f)}`);
      ultima = res;
      pintarConsulta(caja, res, M.length > 1 && !f.miembro);
    } catch (err) {
      caja.innerHTML = `<p class="error">${esc(err.message)}</p>`;
    }
    caja.classList.remove('cargando-suave');
  };
  for (const c of $$('#fConsulta select, #fConsulta input', el)) c.addEventListener('change', consultar);
  $('#fConsulta', el).onsubmit = (ev) => { ev.preventDefault(); consultar(); };
  caja.addEventListener('click', (ev) => {
    const barra = ev.target.closest('[data-filtrar-miembro]');
    if (barra) { $('#coMiembro', el).value = barra.dataset.filtrarMiembro; consultar(); return; }
    if (ev.target.closest('[data-csv]') && ultima) descargarCsvConsulta(ultima);
  });
  consultar();

  // ----- Invitar al equipo -----
  $('#fInvitarEquipo', el).onsubmit = async (ev) => {
    ev.preventDefault();
    const email = $('#ieEmail', el).value.trim();
    if (!email) return toast('Escribe el email del abogado', 'error');
    const btn = $('#fInvitarEquipo button', el);
    btn.disabled = true;
    try {
      const res = await api('/despacho/invitaciones', { method: 'POST', body: { email } });
      const html = htmlEnlaceInvitacion(res);
      await render({ mantenerScroll: true });
      const nuevo = $('#ieResultado');
      if (nuevo) { nuevo.innerHTML = html; enlazarCopiar(nuevo); }
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  };
  for (const b of $$('[data-anular-equipo]', el)) {
    b.onclick = async () => {
      try {
        await api(`/despacho/invitaciones/${b.dataset.anularEquipo}`, { method: 'DELETE' });
        toast('Invitación anulada');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}

function pintarConsulta(caja, res, conGrafica) {
  const fmtTotal = (k, v) => (k === 'horas' ? fHoras(v) : fDinero(v));
  const etiquetas = { horas: 'horas', importe: 'importe', total: 'facturado', pendiente: 'pendiente de cobro', honorarios: 'honorarios' };
  const max = Math.max(1, ...res.porAbogado.map((p) => p.valor));
  const valorBarra = (p) => (res.clave === 'horas' ? fHoras(p.valor) : res.clave ? fDinero(p.valor) : `${p.valor}`);
  caja.innerHTML = `
    <div class="consulta-resumen">
      <span><strong>${res.total}</strong> resultado${res.total === 1 ? '' : 's'} del ${esc(fFecha(res.desde))} al ${esc(fFecha(res.hasta))}</span>
      ${Object.entries(res.totales).map(([k, v]) => `<span class="consulta-total"><strong>${esc(fmtTotal(k, v))}</strong> ${etiquetas[k] || k}</span>`).join('')}
      ${res.filas.length ? `<button type="button" class="btn small" data-csv>${ico('download', 'sm')}Descargar (Excel)</button>` : ''}
    </div>
    ${conGrafica && res.total ? `<div class="barras" role="list" aria-label="Reparto por abogado">${res.porAbogado.map((p) => `
      <button type="button" class="barra" role="listitem" data-filtrar-miembro="${p.id}" title="Ver solo los de ${esc(p.nombre)}">
        <span class="barra-nombre">${esc(p.nombre)}</span>
        <span class="barra-pista"><span class="barra-relleno" style="width:${Math.max(p.valor ? 2 : 0, Math.round((p.valor / max) * 100))}%"></span></span>
        <span class="barra-valor">${esc(valorBarra(p))}</span>
      </button>`).join('')}</div>` : ''}
    ${res.filas.length ? `<div class="tabla-wrap"><table class="tabla tabla-consulta">
      <thead><tr>${res.columnas.map((c) => `<th class="${['money', 'number'].includes(c.tipo) ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${res.filas.map((f) => `<tr style="cursor:default">${res.columnas.map((c) => `<td data-label="${esc(c.label)}" class="${['money', 'number'].includes(c.tipo) ? 'num' : ''}">${celdaConsulta(c, f[c.name])}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>${res.total > res.filas.length ? `<p class="muted">Se muestran los ${res.filas.length} primeros. Acota el periodo para ver el resto.</p>` : ''}`
    : '<div class="vacio">No hay nada en este periodo.</div>'}`;
}

// La consulta en CSV para Excel (separado por «;» y con BOM para que abra bien las tildes)
function descargarCsvConsulta(res) {
  const celda = (c, v) => {
    if (v == null) return '';
    if (c.tipo === 'money' || c.tipo === 'number') return String(v).replace('.', ',');
    if (c.tipo === 'bool') return v ? 'Sí' : 'No';
    if (c.tipo === 'date') return fFecha(String(v));
    if (c.tipo === 'datetime') return fFechaHora(String(v));
    return String(v);
  };
  const csv = (x) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
  const lineas = [res.columnas.map((c) => csv(c.label)).join(';'), ...res.filas.map((f) => res.columnas.map((c) => csv(celda(c, f[c.name]))).join(';'))];
  const tema = TEMAS_CONSULTA.find(([k]) => k === res.tema)?.[1] || res.tema;
  descargarBlob(new Blob([`${lineas.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }), `${tema} ${res.desde} a ${res.hasta}.csv`);
}

// Ficha de un abogado del despacho: todos sus datos, en solo lectura
const PESTANAS_MIEMBRO = ['clientes', 'expedientes', 'plazos', 'juicios', 'citas', ...(PROXIMAMENTE.has('horas') ? [] : ['horas']), 'facturas', 'pagos', 'provisiones', 'notas_informativas', 'gastos', 'documentos', 'contactos'];
async function vistaMiembroDespacho(el, id, q) {
  if (S.user?.equipo?.rol !== 'jefe') throw new Error('Solo el jefe del despacho puede ver esta página');
  const { usuario: u, datos: D } = await api(`/despacho/miembros/${id}`);
  const E = S.schema.entities;
  const pestanas = PESTANAS_MIEMBRO.filter((e) => E[e] && (D[e]?.length || ['clientes', 'expedientes'].includes(e)));
  const actual = pestanas.includes(q.ver) ? q.ver : 'clientes';
  const d = E[actual];
  const campos = d.list.map((n) => [...d.fields, ...(S.schema.metaFields || [])].find((f) => f.name === n)).filter(Boolean);
  const filas = D[actual] || [];
  el.innerHTML = `
    <a class="volver" href="#/despacho">${ico('arrow-left', 'sm')}Mi despacho</a>
    <div class="page-head"><div class="miembro-titulo">${avatarIniciales(u.nombre, 'grande')}<div><h1>${esc(u.nombre)}</h1>
      <div class="sub">${esc(u.email)} · ${u.rol === 'jefe' ? 'Jefe del despacho' : 'Trabajador'} · <span class="badge">${ico('eye', 'sm')}Solo lectura</span></div></div></div>
      ${u.rol !== 'jefe' ? `<button type="button" class="btn danger" id="bSacar">${ico('user-minus', 'sm')}Quitar del despacho</button>` : ''}
    </div>
    <nav class="pestanas" aria-label="Datos de ${esc(u.nombre)}">${pestanas.map((e) => `<a href="#/despacho/m/${id}?ver=${e}" aria-selected="${e === actual}">${ico(E[e].icon, 'sm')}${esc(E[e].label)}<span class="cuenta">${D[e]?.length || 0}</span></a>`).join('')}</nav>
    <section class="seccion">
      ${filas.length > 8 ? `<div class="buscar-local">${ico('search', 'sm')}<input type="search" id="mBuscar" placeholder="Buscar en ${esc(d.label.toLowerCase())}…" aria-label="Buscar"></div>` : ''}
      ${filas.length ? `<div class="tabla-wrap"><table class="tabla">
        <thead><tr>${campos.map((f) => `<th class="${f.type === 'money' ? 'num' : ''}">${esc(f.label)}</th>`).join('')}${actual === 'documentos' ? '<th></th>' : ''}</tr></thead>
        <tbody>${filas.map((r) => `<tr data-ver="${r.id}" tabindex="0" data-texto="${esc(norm(campos.map((f) => String(r[f.name] ?? '')).join(' ') + ' ' + nombre(actual, r, false)))}">
          ${campos.map((f) => `<td data-label="${esc(f.label)}" class="${f.type === 'money' ? 'num' : ''}">${fmtValor(f, r[f.name], D, true)}</td>`).join('')}
          ${actual === 'documentos' ? `<td>${r.archivo || r.url ? `<a class="btn small" href="/api/despacho/miembros/${id}/documentos/${r.id}/archivo" target="_blank" rel="noopener" data-no-fila>${ico('external-link', 'sm')}Abrir</a>` : ''}</td>` : ''}
        </tr>`).join('')}</tbody>
      </table></div>` : `<div class="vacio">${esc(u.nombre)} no tiene ${esc(d.label.toLowerCase())}.</div>`}
    </section>`;

  const buscar = $('#mBuscar', el);
  if (buscar) {
    buscar.oninput = () => {
      const t2 = norm(buscar.value.trim());
      for (const tr of $$('tr[data-ver]', el)) tr.hidden = !!t2 && !tr.dataset.texto.includes(t2);
    };
  }
  const abrir = (tr) => {
    const r = filas.find((x) => x.id === Number(tr.dataset.ver));
    if (!r) return;
    const todos = d.fields.filter((f) => f.label && f.type !== 'lines' && r[f.name] != null && r[f.name] !== '');
    const lineas = d.fields.find((f) => f.type === 'lines' && Array.isArray(r[f.name]) && r[f.name].length);
    abrirDialogo(`
      <form method="dialog">
        <h2 id="dlgTitulo" class="dlg-neutro">${ico(d.icon)}${esc(nombre(actual, r))}</h2>
        <p class="muted">${esc(d.singular)} de ${esc(u.nombre)} · solo lectura</p>
        <dl class="ficha-lectura">${todos.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${fmtValor(f, r[f.name], D, true)}</dd></div>`).join('')}</dl>
        ${lineas ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Concepto</th><th class="num">Cantidad</th><th class="num">Precio</th></tr></thead>
          <tbody>${r[lineas.name].map((l) => `<tr style="cursor:default"><td>${esc(l.concepto || '')}${l.suplido ? ' <span class="badge">Suplido</span>' : ''}</td><td class="num">${esc(l.cantidad)}</td><td class="num">${esc(fDinero(l.precio))}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <div class="dialogo-acciones">
          ${actual === 'documentos' && (r.archivo || r.url) ? `<a class="btn" href="/api/despacho/miembros/${id}/documentos/${r.id}/archivo" target="_blank" rel="noopener">${ico('external-link', 'sm')}Abrir documento</a>` : ''}
          <button class="btn primary" value="cerrar" autofocus>Cerrar</button>
        </div>
      </form>`, 'dlg-lectura');
  };
  for (const tr of $$('tr[data-ver]', el)) {
    tr.onclick = (ev) => { if (!ev.target.closest('[data-no-fila]')) abrir(tr); };
    tr.onkeydown = (ev) => { if (ev.key === 'Enter') abrir(tr); };
  }
  const sacar = $('#bSacar', el);
  if (sacar) {
    sacar.onclick = async () => {
      if (!(await confirmar(`¿Quitar a ${u.nombre} del despacho? Su cuenta y sus datos siguen igual; solo dejarás de verlos aquí.`, { boton: 'Quitar del despacho', peligro: true }))) return;
      try {
        await api(`/despacho/miembros/${id}`, { method: 'DELETE' });
        toast(`${u.nombre} ya no está en el despacho`);
        go('#/despacho');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}

function hace(isoUtc) {
  if (!isoUtc) return '';
  const min = Math.round((Date.now() - new Date(isoUtc).getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `el ${fFechaHora(ahora(new Date(isoUtc)))}`;
}

function htmlEstadoCalendario(ol) {
  if (!ol.conectado) return '<p class="muted">Todavía no has conectado ningún calendario. Elige el tuyo:</p>';
  const citas = `${ol.total} cita${ol.total === 1 ? '' : 's'} importada${ol.total === 1 ? '' : 's'}`;
  if (ol.error) {
    return `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${esc(nombreCal(ol))}: no se pudo actualizar. ${esc(ol.error)}${ol.ultima ? ` Última actualización correcta ${hace(ol.ultima)} (${citas}).` : ''}</span></p>`;
  }
  return `<p class="nota ok">${ico('circle-check', 'sm')}<span>${esc(PROVEEDORES_CAL[ol.proveedor]?.largo || 'Calendario')} conectado · ${citas} · actualizado ${hace(ol.ultima)}. Se actualiza solo cada 15 minutos.</span></p>`;
}

// ----- Correo propio para enviar a clientes (server/correo.js) -----
// Pasos para sacar la contraseña de cada proveedor. «clave»: cómo se llama lo que hay que pegar.
const AYUDA_CORREO = {
  gmail: {
    pasos: ['Tu cuenta de Google tiene que tener activada la verificación en dos pasos (si no la tienes, Google te lo pedirá).',
      'Abre la página de contraseñas de aplicación de Google, escribe «Venia» como nombre y pulsa «Crear».',
      'Copia la contraseña de 16 letras que aparece y pégala aquí abajo. No es tu contraseña de siempre.'],
    enlace: ['https://myaccount.google.com/apppasswords', 'Abrir contraseñas de aplicación de Google'],
    clave: 'Contraseña de aplicación (16 letras)',
  },
  icloud: {
    pasos: ['Entra en account.apple.com con tu Apple ID.', 'Ve a «Inicio de sesión y seguridad» → «Contraseñas específicas de app» y genera una llamada «Venia».', 'Pégala aquí abajo con tu dirección @icloud.com.'],
    enlace: ['https://account.apple.com', 'Abrir mi cuenta de Apple'],
    clave: 'Contraseña específica de app',
  },
  yahoo: {
    pasos: ['Entra en la seguridad de tu cuenta de Yahoo.', 'Pulsa «Generar contraseña de aplicación», ponle de nombre «Venia» y cópiala.', 'Pégala aquí abajo.'],
    enlace: ['https://login.yahoo.com/myaccount/security', 'Abrir la seguridad de Yahoo'],
    clave: 'Contraseña de aplicación',
  },
  ionos: {
    pasos: ['Usa tu dirección de correo de IONOS y la contraseña de ese buzón (la misma con la que entras al webmail).'],
    clave: 'Contraseña del buzón',
  },
  zoho: {
    pasos: ['Si tienes la verificación en dos pasos, crea una contraseña de aplicación en Zoho (Seguridad → Contraseñas de aplicación).', 'Si no la tienes, usa tu contraseña normal.'],
    enlace: ['https://accounts.zoho.eu/home#security/app_password', 'Abrir contraseñas de aplicación de Zoho'],
    clave: 'Contraseña (o contraseña de aplicación)',
  },
  otro: {
    pasos: ['Pide a tu proveedor de correo (o a quien te lleve la web) los datos del «servidor de salida SMTP»: el servidor, el puerto y si usa SSL.', 'Normalmente el usuario es tu dirección de correo completa.'],
    clave: 'Contraseña',
  },
};
const NOMBRE_PROVEEDOR_CORREO = { gmail: 'Gmail', microsoft: 'Outlook o Microsoft 365', ionos: 'IONOS', icloud: 'iCloud', yahoo: 'Yahoo', zoho: 'Zoho', otro: 'Otro' };

function htmlCorreo(c, cambiando = false) {
  if (c.conectado && !cambiando) {
    return `
      <p class="nota ok">${ico('circle-check', 'sm')}<span>${t('Conectado')}: <strong>${esc(c.email || '')}</strong>${c.proveedor === 'microsoft' ? ' (Microsoft)' : c.smtp ? ` (${esc(c.smtp.host)})` : ''}. ${t('Las minutas y documentos que envíes a tus clientes salen desde esta dirección.')}</span></p>
      ${c.error ? `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${esc(c.error)}</span></p>` : ''}
      <form class="formulario" id="fCorreoAjustes" novalidate>
        <div class="campo"><label for="coNombre">${t('Nombre del remitente')}</label><input id="coNombre" maxlength="120" value="${esc(c.nombre || '')}"><small>${t('Es lo que ve el cliente como «De».')}</small></div>
        <div class="campo full"><label for="coFirma">${t('Firma')}</label><textarea id="coFirma" rows="4" maxlength="2000" placeholder="${t('Ana García · Abogada · Col. n.º 12345\n600 000 000')}">${esc(c.firma || '')}</textarea><small>${t('Se añade al final de cada email.')}</small></div>
        <div class="form-acciones">
          <button type="button" class="btn" id="coPrueba">${ico('send')}${t('Enviarme un email de prueba')}</button>
          <button class="btn primary" type="submit">${t('Guardar')}</button>
        </div>
      </form>
      <div class="acciones cal-acciones">
        <button type="button" class="btn" id="coCambiar">${ico('refresh-cw')}${t('Usar otro correo')}</button>
        <button type="button" class="btn danger" id="coQuitar">${ico('x')}${t('Desconectar')}</button>
      </div>`;
  }
  return `
    <p class="muted" style="margin-top:0">${t('Para enviar minutas, recordatorios y documentos a tus clientes, Venia usa tu propio correo: el cliente los recibe desde tu dirección y las respuestas te llegan a ti. Elige tu proveedor:')}</p>
    <div class="correo-proveedores" role="group" aria-label="${t('Proveedor de correo')}">
      ${['gmail', 'microsoft', 'ionos', 'icloud', 'yahoo', 'zoho', 'otro'].map((k) => `<button type="button" class="correo-prov" data-prov="${k}" aria-pressed="false">${esc(t(NOMBRE_PROVEEDOR_CORREO[k]))}</button>`).join('')}
    </div>
    <div id="correoPaso"></div>
    ${cambiando ? `<p><button type="button" class="btn small" id="coVolver">${t('Cancelar el cambio')}</button></p>` : ''}`;
}

function htmlPasoCorreo(prov, c) {
  if (prov === 'microsoft') {
    return c.microsoftDisponible ? `
      <ol class="correo-pasos">
        <li>${t('Pulsa «Conectar con Microsoft» e inicia sesión con tu cuenta de Outlook, Hotmail o Microsoft 365.')}</li>
        <li>${t('Acepta el permiso para enviar correo. Venia solo envía los emails que tú mandes; no lee tu bandeja.')}</li>
        <li>${t('Si es una cuenta de empresa y te pide la aprobación de un administrador, la tiene que dar quien gestione vuestro Microsoft 365.')}</li>
      </ol>
      <a class="btn primary" href="/api/correo/microsoft/conectar">${ico('log-in')}${t('Conectar con Microsoft')}</a>`
      : `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${t('La conexión con Microsoft todavía no está activada en este servidor. Pide al administrador de Venia que la active.')}</span></p>`;
  }
  const a = AYUDA_CORREO[prov];
  const otro = prov === 'otro';
  return `
    <ol class="correo-pasos">${a.pasos.map((p) => `<li>${esc(t(p))}</li>`).join('')}</ol>
    ${a.enlace ? `<p><a class="btn" href="${a.enlace[0]}" target="_blank" rel="noopener noreferrer">${ico('external-link')}${esc(t(a.enlace[1]))}</a></p>` : ''}
    <form class="formulario" id="fCorreoSmtp" novalidate>
      <div class="campo"><label for="coEmail">${t('Tu dirección de correo')}</label><input id="coEmail" type="email" required autocomplete="email" value="${esc(c.email || '')}" placeholder="tu@despacho.es"></div>
      <div class="campo"><label for="coClave">${esc(t(a.clave))}</label><input id="coClave" type="password" required autocomplete="new-password" spellcheck="false"></div>
      ${otro ? `
      <div class="campo"><label for="coHost">${t('Servidor de salida (SMTP)')}</label><input id="coHost" required placeholder="smtp.midominio.es" autocapitalize="none" spellcheck="false" value="${esc(c.smtp?.host || '')}"></div>
      <div class="campo"><label for="coPuerto">${t('Puerto')}</label><select id="coPuerto"><option value="465">465 (SSL)</option><option value="587">587 (STARTTLS)</option><option value="2525">2525 (STARTTLS)</option><option value="25">25 (STARTTLS)</option></select></div>
      <div class="campo"><label for="coUsuario">${t('Usuario')}</label><input id="coUsuario" autocapitalize="none" spellcheck="false" placeholder="${t('Normalmente, tu dirección')}"></div>` : ''}
      <div class="form-acciones"><button class="btn primary" type="submit">${ico('check')}${t('Conectar y probar')}</button></div>
    </form>`;
}

function prepararCorreo(el, c) {
  const caja = $('#correoCaja', el);
  const pintar = (cambiando = false) => {
    caja.innerHTML = htmlCorreo(c, cambiando);
    prepararCorreoCaja(caja, c, pintar);
  };
  pintar();
}

function prepararCorreoCaja(caja, c, pintar) {
  const recargar = (nuevo) => { Object.assign(c, nuevo); delete S.cache.correoEstado; render({ mantenerScroll: true }); };
  // Asistente: elegir proveedor y conectar
  for (const b of $$('[data-prov]', caja)) {
    b.onclick = () => {
      for (const x of $$('[data-prov]', caja)) x.setAttribute('aria-pressed', String(x === b));
      const prov = b.dataset.prov;
      $('#correoPaso', caja).innerHTML = htmlPasoCorreo(prov, c);
      const f = $('#fCorreoSmtp', caja);
      if (!f) return;
      $('#coEmail', f).focus();
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        if (!f.reportValidity()) return;
        const btn = $('button[type=submit]', f);
        btn.disabled = true;
        btn.innerHTML = `${ico('refresh-cw')}${t('Probando la conexión…')}`;
        try {
          const nuevo = await api('/correo/smtp', {
            method: 'PUT',
            body: {
              proveedor: prov, email: $('#coEmail', f).value, clave: $('#coClave', f).value,
              ...(prov === 'otro' ? { host: $('#coHost', f).value, puerto: Number($('#coPuerto', f).value), usuario: $('#coUsuario', f).value || undefined } : {}),
            },
          });
          toast('Correo conectado. Ya puedes enviar minutas y documentos.');
          recargar(nuevo);
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.innerHTML = `${ico('check')}${t('Conectar y probar')}`;
        }
      };
    };
  }
  const bVolver = $('#coVolver', caja);
  if (bVolver) bVolver.onclick = () => pintar(false);
  // Ya conectado: nombre, firma, prueba, cambiar y desconectar
  const fA = $('#fCorreoAjustes', caja);
  if (!fA) return;
  fA.onsubmit = async (ev) => {
    ev.preventDefault();
    try {
      Object.assign(c, await api('/correo/ajustes', { method: 'PUT', body: { nombre: $('#coNombre', fA).value, firma: $('#coFirma', fA).value } }));
      toast('Guardado');
    } catch (err) { toast(err.message, 'error'); }
  };
  $('#coPrueba', caja).onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      const r = await api('/correo/prueba', { method: 'POST' });
      toast(`Email de prueba enviado a ${r.para}. Revisa tu bandeja de entrada.`);
    } catch (err) { toast(err.message, 'error'); }
    b.disabled = false;
  };
  $('#coCambiar', caja).onclick = () => pintar(true);
  $('#coQuitar', caja).onclick = async () => {
    if (!(await confirmar(t('¿Desconectar tu correo? Venia no podrá enviar minutas ni documentos a tus clientes hasta que lo vuelvas a conectar.')))) return;
    try { recargar(await api('/correo', { method: 'DELETE' })); toast('Correo desconectado'); } catch (err) { toast(err.message, 'error'); }
  };
}

function htmlRecordatorios(c) {
  return `
    ${c.conectado ? '' : `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${t('Primero conecta tu correo (apartado «Correo para enviar a clientes»): los recordatorios salen desde tu dirección.')}</span></p>`}
    <form class="formulario" id="fRecordatorios" novalidate>
      <div class="campo full"><label class="check"><input type="checkbox" id="reActivos" ${c.recordatorios.activos ? 'checked' : ''} ${c.conectado ? '' : 'disabled'}> ${t('Enviar recordatorios de pago automáticos')}</label></div>
      <div class="campo"><label for="reDias">${t('Días después del vencimiento')}</label><input id="reDias" inputmode="numeric" value="${esc(c.recordatorios.dias.join(', '))}" placeholder="3, 15">
        <small>${t('Un recordatorio por cada número. «3, 15» manda uno a los 3 días de vencer y otro a los 15.')}</small></div>
      <div class="form-acciones"><button class="btn primary" type="submit">${t('Guardar recordatorios')}</button></div>
    </form>
    <p class="muted" style="margin-bottom:0">${t('Solo se reclaman minutas emitidas que siguen sin pagar, a clientes con email y sin la casilla «No enviarle recordatorios de pago automáticos». Se envían entre las 9:00 y las 20:00, con la minuta adjunta, y quedan en el historial del cliente. También puedes reclamar a mano con «Reclamar pago» en cada minuta.')}</p>`;
}

// ----- Verificación en dos pasos (Configuración) -----
function htmlDosPasos(e) {
  return e.activo ? `
    <p class="nota ok">${ico('circle-check', 'sm')}<span>${t('Activada: al entrar te pediremos el código de tu app de autenticación.')} ${t('Te quedan')} ${e.codigosRecuperacion} ${t('códigos de recuperación.')}</span></p>
    <div class="acciones cal-acciones">
      <button type="button" class="btn" id="dpRecuperacion">${ico('refresh-cw')}${t('Nuevos códigos de recuperación')}</button>
      <button type="button" class="btn danger" id="dpQuitar">${ico('x')}${t('Desactivar')}</button>
    </div>`
    : `
    <p class="muted" style="margin-top:0">${t('Además de la contraseña, al entrar se pide un código que cambia cada 30 segundos y solo aparece en tu móvil. Aunque alguien sepa tu contraseña, no podrá entrar. Necesitas una app de autenticación gratuita: Google Authenticator, Microsoft Authenticator o similar.')}</p>
    <button type="button" class="btn primary" id="dpActivar">${ico('shield-check')}${t('Activar la verificación en dos pasos')}</button>`;
}

function mostrarCodigosRecuperacion(codigos, alCerrar) {
  const texto = `Códigos de recuperación de Venia (cada uno sirve una sola vez)\r\n\r\n${codigos.join('\r\n')}\r\n`;
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-codigos';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('key-round')}${t('Guarda tus códigos de recuperación')}</h2>
      <p>${t('Si pierdes el móvil, podrás entrar con uno de estos códigos (cada uno sirve una vez). Guárdalos en un sitio seguro: no los volveremos a mostrar.')}</p>
      <ol class="dp-codigos" translate="no">${codigos.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ol>
      <div class="acciones"><button type="button" class="btn" id="dpCopiar">${t('Copiar')}</button><button type="button" class="btn" id="dpDescargar">${ico('download')}${t('Descargar')}</button></div>
      <label class="check"><input type="checkbox" id="dpGuardados"> ${t('Ya los he guardado')}</label>
      <div class="dialogo-acciones"><button type="submit" class="btn primary" disabled>${t('Hecho')}</button></div>
    </form>`;
  document.body.append(dlg);
  $('#dpCopiar', dlg).onclick = async () => { try { await navigator.clipboard.writeText(texto); toast('Códigos copiados'); } catch { toast('No se pudieron copiar', 'error'); } };
  $('#dpDescargar', dlg).onclick = () => descargarBlob(new Blob([texto], { type: 'text/plain;charset=utf-8' }), 'venia-codigos-recuperacion.txt');
  $('#dpGuardados', dlg).onchange = (ev) => { $('button[type=submit]', dlg).disabled = !ev.target.checked; };
  $('form', dlg).onsubmit = (ev) => { ev.preventDefault(); dlg.close(); };
  dlg.addEventListener('cancel', (ev) => { if (!$('#dpGuardados', dlg).checked) ev.preventDefault(); });
  dlg.addEventListener('close', () => { dlg.remove(); alCerrar?.(); });
  dlg.showModal();
}

async function activarDosPasos() {
  let datosQr;
  try { datosQr = await api('/auth/2fa/iniciar', { method: 'POST' }); } catch (err) { return toast(err.message, 'error'); }
  dialogoFormulario({
    titulo: t('Activar la verificación en dos pasos'), icono: 'shield-check', boton: t('Activar'),
    cuerpo: `
      <ol class="dp-pasos">
        <li>${t('Abre tu app de autenticación y añade una cuenta nueva escaneando este código:')}</li>
      </ol>
      <div class="dp-qr">${datosQr.qr}</div>
      <p class="muted dp-secreto">${t('¿No puedes escanearlo? Escribe esta clave en la app:')} <code translate="no">${esc(datosQr.secreto)}</code></p>
      <ol class="dp-pasos" start="2"><li>${t('Escribe el código de 6 cifras que te muestra la app:')}</li></ol>
      <div class="campo"><input id="dpCodigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required class="c2-codigo" aria-label="${t('Código de 6 cifras')}"></div>`,
    alAbrir: (dlg) => $('#dpCodigo', dlg).focus(),
    alEnviar: async (form) => {
      const r = await api('/auth/2fa/activar', { method: 'POST', body: { codigo: $('#dpCodigo', form).value } });
      toast('Verificación en dos pasos activada');
      setTimeout(() => mostrarCodigosRecuperacion(r.codigos, () => render({ mantenerScroll: true })), 50);
    },
  });
}

function prepararDosPasos(el) {
  const b = (id) => $(id, el);
  if (b('#dpActivar')) b('#dpActivar').onclick = activarDosPasos;
  if (b('#dpQuitar')) {
    b('#dpQuitar').onclick = () => dialogoFormulario({
      titulo: t('Desactivar la verificación en dos pasos'), icono: 'shield-check', boton: t('Desactivar'),
      cuerpo: `
        <p>${t('Tu cuenta quedará protegida solo con la contraseña.')}</p>
        <div class="campo"><label for="dqPass">${t('Tu contraseña')}</label><input id="dqPass" type="password" autocomplete="current-password" required></div>
        <div class="campo"><label for="dqCodigo">${t('Código de la app (o de recuperación)')}</label><input id="dqCodigo" autocomplete="one-time-code" required></div>`,
      alEnviar: async (form) => {
        await api('/auth/2fa/desactivar', { method: 'POST', body: { password: $('#dqPass', form).value, codigo: $('#dqCodigo', form).value } });
        toast('Verificación en dos pasos desactivada');
        render({ mantenerScroll: true });
      },
    });
  }
  if (b('#dpRecuperacion')) {
    b('#dpRecuperacion').onclick = () => dialogoFormulario({
      titulo: t('Nuevos códigos de recuperación'), icono: 'key-round', boton: t('Crear códigos nuevos'),
      cuerpo: `
        <p>${t('Los códigos anteriores dejarán de valer.')}</p>
        <div class="campo"><label for="drCodigo">${t('Código de 6 cifras de tu app')}</label><input id="drCodigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>`,
      alEnviar: async (form) => {
        const r = await api('/auth/2fa/recuperacion', { method: 'POST', body: { codigo: $('#drCodigo', form).value } });
        setTimeout(() => mostrarCodigosRecuperacion(r.codigos, () => render({ mantenerScroll: true })), 50);
      },
    });
  }
  // Exportar todos los datos
  if (b('#exDescargar')) {
    b('#exDescargar').onclick = () => dialogoFormulario({
      titulo: t('Exportar todos mis datos'), icono: 'archive', boton: t('Descargar ZIP'),
      cuerpo: `
        <p>${t('Por seguridad, escribe tu contraseña. La descarga puede tardar si tienes muchos documentos.')}</p>
        <div class="campo"><label for="exPass">${t('Tu contraseña')}</label><input id="exPass" type="password" autocomplete="current-password" required></div>`,
      alEnviar: async (form) => {
        const r = await api('/exportar', { method: 'POST', body: { password: $('#exPass', form).value } });
        descargar(r.url);
        toast('Preparando la descarga…');
      },
    });
  }
}

// Apartados plegables de Configuración (cerrados de entrada)
const CONFIG_ABIERTAS = new Set();
const plegable = (id, titulo, icon, pista, contenido) => `
  <details class="plegable" id="${id}" ${CONFIG_ABIERTAS.has(id) ? 'open' : ''}>
    <summary>
      <span class="plegable-icono">${ico(icon)}</span>
      <span class="plegable-titulo"><strong>${titulo}</strong><small>${esc(pista)}</small></span>
      ${ico('chevron-right', 'sm plegable-flecha')}
    </summary>
    <div class="plegable-cuerpo">${contenido}</div>
  </details>`;

function resumenSoporte() {
  const e = S.soporteEstado || { pendientes: [], activos: [] };
  if (e.pendientes.length) return 'Tienes una solicitud por responder';
  if (e.activos.length) return `${e.activos[0].admin_nombre || 'Un administrador'} tiene acceso hasta las ${horaMs(e.activos[0].hasta)}`;
  return 'Nadie tiene acceso a tu cuenta';
}

async function vistaPerfil(el, q = {}) {
  const [u, estado, ol, fc, correo, dosPasos] = await Promise.all([api('/auth/me'), api('/avisos/estado'), api('/outlook'), api('/festivos/config'), api('/correo'), api('/auth/2fa')]);
  S.user = u;
  // El pie del menú (primeros pasos) usa este mismo estado del correo
  S.cache.correoEstado = Promise.resolve(correo);
  pintarPieNav();
  // Vuelta de «Conectar con Microsoft»
  if (q.correo) {
    CONFIG_ABIERTAS.add('correo');
    const msg = { ok: ['Correo de Microsoft conectado. Ya puedes enviar minutas y documentos.', ''], cancelado: ['No se ha conectado: se canceló el inicio de sesión con Microsoft.', 'error'], caducado: ['La conexión ha tardado demasiado. Vuelve a pulsar «Conectar con Microsoft».', 'error'], error: ['Microsoft no ha permitido la conexión. Si es una cuenta de empresa, puede que un administrador tenga que aprobarla.', 'error'] }[q.correo];
    if (msg) toast(msg[0], msg[1]);
    history.replaceState(null, '', '#/perfil?seccion=correo');
  }
  const { profileFields, avisosFields } = S.schema;
  // Todo plegado; cada apartado se abre al pulsarlo. Un enlace con ?seccion= abre el suyo.
  if (q.seccion) CONFIG_ABIERTAS.add(q.seccion === 'outlook' ? 'calendario' : q.seccion);
  // Recién registrado: los datos del despacho hacen falta para facturar, así que se abren solos
  if (!u.nif && !u.despacho) CONFIG_ABIERTAS.add('despacho');
  const nOcultos = ocultos().size;
  const regionFest = fc.regiones.find((r) => r.codigo === fc.region)?.nombre;
  const resumenFestivos = fc.pais
    ? [fc.paises.find((p) => p.codigo === fc.pais)?.nombre || fc.pais, regionFest || 'solo nacionales',
      fc.locales.length ? `${fc.locales.length} local${fc.locales.length === 1 ? '' : 'es'}` : ''].filter(Boolean).join(' · ')
    : 'Sin festivos';
  el.innerHTML = `
    <div class="page-head"><h1>${ico('settings')}Configuración</h1><button type="button" class="btn" id="bTutorial">${ico('graduation-cap')}Ver el tutorial</button></div>
    <div class="config-lista">
    ${plegable('despacho', 'Datos del despacho', 'building-2', u.despacho || u.nombre || 'Sin completar', `
      <p class="muted">Aparecen en las minutas y en las plantillas. Email de acceso: <strong>${esc(u.email)}</strong></p>
      <div class="logo-despacho">
        <div class="logo-vista">${u.logo_v ? `<img src="/api/auth/logo?v=${u.logo_v}" alt="${esc(t('Logo del despacho'))}">` : `<span>${ico('image')}<small>Sin logo</small></span>`}</div>
        <div class="logo-texto">
          <strong>Logo</strong>
          <small>Sale arriba en tus minutas y en las plantillas con membrete. Mejor en PNG con el fondo transparente.</small>
          <div class="acciones">
            <button type="button" class="btn small" id="bLogo">${ico('upload', 'sm')}${u.logo_v ? 'Cambiar logo' : 'Subir logo'}</button>
            ${u.logo_v ? `<button type="button" class="btn small danger" id="bQuitarLogo">${ico('trash-2', 'sm')}Quitar</button>` : ''}
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden id="iLogo">
          </div>
        </div>
      </div>
      <form class="formulario" id="fPerfil" novalidate>
        ${profileFields.filter((f) => !(f.name === 'tarifa_hora' && PROXIMAMENTE.has('horas'))).map((f) => campoHTML(f, u[f.name], {})).join('')}
        <div class="form-acciones"><button class="btn primary" type="submit">Guardar datos</button></div>
      </form>`)}
    ${u.equipo ? plegable('equipo', 'Tu despacho', 'users', `${u.equipo.nombre} · ${u.equipo.rol === 'jefe' ? 'eres el jefe' : 'trabajador'}`, u.equipo.rol === 'jefe'
      ? `<p style="margin-top:0">Eres el jefe de <strong>${esc(u.equipo.nombre)}</strong>. En «Mi despacho» ves el resumen de todos sus abogados, haces consultas y puedes invitar a tu equipo. Los datos de cada uno se ven en solo lectura.</p><a class="btn" href="#/despacho">${ico('building-2', 'sm')}Ir a Mi despacho</a>`
      : `<p style="margin-top:0">Formas parte de <strong>${esc(u.equipo.nombre)}</strong>. ${u.equipo.jefes.length ? `${esc(u.equipo.jefes.join(', '))} (${u.equipo.jefes.length === 1 ? 'jefe' : 'jefes'} del despacho) puede${u.equipo.jefes.length === 1 ? '' : 'n'}` : 'El jefe del despacho puede'} ver tus datos (clientes, asuntos, agenda, horas, minutas y documentos) en solo lectura: no puede cambiar nada.</p><p class="muted" style="margin:0">Si crees que no deberías estar en este despacho, habla con el administrador de Venia.</p>`) : ''}
    ${plegable('apartados', 'Apartados visibles', 'layout-dashboard', nOcultos ? `${nOcultos} oculto${nOcultos === 1 ? '' : 's'}` : 'Todo visible', htmlApartados())}
    ${plegable('avisos', 'Avisos por email', 'mail', u.avisos_activos ? `Activados · cada día a las ${u.avisos_hora || '08:00'}` : 'Desactivados', `
      ${estado.smtp ? '' : `<p class="aviso">${ico('triangle-alert', 'sm')}<span>El servidor de correo todavía no está configurado (datos SMTP en el archivo <code>.env</code>). Puedes dejar aquí tus preferencias y se aplicarán cuando esté listo.</span></p>`}
      <form class="formulario" id="fAvisos" novalidate>
        ${avisosFields.map((f) => campoHTML(f, u[f.name] ?? f.default, {})).join('')}
        <div class="form-acciones">
          <button type="button" class="btn" id="bPrueba" ${estado.smtp ? '' : 'disabled'}>Enviar aviso de prueba</button>
          <button class="btn primary" type="submit">Guardar avisos</button>
        </div>
      </form>
      <p class="muted" style="margin-bottom:0">El resumen incluye plazos próximos o vencidos, juicios de la semana, citas de hoy y mañana, documentos que caducan en 30 días y minutas vencidas. Solo se envía si hay algo pendiente.</p>`)}
    ${plegable('correo', 'Correo para enviar a clientes', 'send', correo.conectado ? `${correo.email}${correo.error ? ' · con errores' : ''}` : 'Sin conectar', '<div id="correoCaja"></div>')}
    ${moduloVisible('facturas') ? plegable('recordatorios', 'Recordatorios de pago', 'mail', correo.recordatorios.activos && correo.conectado ? `Automáticos · a los ${correo.recordatorios.dias.join(' y ')} días` : 'Solo a mano', htmlRecordatorios(correo)) : ''}
    ${plegable('calendario', 'Calendario de Outlook o Google', 'calendar-days', ol.conectado ? `${nombreCal(ol)} conectado${ol.error ? ' · con errores' : ''}` : 'Sin conectar', `
      <div id="olEstado">${htmlEstadoCalendario(ol)}</div>
      ${ol.conectado ? `
        <div class="acciones cal-acciones">
          <button type="button" class="btn" id="olSync">${ico('refresh-cw')}Actualizar ahora</button>
          <button type="button" class="btn danger" id="olQuitar">${ico('x')}Desconectar</button>
        </div>
        <p class="muted">Para cambiar el enlace o pasar a otro calendario, elige el proveedor:</p>` : ''}
      ${conectorCalendario(ol)}`)}
    ${plegable('festivos', 'Festivos de la agenda', 'party-popper', resumenFestivos, htmlFestivosConfig(fc))}
    ${plegable('sesion', 'Cierre de sesión por inactividad', 'clock', `Tras ${({ 15: '15 minutos', 30: '30 minutos', 60: '1 hora', 120: '2 horas', 240: '4 horas', 480: '8 horas' })[u.preferencias?.inactividad || 30]} sin uso`, `
      <p class="muted" style="margin-top:0">Por seguridad, si no usas Venia durante este tiempo se cierra la sesión en este dispositivo. Un minuto antes te avisamos para que puedas seguir conectado.</p>
      <div class="campo" style="max-width:18rem"><label for="inMinutos">Cerrar la sesión tras</label><select id="inMinutos">${[[15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [120, '2 horas'], [240, '4 horas'], [480, '8 horas']].map(([m, txt]) => `<option value="${m}" ${m === (u.preferencias?.inactividad || 30) ? 'selected' : ''}>${txt} ${'sin uso'}</option>`).join('')}</select></div>`)}
    ${plegable('dospasos', 'Verificación en dos pasos', 'shield-check', dosPasos.activo ? 'Activada' : 'Desactivada', htmlDosPasos(dosPasos))}
    ${plegable('exportar', 'Exportar mis datos', 'archive', 'Todo en un ZIP: datos y documentos', `
      <p class="muted" style="margin-top:0">Descarga una copia de todo lo tuyo: clientes, asuntos, agenda, minutas y demás (en Excel y en JSON), todos los documentos de cada cliente y tus plantillas. Sirve como copia de seguridad o para llevarte tus datos a otro programa.</p>
      <button type="button" class="btn" id="exDescargar">${ico('download')}Descargar todo (ZIP)</button>`)}
    ${plegable('soporte', 'Acceso de soporte', 'headset', resumenSoporte(), `
      <p class="muted" style="margin-top:0">Un administrador de Venia solo puede entrar en tu cuenta si tú lo apruebas, durante el tiempo que elijas. Todo lo que haga queda registrado.</p>
      <a class="btn" href="#/soporte">${ico('history', 'sm')}Ver solicitudes e historial</a>`)}
    </div>`;
  // Recuerda qué apartados están abiertos para que guardar (que repinta la vista) no los cierre
  for (const d of $$('details.plegable', el)) d.addEventListener('toggle', () => (d.open ? CONFIG_ABIERTAS.add(d.id) : CONFIG_ABIERTAS.delete(d.id)));

  const guardarPerfil = (form, campos, msg) => async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    try {
      S.user = await api('/auth/me', { method: 'PUT', body: leerFormulario(form, campos) });
      pintarUsuario();
      pintarPieNav();
      toast(msg);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const fPerfil = $('#fPerfil', el);
  const fAvisos = $('#fAvisos', el);
  fPerfil.onsubmit = guardarPerfil(fPerfil, profileFields.filter((f) => !(f.name === 'tarifa_hora' && PROXIMAMENTE.has('horas'))), 'Datos del despacho guardados');
  // Logo: se reduce en el navegador (máx. 1200 px de ancho) y se guarda en PNG (o JPG si pesa mucho)
  $('#bLogo', el).onclick = () => $('#iLogo', el).click();
  $('#iLogo', el).onchange = async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      const k = Math.min(1, 1200 / bmp.width, 600 / bmp.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k));
      c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      let imagen = c.toDataURL('image/png');
      if (imagen.length > 1.3e6) {
        const j = document.createElement('canvas');
        j.width = c.width; j.height = c.height;
        const g = j.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, j.width, j.height); g.drawImage(c, 0, 0);
        imagen = j.toDataURL('image/jpeg', 0.9);
      }
      S.user = await api('/auth/logo', { method: 'PUT', body: { imagen } });
      toast('Logo guardado');
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message || 'No se pudo leer la imagen', 'error');
    }
  };
  const bQuitarLogo = $('#bQuitarLogo', el);
  if (bQuitarLogo) bQuitarLogo.onclick = async () => {
    if (!(await confirmar(t('¿Quitar el logo? Tus minutas y plantillas saldrán con tu nombre en su lugar.'), { boton: t('Quitar'), peligro: true }))) return;
    try {
      S.user = await api('/auth/logo', { method: 'DELETE' });
      toast('Logo quitado');
      render({ mantenerScroll: true });
    } catch (err) { toast(err.message, 'error'); }
  };
  fAvisos.onsubmit = guardarPerfil(fAvisos, avisosFields, 'Preferencias de avisos guardadas');
  $('#bPrueba', el).onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    try {
      const r = await api('/avisos/prueba', { method: 'POST' });
      toast(`Email enviado a ${r.para} (${r.total} aviso${r.total === 1 ? '' : 's'})`);
    } catch (err) {
      toast(err.message, 'error');
    }
    b.disabled = false;
  };
  prepararApartados(el);
  if (q.seccion === 'apartados') setTimeout(() => document.getElementById('apartados')?.scrollIntoView({ block: 'start' }), 0);
  // Calendario de Outlook o Google
  prepararConector($('#calendario', el));
  const origen = nombreCal(ol);
  const accionCal = async (boton, texto, peticion, mensaje) => {
    const antes = boton.innerHTML;
    boton.disabled = true;
    boton.classList.add('girando');
    boton.innerHTML = `${ico('refresh-cw')}${texto}`;
    try {
      const r = await peticion();
      delete S.cache.calendario;
      toast(mensaje(r));
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
      boton.disabled = false;
      boton.classList.remove('girando');
      boton.innerHTML = antes;
    }
  };
  const olSync = $('#olSync', el);
  if (olSync) {
    olSync.onclick = () => accionCal(olSync, 'Actualizando…', () => api('/outlook/sincronizar', { method: 'POST' }),
      (r) => `${origen} sincronizado: ${r.total} cita${r.total === 1 ? '' : 's'}`);
  }
  const olQuitar = $('#olQuitar', el);
  if (olQuitar) {
    olQuitar.onclick = async () => {
      if (!(await confirmar(t(`¿Desconectar tu calendario de ${origen}? Sus citas dejarán de verse en el ERP (en ${origen} no se borra nada).`)))) return;
      accionCal(olQuitar, 'Desconectando…', () => api('/outlook', { method: 'DELETE' }), () => `Calendario de ${origen} desconectado`);
    };
  }
  if (q.seccion === 'calendario' || q.seccion === 'outlook') setTimeout(() => document.getElementById('calendario')?.scrollIntoView({ block: 'start' }), 0);
  prepararFestivos($('#festivos', el));
  if (q.seccion === 'festivos') setTimeout(() => document.getElementById('festivos')?.scrollIntoView({ block: 'start' }), 0);
  $('#bTutorial', el).onclick = () => iniciarTutorial();
  $('#inMinutos', el).onchange = async (ev) => {
    try {
      S.user = await api('/auth/preferencias', { method: 'PUT', body: { inactividad: Number(ev.target.value) } });
      marcarActividad(true);
      toast('Guardado');
      render({ mantenerScroll: true });
    } catch (err) { toast(err.message, 'error'); }
  };
  prepararDosPasos(el);
  // Correo propio y recordatorios de pago
  prepararCorreo(el, correo);
  const fRec = $('#fRecordatorios', el);
  if (fRec) {
    fRec.onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        await api('/correo/ajustes', { method: 'PUT', body: { recordatorios_activos: $('#reActivos', fRec).checked, recordatorios_dias: $('#reDias', fRec).value } });
        toast('Recordatorios guardados');
        render({ mantenerScroll: true });
      } catch (err) { toast(err.message, 'error'); }
    };
  }
  if (q.seccion === 'correo' || q.seccion === 'recordatorios') setTimeout(() => document.getElementById(q.seccion)?.scrollIntoView({ block: 'start' }), 0);

}

// ===================== Emails a clientes =====================
// Salen del correo del propio abogado (Configuración → Correo). tipo: 'documentos' | 'factura' | 'recordatorio'.
const LIMITE_ADJUNTOS = { smtp: 18, microsoft: 30 }; // MB, igual que en server/correo.js

async function dialogoEmail({ tipo, clienteId, expedienteId = null, facturaId, documentos = [], alTerminar }) {
  let correo;
  let b;
  let D;
  try {
    const p = new URLSearchParams({ tipo });
    if (clienteId) p.set('cliente_id', clienteId);
    if (facturaId) p.set('factura_id', facturaId);
    [correo, b, D] = await Promise.all([api('/correo'), api(`/correo/borrador?${p}`), datos()]);
  } catch (err) {
    return toast(err.message, 'error');
  }
  if (!correo.conectado) {
    if (await confirmar(t('Para enviar emails a tus clientes, primero conecta tu correo: saldrán desde tu dirección.'), { boton: t('Conectar mi correo') })) go('#/perfil?seccion=correo');
    return;
  }
  const cliente = D.clientes.find((c) => c.id === Number(b.cliente_id));
  const factura = facturaId ? D.facturas.find((f) => f.id === Number(facturaId)) : null;
  // Desde un asunto se ven sus documentos (y se puede pasar a todos los del cliente)
  const exp = tipo === 'documentos' && expedienteId ? D.expedientes.find((x) => x.id === Number(expedienteId) && x.cliente_id === cliente?.id) : null;
  const elegidos = new Set(documentos.map(Number));
  const docs = tipo === 'documentos'
    ? D.documentos.filter((d) => (cliente && d.cliente_id === cliente.id) || elegidos.has(d.id)).sort((a, x) => String(x.created_at || '').localeCompare(String(a.created_at || '')))
    : [];
  const limite = LIMITE_ADJUNTOS[correo.proveedor] || 18;
  const titulo = tipo === 'factura' ? `Enviar minuta ${factura?.numero || ''}` : tipo === 'recordatorio' ? `Reclamar pago de la minuta ${factura?.numero || ''}` : `Enviar email a ${cliente?.nombre || 'cliente'}`;
  const filaDoc = (d) => {
    const asunto = d.expediente_id ? D.expedientes.find((x) => x.id === d.expediente_id)?.numero : '';
    return `<label class="em-doc" data-nombre="${esc(norm(d.nombre))}" data-asunto="${d.expediente_id || ''}">
      <input type="checkbox" value="${d.id}" data-tam="${d.url && !d.archivo ? 0 : Number(d.tamano) || 0}" ${elegidos.has(d.id) ? 'checked' : ''}>
      <span class="em-doc-nombre">${esc(d.nombre)}</span>
      <span class="em-doc-meta">${asunto ? `<span class="badge">${esc(asunto)}</span>` : ''}${d.url && !d.archivo ? `<span class="muted">${t('enlace')}</span>` : `<span class="muted">${esc(fTam(d.tamano))}</span>`}</span>
    </label>`;
  };
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-email';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico(tipo === 'recordatorio' ? 'mail' : 'send')}${esc(titulo)}</h2>
      <p class="muted em-de">${t('Desde')} <strong>${esc(correo.nombre || '')}</strong> &lt;${esc(correo.email || '')}&gt;</p>
      ${correo.error ? `<p class="aviso">${ico('triangle-alert', 'sm')}<span>${esc(correo.error)}</span></p>` : ''}
      <div class="campo"><label for="emPara">Para</label><input id="emPara" type="text" inputmode="email" autocomplete="off" spellcheck="false" required value="${esc(b.para || '')}" placeholder="email@cliente.es">
        ${b.para ? '' : `<small>${t('Este cliente no tiene email en su ficha. Escríbelo aquí.')}</small>`}</div>
      <details class="em-cc"><summary>${t('Añadir copia (CC)')}</summary><div class="campo"><label for="emCc">CC</label><input id="emCc" type="text" inputmode="email" autocomplete="off" spellcheck="false" placeholder="otro@email.es, …"></div></details>
      <div class="campo"><label for="emAsunto">Asunto</label><input id="emAsunto" required maxlength="300" value="${esc(b.asunto)}"></div>
      <div class="campo"><label for="emMensaje">Mensaje</label><textarea id="emMensaje" rows="9" required>${esc(b.mensaje)}</textarea>
        <small>${correo.firma ? t('Al final se añade tu firma.') : `${t('Puedes añadir una firma en')} <a href="#/perfil?seccion=correo">${t('Configuración → Correo')}</a>.`}</small></div>
      ${factura ? `<div class="em-adjunto">${ico('file-text', 'sm')}<span>Minuta ${esc(String(factura.numero || factura.id).replace(/[\\/:*?"<>|]/g, '-'))}.pdf</span><a href="/api/facturas/${factura.id}/pdf" target="_blank" rel="noopener">${t('Ver')}</a></div>` : ''}
      ${tipo === 'documentos' ? `
      <fieldset class="em-docs">
        <legend>${t('Adjuntar documentos')}</legend>
        ${exp ? `<div class="segmentado em-ambito" role="group" aria-label="${t('Qué documentos ver')}">
          <button type="button" class="seg-opcion" data-ambito="asunto" aria-pressed="true">${ico('folder-open', 'sm')}${t('Del asunto')} ${esc(exp.numero || '')}</button>
          <button type="button" class="seg-opcion" data-ambito="cliente" aria-pressed="false">${ico('user', 'sm')}${t('Todos del cliente')}</button>
        </div>` : ''}
        ${docs.length > 8 ? `<input type="search" class="em-filtro" placeholder="${t('Buscar documento…')}" aria-label="${t('Buscar documento')}">` : ''}
        <div class="em-lista">${docs.map(filaDoc).join('')}</div>
        <p class="muted em-vacio" hidden></p>
        <div class="em-docs-pie">
          ${cliente ? `<label class="btn small em-subir">${ico('upload', 'sm')}<span>${t('Añadir desde el ordenador')}</span><input type="file" multiple accept="${ACCEPT}" hidden data-em-subir></label>` : ''}
          <small class="em-total" aria-live="polite"></small>
        </div>
        ${cliente ? `<small class="muted">${exp ? t('Lo que añadas se guarda también en la documentación del cliente y de este asunto.') : t('Lo que añadas se guarda también en la documentación del cliente.')}</small>` : ''}
      </fieldset>` : ''}
      <label class="check"><input type="checkbox" id="emCopia"> ${t('Enviarme una copia')}</label>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>Cancelar</button>
        <button type="submit" class="btn primary">${ico('send')}${t('Enviar')}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  const total = () => {
    const marcados = $$('.em-lista input:checked', dlg);
    const mb = marcados.reduce((n, i) => n + Number(i.dataset.tam), 0) / 1048576;
    const el = $('.em-total', dlg);
    if (!el) return mb;
    el.textContent = marcados.length ? `${marcados.length} ${marcados.length === 1 ? t('adjunto') : t('adjuntos')} · ${mb.toFixed(1)} MB ${t('de')} ${limite} MB` : '';
    el.classList.toggle('error-texto', mb > limite);
    return mb;
  };
  dlg.addEventListener('change', total);
  total();
  // Qué documentos se ven: los del asunto o todos los del cliente, y la búsqueda. Los marcados se ven siempre.
  let ambito = exp ? 'asunto' : 'cliente';
  const filtrar = () => {
    const filtro = $('.em-filtro', dlg);
    const q = norm(filtro?.value || '');
    let visibles = 0;
    for (const l of $$('.em-doc', dlg)) {
      const enAmbito = ambito === 'cliente' || l.dataset.asunto === String(exp.id);
      l.hidden = !$('input', l).checked && (!enAmbito || (!!q && !l.dataset.nombre.includes(q)));
      if (!l.hidden) visibles++;
    }
    const vacio = $('.em-vacio', dlg);
    if (!vacio) return;
    vacio.hidden = visibles > 0;
    vacio.textContent = q ? t('Ningún documento coincide con la búsqueda.') : ambito === 'asunto' ? t('Este asunto todavía no tiene documentos.') : t('Este cliente todavía no tiene documentos.');
  };
  filtrar();
  const filtro = $('.em-filtro', dlg);
  if (filtro) filtro.oninput = filtrar;
  for (const bA of $$('[data-ambito]', dlg)) {
    bA.onclick = () => {
      ambito = bA.dataset.ambito;
      for (const x of $$('[data-ambito]', dlg)) x.setAttribute('aria-pressed', String(x === bA));
      filtrar();
    };
  }
  // Añadir archivos del ordenador: se guardan en su documentación (y en el asunto) y quedan marcados
  let subidos = 0;
  const subir = $('[data-em-subir]', dlg);
  if (subir) {
    subir.onchange = async () => {
      const archivos = [...subir.files];
      subir.value = '';
      if (!archivos.length) return;
      const etiqueta = subir.closest('label');
      const texto = $('span', etiqueta);
      const enviar = $('button[type=submit]', dlg);
      etiqueta.classList.add('ocupado');
      enviar.disabled = true;
      for (const [i, a] of archivos.entries()) {
        texto.textContent = archivos.length > 1 ? `${t('Subiendo')} ${i + 1}/${archivos.length}…` : t('Subiendo…');
        const fd = new FormData();
        fd.append('nombre_original', a.name);
        fd.append('nombre', a.name.replace(/\.[^.]+$/, '') || a.name);
        fd.append('cliente_id', String(cliente.id));
        if (exp) fd.append('expediente_id', String(exp.id));
        try {
          const archivo = await comprimirImagen(a);
          fd.append('archivo', archivo, a.name);
          const d = await api('/documentos', { method: 'POST', form: fd });
          elegidos.add(d.id);
          $('.em-lista', dlg).insertAdjacentHTML('afterbegin', filaDoc(d));
          subidos++;
        } catch (err) {
          toast(`${a.name}: ${err.message}`, 'error');
        }
      }
      invalidar('documentos');
      etiqueta.classList.remove('ocupado');
      texto.textContent = t('Añadir desde el ordenador');
      enviar.disabled = false;
      total();
      filtrar();
    };
  }
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => {
    dlg.remove();
    // Lo subido ya está en su documentación: la ficha lo muestra (se envíe o no el email)
    if (subidos) render({ mantenerScroll: true });
  });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    if (total() > limite) return toast(t(`Los adjuntos pasan de ${limite} MB. Quita alguno o envíalos en dos emails.`), 'error');
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    btn.innerHTML = `${ico('send')}${t('Enviando…')}`;
    try {
      const r = await api('/correo/enviar', {
        method: 'POST',
        body: {
          tipo, factura_id: facturaId || null, cliente_id: b.cliente_id, expediente_id: b.expediente_id ?? expedienteId,
          para: $('#emPara', dlg).value, cc: $('#emCc', dlg).value, asunto: $('#emAsunto', dlg).value, mensaje: $('#emMensaje', dlg).value,
          documentos: $$('.em-lista input:checked', dlg).map((i) => Number(i.value)), copia: $('#emCopia', dlg).checked,
        },
      });
      dlg.close();
      toast(`Email enviado a ${r.para.join(', ')}`);
      alTerminar?.();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = `${ico('send')}${t('Enviar')}`;
    }
  };
  dlg.showModal();
  $(b.para ? '#emMensaje' : '#emPara', dlg).focus();
}

// ----- Firma electrónica (server/firmas.js) -----
const fechaMsCorta = (ms) => fFecha(new Date(ms).toISOString().slice(0, 10));
async function pintarFirmasDoc(caja, docId) {
  if (!caja) return;
  let lista = [];
  try { lista = await api(`/documentos/${docId}/firmas`); } catch { return; }
  if (!lista.length) return;
  caja.innerHTML = seccion('Firma', `<div class="fd-lista">${lista.map((f) => {
    const estado = f.estado === 'firmada' ? ['ok', 'Firmado'] : f.estado === 'anulada' ? ['', 'Anulada'] : f.vigente ? ['warn', 'Pendiente'] : ['', 'Caducada'];
    return `<div class="fd-fila"><span class="badge ${estado[0]}">${t(estado[1])}</span>
      <span class="fd-texto">${esc(f.nombre)} &lt;${esc(f.email)}&gt; · ${f.estado === 'firmada' ? `${t('firmó el')} ${esc(fFechaHora(new Date(f.firmada).toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T')))}` : `${t('pedida el')} ${esc(fFecha(f.creada))}${f.vigente ? ` · ${t('vale hasta el')} ${fechaMsCorta(f.caduca)}` : ''}`}</span>
      ${f.documento_firmado_id ? `<a class="btn small" href="#/e/documentos/${f.documento_firmado_id}">${ico('file-text', 'sm')}${t('Ver el firmado')}</a>` : ''}
      ${f.vigente ? `<button type="button" class="btn small" data-anular-firma="${f.id}">${t('Anular')}</button>` : ''}</div>`;
  }).join('')}</div>`, { icon: 'signature' });
  for (const b of $$('[data-anular-firma]', caja)) {
    b.onclick = async () => {
      if (!(await confirmar(t('¿Anular esta petición de firma? El enlace dejará de servir.')))) return;
      try { await api(`/firmas/${b.dataset.anularFirma}`, { method: 'DELETE' }); toast('Petición de firma anulada'); pintarFirmasDoc(caja, docId); } catch (err) { toast(err.message, 'error'); }
    };
  }
}

async function dialogoPedirFirma(doc, cliente, alTerminar) {
  let correo = { conectado: false };
  try { correo = await api('/correo'); } catch { /* sin correo: solo enlace */ }
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-pedir';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('signature')}${t('Pedir firma de')} «${esc(doc.nombre)}»</h2>
      <div class="pd-paso1">
        <p class="muted" style="margin:0">${t('Quien firma recibe un enlace, lee el documento, confirma su email con un código y firma con el dedo o el ratón. El documento firmado, con su hoja de pruebas, se guarda en la documentación del cliente.')}</p>
        <div class="pd-fila">
          <div class="campo"><label for="pfNombre">${t('Nombre de quien firma')}</label><input id="pfNombre" required maxlength="150" value="${esc(cliente?.nombre || '')}"></div>
          <div class="campo"><label for="pfEmail">Email</label><input id="pfEmail" type="email" required value="${esc(cliente?.email || '')}"></div>
        </div>
        <div class="campo"><label for="pfMensaje">${t('Mensaje (opcional)')}</label><textarea id="pfMensaje" rows="2" maxlength="1000" placeholder="${t('Te envío la hoja de encargo para que la firmes.')}"></textarea></div>
        <div class="pd-fila">
          <div class="campo"><label for="pfDias">${t('El enlace vale')}</label><select id="pfDias">${[[7, '1 semana'], [15, '15 días'], [30, '30 días']].map(([d, x]) => `<option value="${d}" ${d === 15 ? 'selected' : ''}>${t(x)}</option>`).join('')}</select></div>
        </div>
        <label class="check"><input type="checkbox" id="pfEnviar" ${correo.conectado ? 'checked' : 'disabled'}> ${t('Enviárselo por email desde mi correo')}</label>
        ${correo.conectado ? '' : `<p class="muted" style="margin:0">${t('Para enviarlo por email desde Venia, conecta tu correo en')} <a href="#/perfil?seccion=correo">${t('Configuración → Correo')}</a>. ${t('Mientras, copia el enlace y mándalo por WhatsApp o como prefieras.')}</p>`}
      </div>
      <div class="pd-paso2" hidden></div>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>${t('Cerrar')}</button>
        <button type="submit" class="btn primary" id="pfCrear">${ico('signature')}${t('Pedir firma')}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  let creada = false;
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => { dlg.remove(); if (creada) alTerminar?.(); });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!form.reportValidity()) return;
    const btn = $('#pfCrear', dlg);
    btn.disabled = true;
    btn.innerHTML = `${ico('signature')}${t('Preparando…')}`;
    let f;
    try {
      f = await api(`/documentos/${doc.id}/firma`, { method: 'POST', body: { nombre: $('#pfNombre', dlg).value, email: $('#pfEmail', dlg).value, mensaje: $('#pfMensaje', dlg).value, dias: Number($('#pfDias', dlg).value), enviar: $('#pfEnviar', dlg).checked } });
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.innerHTML = `${ico('signature')}${t('Pedir firma')}`;
      return;
    }
    creada = true;
    const pila = String(f.nombre).trim().split(/\s+/)[0];
    // Mensaje para quien firma: siempre en español
    const texto = `Hola, ${pila}:\n\nTe envío el documento «${doc.nombre}» para que lo firmes. Puedes leerlo y firmarlo desde el móvil en este enlace:\n${f.url}\n\nEl enlace vale hasta el ${fechaMsCorta(f.caduca)}.\n\nUn saludo,`;
    const tel = String(cliente?.telefono || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');
    const telWa = /^[6789]\d{8}$/.test(tel) ? `34${tel}` : tel;
    $('.pd-paso1', dlg).hidden = true;
    btn.hidden = true;
    const paso2 = $('.pd-paso2', dlg);
    paso2.hidden = false;
    paso2.innerHTML = `
      <p class="nota ok">${ico('circle-check', 'sm')}<span>${f.enviado ? `${t('Enviado a')} ${esc(f.email)}. ${t('Te avisaremos cuando firme.')}` : t('Petición creada. Manda el enlace a quien firma:')}</span></p>
      <div class="pd-url"><input id="pfUrl" readonly value="${esc(f.url)}" aria-label="${t('Enlace para firmar')}"><button type="button" class="btn" id="pfCopiar">${t('Copiar')}</button></div>
      <div class="pd-botones"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/${telWa && telWa.length >= 9 ? telWa : ''}?text=${encodeURIComponent(texto)}">${ico('message-circle')}WhatsApp</a></div>`;
    $('#pfCopiar', dlg).onclick = async () => { try { await navigator.clipboard.writeText(f.url); } catch { $('#pfUrl', dlg).select(); document.execCommand('copy'); } toast('Enlace copiado'); };
  };
  dlg.showModal();
}

// Enlace para que el cliente suba documentos sin cuenta (server/enlaces.js)
async function dialogoPedirDocumentos(cliente, expedienteId = null) {
  let D;
  let correo;
  let enlaces;
  try {
    [D, correo, enlaces] = await Promise.all([datos(), api('/correo'), api(`/clientes/${cliente.id}/enlaces-subida`)]);
  } catch (err) {
    return toast(err.message, 'error');
  }
  const pila = String(cliente.nombre || '').trim().split(/\s+/)[0];
  const exps = D.expedientes.filter((x) => x.cliente_id === cliente.id && !['Cerrado', 'Archivado'].includes(x.estado));
  const fechaMs = (ms) => fFecha(new Date(ms).toISOString().slice(0, 10));
  const htmlEnlaces = () => {
    const vigentes = enlaces.filter((e) => e.vigente);
    if (!vigentes.length) return '';
    return `<div class="pd-anteriores"><strong>${t('Enlaces activos')}</strong>${vigentes.map((e) => `
      <div class="pd-enlace"><span>${e.mensaje ? `«${esc(e.mensaje.slice(0, 60))}${e.mensaje.length > 60 ? '…' : ''}» · ` : ''}${t('hasta el')} ${fechaMs(e.caduca)} · ${e.subidos} ${e.subidos === 1 ? t('archivo recibido') : t('archivos recibidos')}</span>
        <button type="button" class="btn small" data-anular="${e.id}">${t('Anular')}</button></div>`).join('')}</div>`;
  };
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-pedir';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('upload')}${t('Pedir documentos a')} ${esc(cliente.nombre)}</h2>
      <div class="pd-paso1">
        <p class="muted" style="margin:0">${t('Crea un enlace para que te envíe fotos o archivos desde el móvil o el ordenador, sin registrarse. Lo que suba entra directamente en su documentación y te llega un aviso.')}</p>
        <div class="campo"><label for="pdMensaje">${t('¿Qué necesitas?')}</label><textarea id="pdMensaje" rows="3" maxlength="1000" placeholder="${t('DNI por las dos caras, última nómina, contrato de alquiler…')}"></textarea><small>${t('Lo verá el cliente al abrir el enlace.')}</small></div>
        <div class="pd-fila">
          ${exps.length ? `<div class="campo"><label for="pdAsunto">Asunto</label><select id="pdAsunto"><option value="">${t('Sin asunto')}</option>${exps.map((x) => `<option value="${x.id}" ${x.id === expedienteId ? 'selected' : ''}>${esc(nombre('expedientes', x))}</option>`).join('')}</select></div>` : ''}
          <div class="campo"><label for="pdDias">${t('El enlace vale')}</label><select id="pdDias">${[[3, '3 días'], [7, '1 semana'], [15, '15 días'], [30, '30 días']].map(([d, txt]) => `<option value="${d}" ${d === 7 ? 'selected' : ''}>${t(txt)}</option>`).join('')}</select></div>
        </div>
        <div id="pdAnteriores">${htmlEnlaces()}</div>
      </div>
      <div class="pd-paso2" hidden></div>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>${t('Cerrar')}</button>
        <button type="submit" class="btn primary" id="pdCrear">${ico('upload')}${t('Crear enlace')}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  const form = $('form', dlg);
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', async (ev) => {
    if (ev.target === dlg) return dlg.close();
    const b = ev.target.closest('[data-anular]');
    if (!b) return;
    try {
      await api(`/enlaces-subida/${b.dataset.anular}`, { method: 'DELETE' });
      enlaces = enlaces.map((x) => (x.id === Number(b.dataset.anular) ? { ...x, vigente: false } : x));
      $('#pdAnteriores', dlg).innerHTML = htmlEnlaces();
      toast('Enlace anulado: ya no sirve para subir nada');
    } catch (err) { toast(err.message, 'error'); }
  });

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = $('#pdCrear', dlg);
    btn.disabled = true;
    let e;
    try {
      e = await api(`/clientes/${cliente.id}/enlaces-subida`, {
        method: 'POST',
        body: { mensaje: $('#pdMensaje', dlg).value, expediente_id: $('#pdAsunto', dlg)?.value || null, dias: Number($('#pdDias', dlg).value) },
      });
    } catch (err) {
      btn.disabled = false;
      return toast(err.message, 'error');
    }
    const mensaje = $('#pdMensaje', dlg).value.trim();
    // El mensaje para el cliente va siempre en español (aunque la app esté en inglés)
    const texto = [`Hola, ${pila}:`, '',
      mensaje ? `Para enviarme lo que necesito (${mensaje}), usa este enlace.` : 'Para enviarme la documentación, usa este enlace.',
      'Puedes hacer fotos con el móvil o subir archivos, sin registrarte:', e.url, '',
      `El enlace vale hasta el ${fechaMs(e.caduca)}.`, '', 'Un saludo,'].join('\n');
    const tel = String(cliente.telefono || '').replace(/[^\d+]/g, '').replace(/^\+/, '').replace(/^00/, '');
    const telWa = /^[6789]\d{8}$/.test(tel) ? `34${tel}` : tel;
    $('.pd-paso1', dlg).hidden = true;
    btn.hidden = true;
    const paso2 = $('.pd-paso2', dlg);
    paso2.hidden = false;
    paso2.innerHTML = `
      <p class="nota ok">${ico('circle-check', 'sm')}<span>${t('Enlace creado. Mándaselo a')} ${esc(pila)} ${t('por donde prefieras:')}</span></p>
      <div class="pd-url"><input id="pdUrl" readonly value="${esc(e.url)}" aria-label="${t('Enlace para el cliente')}"><button type="button" class="btn" id="pdCopiar">${t('Copiar')}</button></div>
      <div class="pd-botones">
        ${correo.conectado && cliente.email ? `<button type="button" class="btn primary" id="pdEmail">${ico('send')}${t('Enviar por email')}</button>` : ''}
        <a class="btn" target="_blank" rel="noopener" href="https://wa.me/${telWa && telWa.length >= 9 ? telWa : ''}?text=${encodeURIComponent(texto)}">${ico('message-circle')}WhatsApp</a>
      </div>
      ${!correo.conectado ? `<p class="muted">${t('Para enviarlo por email desde Venia, conecta tu correo en')} <a href="#/perfil?seccion=correo">${t('Configuración → Correo')}</a>.</p>` : !cliente.email ? `<p class="muted">${t('El cliente no tiene email en su ficha: cópialo y mándalo por donde quieras.')}</p>` : ''}`;
    $('#pdCopiar', dlg).onclick = async () => {
      try { await navigator.clipboard.writeText(e.url); } catch { $('#pdUrl', dlg).select(); document.execCommand('copy'); }
      toast('Enlace copiado');
    };
    const bEmail = $('#pdEmail', dlg);
    if (bEmail) {
      bEmail.onclick = async () => {
        bEmail.disabled = true;
        try {
          await api('/correo/enviar', { method: 'POST', body: { tipo: 'documentos', cliente_id: cliente.id, para: cliente.email, asunto: 'Documentación que necesito', mensaje: texto } });
          invalidar('contactos');
          toast(`Email enviado a ${cliente.email}`);
          dlg.close();
        } catch (err) {
          toast(err.message, 'error');
          bEmail.disabled = false;
        }
      };
    }
  };
  dlg.showModal();
  $('#pdMensaje', dlg).focus();
}

// ===================== Factura imprimible =====================
async function vistaImprimir(el, id) {
  const [D, u] = await Promise.all([datos(), api('/auth/me')]);
  S.user = u;
  const f = D.facturas.find((x) => x.id === id);
  if (!f) throw new Error('Minuta no encontrada');
  const c = D.clientes.find((x) => x.id === f.cliente_id) || {};
  const exp = D.expedientes.find((x) => x.id === f.expediente_id);
  const honorarios = f.lineas.filter((l) => !l.suplido);
  const suplidos = f.lineas.filter((l) => l.suplido);
  const filas = (ls) => ls.map((l) => `<tr><td>${esc(l.concepto)}</td><td class="num">${fNum(l.cantidad)}</td><td class="num">${fDinero(l.precio)}</td><td class="num">${fDinero(red(l.cantidad * l.precio))}</td></tr>`).join('');
  const cabecera = '<thead><tr><th>Concepto</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>';
  const faltan = !u.nif || !u.direccion;
  const br = (s) => (s ? `<br>${esc(s)}` : '');

  // Con membrete: el Word de la minuta ya rellenado (logo, pie y datos), como sale al descargarlo.
  // Sencilla: la versión de la app, la misma que el PDF que se adjunta en los emails.
  let modo = (() => { try { return localStorage.getItem('venia-minuta-vista'); } catch { return null; } })() === 'sencilla' ? 'sencilla' : 'membrete';
  const marca = f.estado === 'Borrador' ? '<div class="marca-agua">BORRADOR</div>' : f.estado === 'Anulada' ? '<div class="marca-agua">ANULADA</div>' : '';
  el.innerHTML = `
    <div class="barra-imp no-print">
      <a class="btn" href="#/e/facturas/${id}">${ico('arrow-left')}Volver</a>
      <div class="segmentado" role="group" aria-label="Formato de la minuta">
        <button type="button" class="seg-opcion" data-vista-minuta="membrete" aria-pressed="${modo === 'membrete'}">Con membrete</button>
        <button type="button" class="seg-opcion" data-vista-minuta="sencilla" aria-pressed="${modo === 'sencilla'}">Sencilla</button>
      </div>
      <button class="btn primary" id="bImprimir">${ico('printer')}Imprimir</button>
      <span class="solo-membrete"><a class="btn" href="/api/facturas/${id}/docx" download>${ico('file-text')}Descargar Word</a></span>
      ${f.estado !== 'Borrador' ? `<span class="solo-sencilla"><a class="btn" href="/api/facturas/${id}/pdf?descargar">${ico('download')}Descargar PDF</a>
      <button type="button" class="btn" id="bGuardarComoFactura">${ico('download')}Guardar como…</button></span>` : ''}
      ${faltan ? `<span class="aviso">${ico('triangle-alert', 'sm')}<span>Faltan datos del despacho (NIF, dirección…). Complétalos en <a href="#/perfil">Perfil</a>.</span></span>` : ''}
    </div>
    <div class="imp-membrete">${marca}<div class="dx-marco imp-marco" id="impHoja"><div class="cargando">Cargando…</div></div></div>
    <article class="factura-doc" translate="no" lang="es">
      ${f.estado === 'Borrador' ? '<div class="marca-agua">BORRADOR</div>' : f.estado === 'Anulada' ? '<div class="marca-agua">ANULADA</div>' : ''}
      <header class="fd-head">
        <div class="fd-emisor">
          ${u.logo_v ? `<img class="fd-logo" src="/api/auth/logo?v=${u.logo_v}" alt="">` : ''}
          <strong>${esc(u.despacho || u.nombre)}</strong>
          ${u.despacho ? br(u.nombre) : ''}${u.nif ? br(`NIF: ${u.nif}`) : ''}${br(u.direccion)}${br([u.telefono, u.email].filter(Boolean).join(' · '))}
          ${u.num_colegiado ? br(`Colegiado/a n.º ${u.num_colegiado}${u.colegio ? ` · ${u.colegio}` : ''}`) : ''}
        </div>
        <div class="fd-titulo">
          <h1>MINUTA</h1>
          <table>
            <tr><td>Número</td><td><strong>${esc(f.numero || '—')}</strong></td></tr>
            <tr><td>Fecha</td><td>${fFecha(f.fecha)}</td></tr>
            ${f.vencimiento ? `<tr><td>Vencimiento</td><td>${fFecha(f.vencimiento)}</td></tr>` : ''}
          </table>
        </div>
      </header>
      <section class="fd-cliente">
        <h3>Cliente</h3>
        <strong>${esc(c.nombre)}</strong>${c.nif ? br(`NIF: ${c.nif}`) : ''}${br(c.direccion)}${br(c.email)}
      </section>
      ${exp ? `<p><strong>Asunto:</strong> ${esc(exp.numero)} · ${esc(exp.titulo)}${exp.num_procedimiento ? ` (proc. ${esc(exp.num_procedimiento)})` : ''}</p>` : ''}
      <table class="fd-lineas">${cabecera}<tbody>${filas(honorarios) || '<tr><td colspan="4">—</td></tr>'}</tbody></table>
      ${suplidos.length ? `<div class="fd-sub">Suplidos: gastos pagados en nombre y por cuenta del cliente (no sujetos a IVA)</div>
        <table class="fd-lineas">${cabecera}<tbody>${filas(suplidos)}</tbody></table>` : ''}
      <table class="fd-totales"><tbody>
        <tr><td>Base imponible</td><td>${fDinero(f.base)}</td></tr>
        <tr><td>IVA ${fNum(f.iva)} %</td><td>${fDinero(f.cuota_iva)}</td></tr>
        ${f.cuota_irpf ? `<tr><td>Retención IRPF ${fNum(f.irpf)} %</td><td>−${fDinero(f.cuota_irpf)}</td></tr>` : ''}
        ${f.suplidos ? `<tr><td>Suplidos</td><td>${fDinero(f.suplidos)}</td></tr>` : ''}
        <tr class="fuerte"><td>Total minuta</td><td>${fDinero(f.total)}</td></tr>
        ${f.provision_aplicada ? `<tr><td>Provisión de fondos recibida</td><td>−${fDinero(f.provision_aplicada)}</td></tr>
          <tr class="fuerte"><td>Total a pagar</td><td>${fDinero(f.a_pagar)}</td></tr>` : ''}
      </tbody></table>
      <div class="fd-pie">
        ${u.iban ? `<p><strong>Forma de pago:</strong> transferencia bancaria a la cuenta ${esc(u.iban)}${f.vencimiento ? `, antes del ${fFecha(f.vencimiento)}` : ''}.</p>` : ''}
        ${f.notas ? `<p>${esc(f.notas).replace(/\n/g, '<br>')}</p>` : ''}
      </div>
    </article>`;
  let visor = null;
  async function cargarMembrete() {
    if (visor) return;
    visor = 'cargando';
    try {
      const [bytes, { abrirDocx }] = await Promise.all([
        api(`/facturas/${id}/docx`, { archivo: true }).then((b) => b.arrayBuffer()),
        import('./editor-docx.js'),
      ]);
      if (!el.isConnected) return;
      visor = await abrirDocx(bytes, { contenedor: $('#impHoja', el), editable: false });
      S.guardian = { sucio: () => false, destruir: () => visor?.destruir?.() };
    } catch (err) {
      visor = null;
      $('#impHoja', el).innerHTML = `<p class="nota">${ico('triangle-alert', 'sm')}<span>${esc(t('No se pudo preparar la minuta con membrete'))}: ${esc(err.message)}</span></p>`;
    }
  }
  function ponerModo(m) {
    modo = m;
    try { localStorage.setItem('venia-minuta-vista', m); } catch { /* sin almacenamiento */ }
    el.dataset.vistaMinuta = m;
    for (const b of $$('[data-vista-minuta]', el)) b.setAttribute('aria-pressed', String(b.dataset.vistaMinuta === m));
    if (m === 'membrete') cargarMembrete();
  }
  for (const b of $$('[data-vista-minuta]', el)) b.onclick = () => ponerModo(b.dataset.vistaMinuta);
  ponerModo(modo);
  // La hoja con membrete ya lleva sus márgenes: se imprime sin los de la página
  $('#bImprimir', el).onclick = () => {
    if (modo !== 'membrete') return window.print();
    const st = document.createElement('style');
    st.textContent = '@page { size: A4; margin: 0; }';
    document.head.append(st);
    document.body.classList.add('imprimiendo-membrete');
    const fin = () => { st.remove(); document.body.classList.remove('imprimiendo-membrete'); removeEventListener('afterprint', fin); };
    addEventListener('afterprint', fin);
    window.print();
  };
  const bGcF = $('#bGuardarComoFactura', el);
  if (bGcF) bGcF.onclick = () => guardarComo(`Minuta ${String(f.numero || f.id).replace(/[\\/:*?"<>|]/g, '-')}.pdf`, () => `/api/facturas/${id}/pdf`).catch((err) => toast(err.message, 'error'));
}

// ===================== Acceso de soporte =====================
// Un administrador solo entra en la cuenta de un abogado si este lo aprueba, el tiempo que elija.
const DURACIONES_SOPORTE = [[30, '30 min'], [60, '1 hora'], [240, '4 horas'], [1440, '24 horas']];
const ESTADO_ACCESO = {
  pendiente: ['warn', 'Pendiente'], aprobado: ['ok', 'Activo'], rechazado: ['', 'Rechazado'], cancelado: ['', 'Cancelado'],
  caducado: ['', 'Caducado'], terminado: ['', 'Terminado'],
};
const FIN_ACCESO = { usuario: 'Lo terminaste tú', admin: 'Lo terminó el administrador', tiempo: 'Se acabó el tiempo' };
const horaMs = (ms) => ahora(new Date(Number(ms))).slice(11, 16);
const fechaHoraMs = (ms) => fFechaHora(ahora(new Date(Number(ms))));

// Recarga la app entera (con otra identidad) y muestra un aviso al volver
function recargarCon(mensaje, hash = '#/') {
  try { sessionStorage.setItem('venia-aviso', mensaje); } catch { /* sin almacenamiento */ }
  S.cache = {};
  location.hash = hash;
  location.reload();
}

async function salirSoporte(mensaje = 'Has vuelto a tu cuenta') {
  await api('/soporte/salir', { method: 'POST' }).catch(() => null);
  recargarCon(mensaje, '#/usuarios');
}

// Barra inferior fija: «estás dentro de la cuenta de…» (administrador) o «X pide / tiene acceso» (abogado)
function pintarBandaSoporte() {
  const b = $('#bandaSoporte');
  if (!b) return;
  const s = S.user?.soporte;
  const e = S.soporteEstado || { pendientes: [], activos: [] };
  document.body.classList.toggle('modo-soporte', !!s);
  if (s) {
    b.className = 'banda-soporte suplantando';
    b.innerHTML = `
      ${ico('headset')}
      <span class="banda-texto"><span>Estás dentro de la cuenta de</span> <strong>${esc(S.user.nombre || S.user.email)}</strong> <span class="banda-hasta"><span>hasta las</span> ${horaMs(s.hasta)}</span></span>
      <button type="button" class="btn small" id="bSalirSoporte">${ico('log-out', 'sm')}Volver a mi cuenta</button>`;
    $('#bSalirSoporte', b).onclick = () => salirSoporte();
  } else if (e.pendientes.length) {
    const a = e.pendientes[0];
    b.className = 'banda-soporte pide';
    b.innerHTML = `
      ${ico('headset')}
      <span class="banda-texto"><strong>${esc(a.admin_nombre || 'El administrador')}</strong> <span>pide acceso a tu cuenta</span></span>
      <a class="btn small" href="#/soporte">Revisar</a>`;
  } else if (e.activos.length) {
    const a = e.activos[0];
    b.className = 'banda-soporte activo';
    b.innerHTML = `
      ${ico('shield-check')}
      <span class="banda-texto"><strong>${esc(a.admin_nombre || 'El administrador')}</strong> <span>tiene acceso a tu cuenta</span> <span class="banda-hasta"><span>hasta las</span> ${horaMs(a.hasta)}</span></span>
      <a class="btn small" href="#/soporte">Ver</a>`;
  } else {
    b.className = 'banda-soporte';
    b.innerHTML = '';
  }
  b.hidden = !b.innerHTML;
  document.body.classList.toggle('con-banda', !b.hidden);
}

// Se consulta al entrar y cada minuto. Con un acceso de soporte también sirve para notar que ha terminado.
async function actualizarSoporte() {
  if (!S.user) return;
  const s = S.user.soporte;
  if (s && Date.now() >= s.hasta) return salirSoporte('Se ha acabado el tiempo del acceso de soporte');
  S.soporteConsultado = Date.now();
  try {
    S.soporteEstado = await api('/soporte/estado', { fondo: true });
  } catch { /* sin conexión: se reintenta en el siguiente minuto */ }
  pintarBandaSoporte();
}

// ----- Abogado: solicitudes, acceso en curso e historial -----
async function vistaSoporte(el) {
  const accesos = await api('/soporte/accesos');
  const pendientes = accesos.filter((a) => a.estado === 'pendiente');
  const activos = accesos.filter((a) => a.estado === 'aprobado');
  const enSoporte = !!S.user.soporte;
  const tarjetaPendiente = (a) => `
    <div class="acceso-tarjeta" data-acceso="${a.id}">
      <div class="acceso-quien">${ico('headset')}<div><strong>${esc(a.admin_nombre || '')}</strong><small>${esc(a.admin_email || '')} · ${esc(hace(new Date(a.pedido).toISOString()))}</small></div></div>
      <blockquote class="acceso-motivo">${esc(a.motivo)}</blockquote>
      <div class="acceso-elegir">
        <span class="acceso-etiqueta">Durante cuánto tiempo</span>
        <div class="segmentado" role="group" aria-label="Duración del acceso">
          ${DURACIONES_SOPORTE.map(([m, txt]) => `<button type="button" class="seg-opcion" data-minutos="${m}" aria-pressed="${m === 60}">${txt}</button>`).join('')}
        </div>
      </div>
      <div class="acceso-acciones">
        <button type="button" class="btn" data-rechazar="${a.id}" ${enSoporte ? 'disabled' : ''}>${ico('x', 'sm')}Rechazar</button>
        <button type="button" class="btn primary" data-aprobar="${a.id}" ${enSoporte ? 'disabled' : ''}>${ico('check', 'sm')}Aprobar acceso</button>
      </div>
    </div>`;
  const tarjetaActiva = (a) => `
    <div class="acceso-tarjeta activo">
      <div class="acceso-quien">${ico('shield-check')}<div><strong>${esc(a.admin_nombre || '')}</strong><small><span>Puede entrar hasta las</span> ${horaMs(a.hasta)} · ${a.cambios || 0} <span>${a.cambios === 1 ? 'cambio' : 'cambios'}</span></small></div></div>
      <blockquote class="acceso-motivo">${esc(a.motivo)}</blockquote>
      <div class="acceso-acciones">
        <button type="button" class="btn" data-ver="${a.id}">${ico('history', 'sm')}Ver lo que ha hecho</button>
        <button type="button" class="btn danger" data-terminar="${a.id}" ${enSoporte ? 'disabled' : ''}>${ico('x', 'sm')}Terminar ahora</button>
      </div>
      <div class="acceso-cambios" id="cambios-${a.id}" hidden></div>
    </div>`;
  const historial = accesos.filter((a) => !['pendiente', 'aprobado'].includes(a.estado));
  el.innerHTML = `
    <div class="page-head"><div class="titulo-volver">${botonVolver('#/perfil')}<div><h1>${ico('headset')}Acceso de soporte</h1>
      <div class="sub">Un administrador de Venia solo puede entrar en tu cuenta si tú lo apruebas y durante el tiempo que elijas. Todo lo que haga queda registrado aquí y te lo enviamos por email al terminar.</div></div></div></div>
    ${enSoporte ? `<div class="aviso">${ico('triangle-alert', 'sm')}<span>Estás usando un acceso de soporte: solo el titular de la cuenta puede aprobar, rechazar o terminar accesos.</span></div>` : ''}
    ${pendientes.length ? seccion('Solicitudes por responder', pendientes.map(tarjetaPendiente).join(''), { icon: 'mail' }) : ''}
    ${activos.length ? seccion('Acceso en curso', activos.map(tarjetaActiva).join(''), { icon: 'shield-check' }) : ''}
    ${seccion('Historial', historial.length ? `
      <div class="tabla-wrap"><table class="tabla tabla-accesos">
        <thead><tr><th>Pedido</th><th>Administrador</th><th>Motivo</th><th>Estado</th><th>Duración</th><th>Cambios</th></tr></thead>
        <tbody>${historial.map((a) => {
          const [cls, txt] = ESTADO_ACCESO[a.estado] || ['', a.estado];
          return `<tr style="cursor:default">
            <td data-label="Pedido">${esc(fechaHoraMs(a.pedido))}</td>
            <td data-label="Administrador">${esc(a.admin_nombre || '—')}</td>
            <td data-label="Motivo" class="celda-motivo">${esc(a.motivo)}</td>
            <td data-label="Estado"><span class="badge ${cls}">${txt}</span>${a.fin ? `<small class="muted bloque">${FIN_ACCESO[a.fin] || ''}</small>` : ''}</td>
            <td data-label="Duración">${a.respondido && a.estado === 'terminado' ? `${esc(fechaHoraMs(a.respondido))} – ${horaMs(a.terminado)}` : '—'}</td>
            <td data-label="Cambios">${a.estado === 'terminado' ? (a.cambios ? `<button type="button" class="btn small" data-ver="${a.id}">${ico('eye', 'sm')}${a.cambios}</button>` : '<span class="muted">Ninguno</span>') : '—'}</td>
          </tr>
          <tr class="fila-cambios" hidden><td colspan="6"><div class="acceso-cambios" id="cambios-${a.id}"></div></td></tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="vacio">${pendientes.length || activos.length ? 'Todavía no hay accesos terminados.' : 'Nadie ha pedido nunca acceso a tu cuenta.'}</div>`, { icon: 'history' })}`;

  for (const tarjeta of $$('.acceso-tarjeta[data-acceso]', el)) {
    for (const b of $$('[data-minutos]', tarjeta)) {
      b.onclick = () => { for (const x of $$('[data-minutos]', tarjeta)) x.setAttribute('aria-pressed', String(x === b)); };
    }
  }
  const accion = async (b, ruta, body, msg) => {
    b.disabled = true;
    try {
      await api(ruta, { method: 'POST', body });
      toast(msg);
      await actualizarSoporte();
      render({ mantenerScroll: true });
    } catch (err) {
      toast(err.message, 'error');
      b.disabled = false;
    }
  };
  for (const b of $$('[data-aprobar]', el)) {
    b.onclick = () => {
      const tarjeta = b.closest('.acceso-tarjeta');
      const minutos = Number($('[data-minutos][aria-pressed="true"]', tarjeta)?.dataset.minutos || 60);
      accion(b, `/soporte/accesos/${b.dataset.aprobar}/aprobar`, { minutos }, 'Acceso aprobado');
    };
  }
  for (const b of $$('[data-rechazar]', el)) b.onclick = () => accion(b, `/soporte/accesos/${b.dataset.rechazar}/rechazar`, undefined, 'Solicitud rechazada');
  for (const b of $$('[data-terminar]', el)) {
    b.onclick = async () => {
      if (!(await confirmar(t('El administrador dejará de tener acceso a tu cuenta ahora mismo. ¿Continuar?'), { boton: t('Terminar ahora'), peligro: true }))) return;
      accion(b, `/soporte/accesos/${b.dataset.terminar}/terminar`, undefined, 'Acceso terminado');
    };
  }
  // Lista de cambios de un acceso (se carga al abrirla)
  for (const b of $$('[data-ver]', el)) {
    b.onclick = async () => {
      const caja = $(`#cambios-${b.dataset.ver}`, el);
      const contenedor = caja.closest('.fila-cambios') || caja;
      if (!contenedor.hidden && caja.dataset.cargado) { contenedor.hidden = true; return; }
      try {
        const cambios = await api(`/soporte/accesos/${b.dataset.ver}/cambios`);
        caja.innerHTML = cambios.length
          ? `<ol class="lista-cambios">${cambios.map((c) => `<li><span class="cambio-hora">${esc(fechaHoraMs(c.fecha))}</span><span class="cambio-texto ${c.accion}">${esc(c.descripcion)}</span></li>`).join('')}</ol>`
          : '<div class="vacio">Todavía no ha creado, cambiado ni borrado nada.</div>';
        caja.dataset.cargado = '1';
        contenedor.hidden = false;
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}

// ----- Administrador: pedir acceso y entrar -----
function dialogoPedirAcceso(u) {
  dialogoFormulario({
    titulo: 'Pedir acceso a la cuenta',
    icono: 'headset',
    boton: 'Enviar solicitud',
    cuerpo: `
      <p class="dlg-quien"><strong>${esc(u.nombre || u.email)}</strong> <span class="muted">${esc(u.email)}</span></p>
      <div class="campo"><label for="motivoAcceso">Motivo *</label><textarea id="motivoAcceso" rows="3" minlength="5" maxlength="500" required placeholder="Para qué necesitas entrar: revisar una minuta, configurar las plantillas…"></textarea></div>
      <p class="muted">Recibirá un email y un aviso en Venia. Podrás entrar cuando lo apruebe, durante el tiempo que elija. Todo lo que hagas quedará registrado y se le enviará al terminar.</p>`,
    alAbrir: (dlg) => setTimeout(() => $('#motivoAcceso', dlg).focus(), 50),
    alEnviar: async (form) => {
      const r = await api('/admin/accesos', { method: 'POST', body: { user_id: u.id, motivo: $('#motivoAcceso', form).value.trim() } });
      toast(r.enviado ? 'Solicitud enviada por email y en Venia' : 'Solicitud enviada: la verá al entrar en Venia');
      render({ mantenerScroll: true });
    },
  });
}

// Celda de la tabla de usuarios con el acceso de soporte de este administrador a esa cuenta
function celdaAcceso(u, accesos) {
  if (u.yo || !u.activo) return '';
  const a = accesos.find((x) => x.user_id === u.id && (x.estado === 'pendiente' || x.estado === 'aprobado'));
  if (!a) return `<button type="button" class="btn small" data-pedir="${u.id}">${ico('headset', 'sm')}Pedir acceso</button>`;
  if (a.estado === 'pendiente') {
    return `<div class="celda-acceso"><span class="badge warn">Esperando respuesta</span>
      <button type="button" class="btn small" data-cancelar-acceso="${a.id}">${ico('x', 'sm')}Cancelar</button></div>`;
  }
  return `<div class="celda-acceso">
    <button type="button" class="btn small primary" data-entrar="${a.id}">${ico('log-in', 'sm')}Entrar</button>
    <small class="muted"><span>hasta las</span> ${horaMs(a.hasta)}</small>
    <button type="button" class="btn small" data-cancelar-acceso="${a.id}" title="Terminar el acceso">${ico('x', 'sm')}Terminar</button></div>`;
}

function enlazarAccesos(el, usuarios) {
  for (const b of $$('[data-pedir]', el)) b.onclick = () => dialogoPedirAcceso(usuarios.find((u) => u.id === Number(b.dataset.pedir)));
  for (const b of $$('[data-cancelar-acceso]', el)) {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await api(`/admin/accesos/${b.dataset.cancelarAcceso}`, { method: 'DELETE' });
        toast('Hecho');
        render({ mantenerScroll: true });
      } catch (err) {
        toast(err.message, 'error');
        b.disabled = false;
      }
    };
  }
  for (const b of $$('[data-entrar]', el)) {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await api(`/admin/accesos/${b.dataset.entrar}/entrar`, { method: 'POST' });
        recargarCon('Has entrado con el acceso de soporte. Todo lo que hagas quedará registrado.', '#/');
      } catch (err) {
        toast(err.message, 'error');
        b.disabled = false;
      }
    };
  }
}

// El cronómetro se quitó: si quedó uno en marcha en este navegador, se olvida
try { localStorage.removeItem('venia-cronometro'); } catch { /* sin almacenamiento */ }

// ===================== Cierre de sesión por inactividad =====================
// La actividad (ratón, teclado, toques, desplazamiento) se apunta en el navegador y se comparte entre pestañas.
// Un minuto antes de llegar al límite se avisa con una cuenta atrás; al llegar, se cierra la sesión.
// El servidor también la cierra por su cuenta (por si la pestaña se cerró o el ordenador se quedó dormido).
const CLAVE_ACTIVIDAD = 'venia-actividad';
let ultimaMarca = 0;
let ultimoPing = Date.now();
let avisoInactividad = null;
const limiteInactividad = () => (S.user?.preferencias?.inactividad || 30) * 60_000;
const leerActividad = () => { try { return Number(localStorage.getItem(CLAVE_ACTIVIDAD)) || 0; } catch { return 0; } };
function marcarActividad(forzar = false) {
  const ahora = Date.now();
  if (!forzar && ahora - ultimaMarca < 10_000) return;
  ultimaMarca = ahora;
  try { localStorage.setItem(CLAVE_ACTIVIDAD, String(ahora)); } catch { /* sin almacenamiento */ }
  // Si la persona está trabajando sin pedir nada al servidor (leyendo, escribiendo), se le avisa de que sigue ahí
  if (S.user && ahora - ultimoPing > 5 * 60_000) { ultimoPing = ahora; api('/auth/me').catch(() => {}); }
}
function cerrarAvisoInactividad() { avisoInactividad?.close(); avisoInactividad = null; }
async function cerrarPorInactividad() {
  cerrarAvisoInactividad();
  if (!S.user) return;
  S.avisoLogin = 'Se ha cerrado la sesión por inactividad. Vuelve a entrar para seguir.';
  await salir();
}
function mostrarAvisoInactividad() {
  if (avisoInactividad) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo';
  dlg.setAttribute('role', 'alertdialog');
  dlg.setAttribute('aria-labelledby', 'inTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="inTitulo" class="dlg-neutro">${ico('clock')}${t('¿Sigues ahí?')}</h2>
      <p>${t('Por seguridad, la sesión se cerrará en')} <strong id="inCuenta">60</strong> ${t('segundos por inactividad.')}</p>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-salir>${t('Cerrar sesión')}</button>
        <button type="submit" class="btn primary">${t('Seguir conectado')}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  avisoInactividad = dlg;
  $('form', dlg).onsubmit = (ev) => { ev.preventDefault(); marcarActividad(true); ultimoPing = Date.now(); api('/auth/me').catch(() => {}); cerrarAvisoInactividad(); };
  $('[data-salir]', dlg).onclick = () => { cerrarAvisoInactividad(); salir(); };
  dlg.addEventListener('cancel', (ev) => ev.preventDefault());
  dlg.addEventListener('close', () => { dlg.remove(); if (avisoInactividad === dlg) avisoInactividad = null; });
  dlg.showModal();
  $('button[type=submit]', dlg).focus();
}
function revisarInactividad() {
  if (!S.user || !$('#main')) return cerrarAvisoInactividad();
  const resto = (leerActividad() || ultimaMarca || Date.now()) + limiteInactividad() - Date.now();
  if (resto <= 0) return cerrarPorInactividad();
  if (resto <= 60_000) {
    mostrarAvisoInactividad();
    const c = $('#inCuenta', avisoInactividad);
    if (c) c.textContent = String(Math.ceil(resto / 1000));
  } else cerrarAvisoInactividad(); // otra pestaña ha tenido actividad
}
function iniciarVigilanteInactividad() {
  marcarActividad(true);
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(ev, () => { if (!avisoInactividad) marcarActividad(); }, { passive: true, capture: true });
  addEventListener('scroll', () => { if (!avisoInactividad) marcarActividad(); }, { passive: true, capture: true });
  // Al volver a la pestaña se revisa enseguida (tras dormir el ordenador, por ejemplo)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarInactividad(); });
  setInterval(revisarInactividad, 1000);
}

// ===================== Avisos (campana) =====================
const ICONO_AVISO = { demo: 'sparkles', documento: 'upload', firma: 'signature', recordatorio: 'mail', error: 'triangle-alert', info: 'bell' };
function haceTiempo(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return t('ahora');
  if (min < 60) return t(`hace ${min} min`);
  const h = Math.round(min / 60);
  if (h < 24) return t(`hace ${h} h`);
  return fFechaHora(new Date(iso).toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T'));
}
async function actualizarAvisos() {
  if (!S.user || !$('#main') || !funcion('avisos')) return;
  try { S.avisos = await api('/notificaciones', { fondo: true }); } catch { return; }
  const n = S.avisos.sinLeer;
  for (const c of $$('[data-campana]')) {
    const num = $('.campana-num', c);
    num.hidden = !n;
    num.textContent = n > 9 ? '9+' : String(n);
    c.setAttribute('aria-label', n ? `${t('Avisos')}: ${n} ${t('sin leer')}` : t('Avisos'));
  }
  if (!$('#avisosPanel')?.hidden) pintarAvisos();
}
// Botón «Recargar»: vuelve a pedir al servidor los datos de la pantalla (lo que suben o firman los clientes,
// lo que cambian otros del despacho…) sin recargar la página ni perder la posición.
let recargando = false;
async function recargarDatos(boton) {
  if (recargando) return;
  if (S.guardian?.sucio() && !(await confirmar(t('Tienes cambios sin guardar en la plantilla. ¿Recargar y perderlos?')))) return;
  soltarGuardian();
  recargando = true;
  for (const b of $$('[data-recargar]')) { b.classList.add('girando'); b.disabled = true; }
  try {
    S.cache = {};
    await Promise.all([render({ mantenerScroll: true }), actualizarAvisos()]);
    toast('Datos actualizados');
  } catch (err) {
    toast(err.message || 'No se pudo recargar', 'error');
  } finally {
    recargando = false;
    for (const b of $$('[data-recargar]')) { b.classList.remove('girando'); b.disabled = false; }
    boton?.focus?.();
  }
}
function pintarAvisos() {
  const panel = $('#avisosPanel');
  const lista = S.avisos?.lista || [];
  panel.innerHTML = `
    <div class="ap-cab"><strong>${t('Avisos')}</strong></div>
    ${lista.length ? `<div class="ap-lista">${lista.map((a) => `
      <a class="ap-item ${a.leida ? '' : 'nuevo'} ap-${esc(a.tipo)}" href="${esc(a.enlace || '#/')}" data-aviso="${a.id}">
        <span class="ap-icono">${ico(ICONO_AVISO[a.tipo] || 'bell', 'sm')}</span>
        <span class="ap-texto"><span>${esc(a.texto)}</span><small>${esc(haceTiempo(a.creada))}</small></span>
      </a>`).join('')}</div>`
    : `<p class="ap-vacio muted">${t('No tienes avisos. Aquí verás cuando un cliente suba documentos o firme, y los recordatorios de pago que se envíen.')}</p>`}`;
}
function cerrarAvisos() {
  const panel = $('#avisosPanel');
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  for (const c of $$('[data-campana]')) c.setAttribute('aria-expanded', 'false');
}
async function abrirAvisos(boton) {
  const panel = $('#avisosPanel');
  if (!panel.hidden) return cerrarAvisos();
  if (!S.avisos) await actualizarAvisos();
  pintarAvisos();
  const r = boton.getBoundingClientRect();
  panel.style.top = `${Math.round(r.bottom + 8)}px`;
  // Pegado al borde derecho de la campana, pero sin salirse por la izquierda (en el móvil la foto va a su derecha)
  const ancho = Math.min(380, innerWidth - 16);
  panel.style.right = `${Math.max(8, Math.min(Math.round(innerWidth - r.right), innerWidth - 8 - ancho))}px`;
  panel.style.maxHeight = `${Math.max(200, Math.min(520, Math.round(innerHeight - r.bottom - 16)))}px`;
  panel.hidden = false;
  boton.setAttribute('aria-expanded', 'true');
  // Al abrirlos, los nuevos pasan a leídos (se siguen viendo marcados hasta cerrar)
  if (S.avisos?.sinLeer) {
    api('/notificaciones/leidas', { method: 'POST', body: {} }).catch(() => {});
    S.avisos.sinLeer = 0;
    for (const c of $$('[data-campana] .campana-num')) c.hidden = true;
    setTimeout(() => { for (const a of S.avisos?.lista || []) a.leida = true; }, 0);
  }
}

// ===================== Buscador global (Ctrl+K o «/») =====================
// Busca en todo lo del abogado a la vez (con los datos que la app ya tiene cargados), sin tildes ni mayúsculas.
const ORDEN_BUSQUEDA = ['clientes', 'expedientes', 'documentos', 'facturas', 'citas', 'juicios', 'plazos', 'contactos', 'gastos', 'horas', 'pagos', 'provisiones', 'notas_informativas'];
let buscadorAbierto = false;
async function dialogoBuscar() {
  if (buscadorAbierto || !funcion('buscador')) return;
  buscadorAbierto = true;
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-buscar';
  dlg.setAttribute('aria-label', t('Buscar en Venia'));
  dlg.innerHTML = `
    <div class="bg-cab">${ico('search')}<input type="search" id="bgTexto" placeholder="${t('Busca clientes, asuntos, documentos, minutas…')}" aria-label="${t('Buscar en Venia')}" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="bgLista"><kbd>Esc</kbd></div>
    <div class="bg-lista" id="bgLista" role="listbox"><p class="bg-vacio muted">${t('Escribe para buscar.')}</p></div>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => { dlg.remove(); buscadorAbierto = false; });
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  dlg.showModal();
  const inp = $('#bgTexto', dlg);
  const lista = $('#bgLista', dlg);
  inp.focus();
  let D;
  try { D = await datos(); } catch (err) { lista.innerHTML = `<p class="bg-vacio">${esc(err.message)}</p>`; return; }
  const entidades = ORDEN_BUSQUEDA.filter((e) => D[e] && S.schema.entities[e] && moduloVisible(e));
  // Texto de cada registro, preparado una vez
  const indice = entidades.flatMap((e) => D[e].map((r) => ({ e, r, nombre: norm(nombre(e, r, false)), todo: norm(textoBusqueda(e, r, D)) })));
  let resultados = [];
  let activo = 0;
  const pintar = () => {
    const q = norm(inp.value.trim());
    if (!q) { lista.innerHTML = `<p class="bg-vacio muted">${t('Escribe para buscar.')}</p>`; resultados = []; return; }
    const palabras = q.split(/\s+/);
    const puntuados = [];
    for (const x of indice) {
      if (!palabras.every((p) => x.todo.includes(p))) continue;
      // Primero lo que coincide en el nombre, y mejor si empieza por lo buscado
      const puntos = (x.nombre.startsWith(q) ? 3 : 0) + (palabras.every((p) => x.nombre.includes(p)) ? 2 : 0);
      puntuados.push({ ...x, puntos });
    }
    puntuados.sort((a, b) => b.puntos - a.puntos || entidades.indexOf(a.e) - entidades.indexOf(b.e));
    const porEntidad = {};
    resultados = puntuados.filter((x) => (porEntidad[x.e] = (porEntidad[x.e] || 0) + 1) <= 6).slice(0, 30);
    activo = 0;
    if (!resultados.length) { lista.innerHTML = `<p class="bg-vacio muted">${t('Nada encontrado con')} «${esc(inp.value.trim())}».</p>`; return; }
    lista.innerHTML = resultados.map((x, i) => {
      const d = def(x.e);
      const cliente = x.e !== 'clientes' && x.r.cliente_id ? refTxt(D, 'clientes', x.r.cliente_id) : '';
      const fecha = d.fields.find((f) => f.type === 'date' || f.type === 'datetime');
      const sub = [t(d.singular), cliente, fecha && x.r[fecha.name] ? (x.r[fecha.name].length > 10 ? fFechaHora(x.r[fecha.name]) : fFecha(x.r[fecha.name])) : '', x.e === 'clientes' ? x.r.nif : ''].filter(Boolean).join(' · ');
      return `<a class="bg-item" role="option" id="bgOp${i}" aria-selected="${i === 0}" href="#/e/${x.e}/${x.r.id}">
        <span class="bg-icono">${ico(d.icon)}</span><span class="bg-texto"><strong>${esc(nombre(x.e, x.r, false) || '—')}</strong><small>${esc(sub)}</small></span></a>`;
    }).join('');
    inp.setAttribute('aria-activedescendant', 'bgOp0');
  };
  const marcar = (i) => {
    const items = $$('.bg-item', lista);
    if (!items.length) return;
    activo = (i + items.length) % items.length;
    items.forEach((it, k) => it.setAttribute('aria-selected', String(k === activo)));
    items[activo].scrollIntoView({ block: 'nearest' });
    inp.setAttribute('aria-activedescendant', items[activo].id);
  };
  inp.addEventListener('input', pintar);
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); marcar(activo + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); marcar(activo - 1); }
    else if (ev.key === 'Enter') { ev.preventDefault(); const it = $$('.bg-item', lista)[activo]; if (it) { dlg.close(); go(it.getAttribute('href')); } }
  });
  lista.addEventListener('click', (ev) => { if (ev.target.closest('.bg-item')) dlg.close(); });
  pintar();
}

// ===================== Calculadora de plazos procesales =====================
// Cómputo (arts. 130, 133 y 135 LEC; 182 y 183 LOPJ): se empieza a contar el día siguiente a la notificación.
// Inhábiles: sábados, domingos, 24 y 31 de diciembre, festivos del despacho (nacionales, autonómicos y locales
// de Configuración) y, si se marca, agosto. Por días hábiles se saltan; por días naturales o por meses, si el
// último día es inhábil se pasa al siguiente hábil. Se puede presentar hasta las 15:00 del día hábil siguiente.
// La lógica del cómputo está en plazos.js (se puede probar aparte)

async function festivosParaPlazo(desde) {
  const y = Number(desde.slice(0, 4));
  try {
    const r = await api(`/festivos?anios=${y},${y + 1},${y + 2}`);
    return new Map(r.festivos.map((f) => [f.fecha, f.nombre]));
  } catch {
    return new Map();
  }
}

// alUsar(fecha, descripcion): si se pasa, el resultado tiene «Usar esta fecha» (formulario de plazo)
function dialogoCalculadoraPlazos({ alUsar, desde = hoy() } = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'dialogo dlg-plazos';
  dlg.setAttribute('aria-labelledby', 'dlgTitulo');
  dlg.innerHTML = `
    <form novalidate>
      <h2 id="dlgTitulo" class="dlg-neutro">${ico('hourglass')}${t('Calcular un plazo')}</h2>
      <div class="cp-fila">
        <div class="campo"><label for="cpDesde">${t('Notificado el')}</label><input type="date" id="cpDesde" required value="${esc(desde)}"></div>
        <div class="campo"><label for="cpCantidad">${t('Plazo')}</label><input type="number" id="cpCantidad" required min="1" max="999" value="20" inputmode="numeric"></div>
        <div class="campo"><label for="cpUnidad">${t('En')}</label><select id="cpUnidad">
          <option value="habiles">${t('días hábiles')}</option><option value="naturales">${t('días naturales')}</option>
          <option value="meses">${t('meses')}</option><option value="anios">${t('años')}</option></select></div>
      </div>
      <label class="check"><input type="checkbox" id="cpAgosto" checked> ${t('Agosto inhábil (civil, contencioso, social)')}</label>
      <div class="cp-resultado" id="cpResultado" aria-live="polite"></div>
      <p class="muted cp-nota">${t('Cuenta desde el día siguiente a la notificación y descuenta sábados, domingos, 24 y 31 de diciembre, agosto si está marcado y los festivos de tu despacho (Configuración → Festivos). Revisa siempre el cómputo: no conoce suspensiones ni festivos que no hayas añadido.')}</p>
      <div class="dialogo-acciones">
        <button type="button" class="btn" data-cancelar>${t('Cerrar')}</button>
        <button type="button" class="btn primary" id="cpUsar" hidden>${ico('check')}${t(alUsar ? 'Usar esta fecha' : 'Crear el plazo')}</button>
      </div>
    </form>`;
  document.body.append(dlg);
  let ultimo = null;
  let festivos = new Map();
  let anioFestivos = null;
  const calcular = async () => {
    const desdeV = $('#cpDesde', dlg).value;
    const cantidad = Math.round(Number($('#cpCantidad', dlg).value));
    const caja = $('#cpResultado', dlg);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desdeV) || !(cantidad >= 1 && cantidad <= 999)) { caja.innerHTML = ''; $('#cpUsar', dlg).hidden = true; return; }
    if (anioFestivos !== desdeV.slice(0, 4)) { anioFestivos = desdeV.slice(0, 4); festivos = await festivosParaPlazo(desdeV); }
    const unidad = $('#cpUnidad', dlg).value;
    const r = calcularPlazo({ desde: desdeV, cantidad, unidad, agostoInhabil: $('#cpAgosto', dlg).checked, festivos });
    const findes = r.saltados.filter((s) => s.motivo === 'fin de semana').length;
    const agosto = r.saltados.filter((s) => s.motivo === 'agosto').length;
    const otros = r.saltados.filter((s) => s.motivo !== 'fin de semana' && s.motivo !== 'agosto');
    const nombreUnidad = { habiles: 'días hábiles', naturales: 'días naturales', meses: cantidad === 1 ? 'mes' : 'meses', anios: cantidad === 1 ? 'año' : 'años' }[unidad];
    ultimo = { fecha: r.vence, texto: `${cantidad} ${nombreUnidad} desde la notificación del ${fFecha(desdeV)}` };
    caja.innerHTML = `
      <div class="cp-vence"><span>${t('Vence el')}</span><strong>${esc(fechaLarga(r.vence))}</strong></div>
      <p class="cp-presentar">${ico('clock', 'sm')}<span>${t('Se puede presentar hasta las 15:00 del')} <strong>${esc(fechaLarga(r.presentarHasta))}</strong> (art. 135 LEC).</span></p>
      ${r.saltados.length || r.prorroga ? `<details class="cp-detalle"><summary>${t('Días descontados')}</summary><ul>
        ${findes ? `<li>${findes} ${t(findes === 1 ? 'día de fin de semana' : 'días de fin de semana')}</li>` : ''}
        ${agosto ? `<li>${agosto} ${t('días de agosto')}</li>` : ''}
        ${otros.map((s) => `<li>${esc(fFecha(s.fecha))}: ${esc(s.motivo)}</li>`).join('')}
        ${r.prorroga ? `<li>${t('El último día')} (${esc(fFecha(r.prorroga.de))}) ${t('era inhábil')} (${esc(r.prorroga.motivo)}): ${t('pasa al siguiente hábil')}</li>` : ''}
      </ul></details>` : ''}`;
    $('#cpUsar', dlg).hidden = false;
  };
  dlg.addEventListener('input', calcular);
  dlg.addEventListener('change', calcular);
  $('[data-cancelar]', dlg).onclick = () => dlg.close();
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  $('#cpUsar', dlg).onclick = () => {
    if (!ultimo) return;
    dlg.close();
    if (alUsar) alUsar(ultimo.fecha, ultimo.texto);
    else go(`#/e/plazos/nuevo?${new URLSearchParams({ fecha: ultimo.fecha, notas: `Cómputo: ${ultimo.texto}.` })}`);
  };
  dlg.showModal();
  calcular();
  $('#cpCantidad', dlg).focus();
}

// ===================== Tutorial: recorrido de bienvenida =====================
// Sale solo la primera vez (preferencia «tutorial») y se repite desde Configuración.
// Cada paso puede ir a una pantalla (ruta) y señalar un elemento (sel); si no lo encuentra, la tarjeta va centrada.
function pasosTutorial() {
  const enMovil = movil.matches;
  const herramientas = [funcion('imagenes-pdf') && 'juntar fotos en un PDF', funcion('convertir') && 'pasar de PDF a Word y al revés', funcion('sombrear') && 'tapar nombres o DNI (sombrear)', funcion('pedir-documentos') && 'pedir documentos a un cliente'].filter(Boolean);
  const enFicha = [funcion('emails') && 'enviarle un email con documentos', funcion('pedir-documentos', 'documentos') && 'pedirle que te suba los suyos con un enlace'].filter(Boolean);
  const seguridad = ['activar la verificación en dos pasos', 'elegir cuándo se cierra la sesión por inactividad', 'exportar todos tus datos'];
  const lista = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] || '');
  return [
    { titulo: 'Bienvenido a Venia', texto: 'Te enseño todo lo que puedes hacer en unos minutos. Puedes saltarlo y repetirlo cuando quieras desde Configuración o desde «Ver el tutorial» en el menú.' },
    enMovil
      ? { ruta: '#/', sel: '#menuBtn', titulo: 'El menú', texto: 'Pulsa aquí para ir a cada sección. Dentro, los apartados Despacho, Economía y Herramientas se contraen pulsando su título.' }
      : { ruta: '#/', sel: '#navLinks', titulo: 'El menú', texto: 'Desde aquí vas a cada sección. Los apartados Despacho, Economía y Herramientas se contraen pulsando su título.' },
    !enMovil && funcion('primeros-pasos') && document.querySelector('#navPie .pp-tarjeta') && { ruta: '#/', sel: '#navPie .pp-tarjeta', titulo: 'Primeros pasos', texto: 'Lo que te falta para dejar Venia lista: los datos del despacho, tu primer cliente y conectar tu correo. Desaparece al completarlo y se puede contraer.' },
    funcion('buscador') && { ruta: '#/', sel: enMovil ? '.topbar [data-buscar]' : '.barra-superior .buscar-global', titulo: 'Buscador', texto: 'Encuentra al instante cualquier cliente, asunto, documento o minuta. También se abre con Ctrl+K o con la tecla «/».' },
    funcion('avisos') && { ruta: '#/', sel: enMovil ? '.topbar [data-campana]' : '.barra-superior [data-campana]', titulo: 'Avisos', texto: 'Aquí te avisamos cuando un cliente sube documentos o firma, y de los recordatorios de pago que se envían.' },
    { ruta: '#/', sel: '#main .stats, #main .panel-cols', titulo: 'Tu panel', texto: 'Cada día ves aquí lo urgente: plazos que vencen, citas y juicios de la semana, documentos que caducan y minutas sin cobrar.' },
    { ruta: '#/e/clientes', sel: '#main .page-head .btn.primary, #main .fab', titulo: 'Clientes', texto: `Crea aquí tus clientes. En la ficha de cada uno tienes sus asuntos, documentos, minutas e historial${enFicha.length ? `, y desde ella puedes ${lista(enFicha)}` : ''}.` },
    moduloVisible('plazos') && { ruta: '#/e/plazos', sel: funcion('calculadora') ? '#main [data-calcular-plazo]' : '#main .page-head', titulo: 'Plazos', texto: funcion('calculadora') ? 'Con «Calcular plazo» pones la fecha de notificación y los días y te dice cuándo vence, descontando fines de semana, festivos y agosto, y hasta cuándo puedes presentar.' : 'Tus plazos, con aviso en el panel y por email antes de que venzan.' },
    moduloVisible('agenda') && { ruta: '#/agenda', sel: '#main .page-head', titulo: 'Agenda', texto: 'Citas, juicios y plazos en un calendario, con los festivos de tu zona. Puedes ver también tu calendario de Outlook o Google.' },
    moduloVisible('documentos') && { ruta: '#/e/documentos', sel: hayHerramientasDoc() ? '#main a[href="#/e/documentos/herramientas"]' : '#main .page-head', titulo: 'Documentos', texto: `Guarda fotos y archivos de cada cliente.${funcion('firma') ? ' En la ficha de un documento puedes «Pedir firma»: tu cliente lo firma con el dedo desde el móvil y te llega firmado.' : ''}` },
    hayHerramientasDoc() && herramientas.length && { ruta: '#/e/documentos/herramientas', sel: '#main .hd-grupo', titulo: 'Herramientas de documentos', texto: `Todo lo que puedes hacer con documentos en un sitio: ${lista(herramientas)}.` },
    moduloVisible('facturas') && { ruta: '#/e/facturas', sel: '#main .page-head .btn.primary, #main .fab', titulo: 'Minutas', texto: `Crea la minuta, emítela${funcion('emails') ? ' y envíala por email con el PDF adjunto. Si vence sin pagarse, la reclamas con un clic o dejas que Venia mande los recordatorios' : ' y descárgala en PDF'}.` },
    funcion('emails') && { ruta: '#/perfil', sel: '#correo', titulo: 'Conecta tu correo', texto: 'Para enviar minutas y documentos desde tu dirección, conecta aquí tu correo (Gmail, Outlook, IONOS…). Solo se hace una vez.', abrir: 'correo' },
    { ruta: '#/perfil', sel: '#apartados', titulo: 'Elige qué ves', texto: 'En «Apartados visibles» quitas los módulos y funciones que no uses; desaparecen de todo el programa y no se borra nada.' },
    { ruta: '#/perfil', sel: '#dospasos', titulo: 'Seguridad', texto: `En Configuración también puedes ${lista(seguridad)}.` },
    { titulo: '¡Listo!', texto: 'Ya lo conoces todo. Puedes repetir este recorrido cuando quieras desde «Ver el tutorial».' },
  ].filter(Boolean);
}

let tutorialActivo = null;
async function iniciarTutorial() {
  if (tutorialActivo) return;
  const pasos = pasosTutorial();
  let i = 0;
  const capa = document.createElement('div');
  capa.className = 'tour';
  capa.innerHTML = `
    <div class="tour-foco"></div>
    <div class="tour-tarjeta entrando" role="dialog" aria-modal="true" aria-labelledby="tourTitulo" aria-describedby="tourTexto">
      <div class="tour-progreso" aria-hidden="true"></div>
      <div class="tour-contenido"><h2 id="tourTitulo"></h2><p id="tourTexto"></p></div>
      <div class="tour-acciones">
        <button type="button" class="btn small tour-saltar" data-tour="saltar">${t('Saltar')}</button>
        <span class="tour-paso muted"></span>
        <button type="button" class="btn small" data-tour="atras">${t('Anterior')}</button>
        <button type="button" class="btn small primary" data-tour="siguiente">${t('Siguiente')}</button>
      </div>
    </div>`;
  document.body.append(capa);
  const foco = $('.tour-foco', capa);
  const tarjeta = $('.tour-tarjeta', capa);
  let objetivo = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Coloca el recuadro y la tarjeta. Se mueven con `transform` (sin recalcular la página) y a la vez:
  // el recuadro es lo principal y la tarjeta lo acompaña con el mismo ritmo.
  // `desplazamiento`: lo que la página va a bajar (o subir) para centrar el elemento; así ambos van directos
  // a donde acabará el elemento y llegan a la vez que el desplazamiento suave.
  const colocar = (desplazamiento = 0) => {
    const r0 = objetivo?.getBoundingClientRect();
    const hay = r0 && (r0.width || r0.height);
    const rc = hay ? { top: r0.top - desplazamiento, bottom: r0.bottom - desplazamiento, left: r0.left, right: r0.right, width: r0.width, height: r0.height } : null;
    const tw = tarjeta.offsetWidth;
    const th = tarjeta.offsetHeight;
    capa.classList.toggle('sin-objetivo', !hay);
    if (!hay) {
      // Sin elemento: el recuadro se cierra en el centro (el fondo sigue oscuro) y la tarjeta va al centro
      Object.assign(foco.style, { transform: `translate3d(${innerWidth / 2}px, ${innerHeight / 2}px, 0)`, width: '0px', height: '0px' });
    } else {
      const m = 6;
      Object.assign(foco.style, { transform: `translate3d(${rc.left - m}px, ${rc.top - m}px, 0)`, width: `${rc.width + 2 * m}px`, height: `${rc.height + 2 * m}px` });
    }
    // Móvil: la tarjeta va fija abajo (no se mueve)
    if (innerWidth < 640 && hay) { tarjeta.classList.add('abajo'); tarjeta.style.transform = ''; return; }
    tarjeta.classList.remove('abajo');
    let x;
    let y;
    if (!hay) {
      x = (innerWidth - tw) / 2;
      y = (innerHeight - th) / 2;
    } else {
      // Debajo si cabe; si no, encima; si tampoco, al lado derecho (el menú lateral)
      y = rc.bottom + 14;
      x = Math.min(Math.max(12, rc.left), innerWidth - tw - 12);
      if (y + th > innerHeight - 12) y = rc.top - th - 14;
      if (y < 12) { y = Math.min(Math.max(12, rc.top), innerHeight - th - 12); x = Math.min(rc.right + 14, innerWidth - tw - 12); }
    }
    tarjeta.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  };
  // Cuánto se desplazará la página para centrar el elemento (0 si ya se ve entero o está en el menú fijo)
  const desplazamientoPara = (el) => {
    if (!el || el.closest('.sidebar, .topbar, .barra-superior')) return 0;
    const r = el.getBoundingClientRect();
    const margen = 80;
    if (r.top >= margen && r.bottom <= innerHeight - margen) return 0;
    const deseado = r.top + r.height / 2 - innerHeight / 2;
    const max = document.documentElement.scrollHeight - innerHeight - scrollY;
    return Math.max(-scrollY, Math.min(max, deseado));
  };
  // Mientras se mueve solo (al cambiar de paso) no se sigue el desplazamiento; si lo hace la persona, se sigue
  // pegado al elemento, sin transición, para que no vaya con retraso.
  let guiado = false;
  let marco = 0;
  let finSeguir = 0;
  const alDesplazar = () => {
    if (guiado || marco) return;
    marco = requestAnimationFrame(() => {
      marco = 0;
      capa.classList.add('siguiendo');
      colocar();
      clearTimeout(finSeguir);
      finSeguir = setTimeout(() => capa.classList.remove('siguiendo'), 150);
    });
  };
  const alRedimensionar = () => { capa.classList.add('siguiendo'); colocar(); setTimeout(() => capa.classList.remove('siguiendo'), 50); };

  // Espera a que se pinte la pantalla nueva (si se ha cambiado) y a que tenga el elemento (como mucho 5 s)
  const buscar = async (sel, pantallaAntes) => {
    const hasta = Date.now() + 5000;
    while (Date.now() < hasta) {
      const nueva = pantallaAntes == null || (S.pantallas || 0) > pantallaAntes;
      const el = nueva && sel && [...document.querySelectorAll(sel)].find((x) => x.offsetParent || x.getClientRects().length);
      if (nueva && (el || !sel)) return el || null;
      await new Promise((r) => setTimeout(r, 80));
    }
    return null;
  };

  let turno = 0; // si se pulsa «Siguiente» varias veces seguidas, solo cuenta el último paso pedido
  const contenido = $('.tour-contenido', capa);
  const espera = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));
  const mostrar = async () => {
    const mio = ++turno;
    const p = pasos[i];
    // 1. El texto se va (la tarjeta se queda, no hay hueco en blanco)
    contenido.classList.add('saliendo');
    let antes = null;
    if (p.abrir) CONFIG_ABIERTAS.add(p.abrir);
    const otraPantalla = p.ruta && location.hash.split('?')[0] !== p.ruta;
    // Al cambiar de pantalla, el borde azul se apaga mientras carga (señalaría algo que ya no está)
    if (otraPantalla) { capa.classList.add('esperando'); antes = S.pantallas || 0; go(p.ruta); }
    const [encontrado] = await Promise.all([p.sel ? buscar(p.sel, antes) : null, espera(120)]);
    if (tutorialActivo !== control || mio !== turno) return; // se cerró o se pidió otro paso mientras se buscaba
    objetivo = encontrado;
    if (p.abrir && objetivo?.tagName === 'DETAILS') objetivo.open = true;
    // 2. Texto nuevo (todavía invisible) para que la tarjeta tenga ya su tamaño final al moverse
    $('#tourTitulo', capa).textContent = t(p.titulo);
    $('#tourTexto', capa).textContent = t(p.texto);
    $('.tour-paso', capa).textContent = `${i + 1} / ${pasos.length}`;
    $('[data-tour="atras"]', capa).hidden = i === 0;
    $('[data-tour="saltar"]', capa).hidden = i === pasos.length - 1;
    $('[data-tour="siguiente"]', capa).textContent = t(i === 0 ? 'Empezar' : i === pasos.length - 1 ? 'Terminar' : 'Siguiente');
    // 3. Recuadro, tarjeta y página se mueven a la vez y llegan juntos; el texto aparece mientras
    const delta = desplazamientoPara(objetivo);
    guiado = true;
    capa.classList.remove('siguiendo', 'esperando');
    colocar(delta);
    if (delta) scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
    $('.tour-progreso', capa).style.setProperty('--avance', String((i + 1) / pasos.length));
    requestAnimationFrame(() => contenido.classList.remove('saliendo'));
    $('[data-tour="siguiente"]', capa).focus({ preventScroll: true });
    // Al terminar, se ajusta a la posición real (por si el desplazamiento no llegó justo a lo previsto)
    await espera(500);
    if (mio !== turno || tutorialActivo !== control) return;
    guiado = false;
    colocar();
  };

  const cerrar = async () => {
    tutorialActivo = null;
    removeEventListener('resize', alRedimensionar);
    removeEventListener('scroll', alDesplazar, true);
    document.removeEventListener('keydown', teclas, true);
    capa.remove();
    try {
      S.user = await api('/auth/preferencias', { method: 'PUT', body: { tutorial: true } });
    } catch { /* se volverá a ofrecer la próxima vez */ }
  };
  const teclas = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrar(); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); $('[data-tour="siguiente"]', capa).click(); }
    else if (ev.key === 'ArrowLeft' && i > 0) { ev.preventDefault(); $('[data-tour="atras"]', capa).click(); }
    else if (ev.key === 'Tab') {
      // El foco no sale de la tarjeta
      const bs = $$('button:not([hidden])', tarjeta);
      const pos = bs.indexOf(document.activeElement);
      ev.preventDefault();
      bs[(pos + (ev.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
    }
  };
  capa.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tour]');
    if (!b) return;
    if (b.dataset.tour === 'saltar') return cerrar();
    if (b.dataset.tour === 'atras') { i = Math.max(0, i - 1); return mostrar(); }
    if (i === pasos.length - 1) return cerrar();
    i++;
    mostrar();
  });
  addEventListener('resize', alRedimensionar);
  addEventListener('scroll', alDesplazar, true);
  document.addEventListener('keydown', teclas, true);
  const control = { cerrar };
  tutorialActivo = control;
  // Primera colocación sin transición (centrada); la tarjeta entra una sola vez con una aparición corta
  capa.classList.add('siguiendo');
  colocar();
  requestAnimationFrame(() => capa.classList.remove('siguiendo'));
  setTimeout(() => tarjeta.classList.remove('entrando'), 20);
  mostrar();
}

// ===================== Arranque =====================
async function iniciar() {
  aplicarTema();
  try {
    const cfg = await api('/auth/config');
    S.registroAbierto = cfg.registroAbierto;
    if (cfg.zona) fijarZona(cfg.zona);
    if (cfg.usuario) {
      S.schema = await api('/schema');
      S.user = cfg.usuario;
    }
  } catch {
    S.user = null; // sin conexión: se verá al intentar entrar
  }
  window.addEventListener('hashchange', async (ev) => {
    // Editor de plantillas con cambios sin guardar: se pregunta antes de salir
    if (S.guardian?.sucio()) {
      const destino = location.href;
      history.replaceState(null, '', ev.oldURL);
      if (!(await confirmar(t('Tienes cambios sin guardar en la plantilla. ¿Salir sin guardarlos?')))) return;
      history.replaceState(null, '', destino);
    }
    soltarGuardian();
    // Pantalla de la que se viene (para volver a ella al guardar un plazo, una cita o un juicio)
    try { S.anterior = new URL(ev.oldURL).hash || null; } catch { S.anterior = null; }
    render();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarMenu(); });
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-calcular-plazo]')) dialogoCalculadoraPlazos();
    if (ev.target.closest('[data-buscar]')) dialogoBuscar();
    const recargar = ev.target.closest('[data-recargar]');
    if (recargar) { recargarDatos(recargar); return; }
    const campana = ev.target.closest('[data-campana]');
    if (campana) { abrirAvisos(campana); return; }
    // Clic en un aviso o fuera del panel: se cierra
    if (ev.target.closest('.ap-item') || !ev.target.closest('#avisosPanel')) cerrarAvisos();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrarAvisos(); });
  setInterval(actualizarAvisos, 60_000);
  iniciarVigilanteInactividad();
  // Buscador: Ctrl+K (o Cmd+K) en cualquier sitio, o «/» si no se está escribiendo
  document.addEventListener('keydown', (ev) => {
    if (!S.user || !$('#main')) return;
    const escribiendo = ev.target.closest?.('input, textarea, select, [contenteditable]');
    if (((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') || (ev.key === '/' && !escribiendo && !document.querySelector('dialog[open]'))) {
      ev.preventDefault();
      dialogoBuscar();
    }
  });
  await render();
  try {
    const aviso = sessionStorage.getItem('venia-aviso');
    if (aviso) { sessionStorage.removeItem('venia-aviso'); toast(aviso); }
  } catch { /* sin almacenamiento */ }
  actualizarSoporte();
  setInterval(actualizarSoporte, 60_000);
}

iniciar();
