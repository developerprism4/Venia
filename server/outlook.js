// Calendario externo (Outlook o Google) → ERP (solo lectura).
// Cada abogado pega el enlace ICS de su calendario: el publicado en Outlook / Microsoft 365
// o la «dirección secreta en formato iCal» de Google Calendar. El servidor lo descarga al
// guardarlo y luego cada 15 minutos, expande las citas que se repiten y guarda las
// ocurrencias en eventos_externos para mostrarlas en la agenda.
import { Router } from 'express';
import ICAL from 'ical.js';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { db, tx } from './db.js';
import { HttpError, ahoraISO, hoyISO, sumarDias } from './util.js';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_EVENTOS = 5000;
const INTERVALO_MIN = 15;
const DIAS_ATRAS = 60;
const DIAS_ADELANTE = 365;
// Solo para pruebas en local: permite http:// y direcciones internas.
const PERMITIR_LOCAL = process.env.ICS_PERMITIR_LOCAL === '1';

const pad = (n) => String(n).padStart(2, '0');

function ipInterna(ip) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return ipInterna(x.slice(7));
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80');
}

export function normalizarUrl(texto) {
  let s = String(texto || '').trim();
  if (/^webcals?:\/\//i.test(s)) s = s.replace(/^webcals?:\/\//i, 'https://');
  let u;
  try { u = new URL(s); } catch { throw new HttpError(400, 'El enlace no es válido. Copia el enlace iCal (.ics) completo de tu calendario.'); }
  if (u.protocol !== 'https:' && !(PERMITIR_LOCAL && u.protocol === 'http:')) {
    throw new HttpError(400, 'El enlace debe empezar por https:// o webcal://');
  }
  return u.toString();
}

// Evita que el servidor se use para leer direcciones de la red interna (SSRF).
async function comprobarDestino(url) {
  if (PERMITIR_LOCAL) return;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new HttpError(400, 'Ese enlace apunta a una dirección interna y no se puede usar');
  }
  let dirs;
  try {
    dirs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  } catch {
    throw new HttpError(502, 'No se encuentra el servidor del enlace. ¿Hay conexión a internet?');
  }
  if (!dirs.length || dirs.some((d) => ipInterna(d.address))) {
    throw new HttpError(400, 'Ese enlace apunta a una dirección interna y no se puede usar');
  }
}

async function descargar(url) {
  let actual = url;
  for (let salto = 0; salto < 4; salto++) {
    await comprobarDestino(actual);
    let res;
    try {
      res = await fetch(actual, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { accept: 'text/calendar, */*' } });
    } catch (e) {
      throw new HttpError(502, e.name === 'TimeoutError' ? 'El calendario ha tardado demasiado en responder' : 'No se pudo descargar el calendario. ¿Hay conexión a internet?');
    }
    const destino = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && destino) {
      actual = normalizarUrl(new URL(destino, actual).toString());
      continue;
    }
    if (!res.ok) throw new HttpError(502, `El servidor del calendario ha respondido con un error (${res.status}). Comprueba que el enlace sigue activo.`);
    if (Number(res.headers.get('content-length') || 0) > MAX_BYTES) throw new HttpError(413, 'El calendario es demasiado grande');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new HttpError(413, 'El calendario es demasiado grande');
    return buf.toString('utf8');
  }
  throw new HttpError(502, 'El enlace redirige demasiadas veces');
}

// Fecha del ICS → texto local del ERP: 'YYYY-MM-DD' (todo el día) o 'YYYY-MM-DDTHH:MM'.
const aTexto = (t) => (t.isDate ? `${t.year}-${pad(t.month)}-${pad(t.day)}` : ahoraISO(t.toJSDate()));

// Convierte el texto ICS en ocurrencias concretas dentro de [desde, hasta].
export function extraerEventos(texto, desdeISO, hastaISO) {
  let cal;
  try {
    cal = new ICAL.Component(ICAL.parse(texto));
  } catch {
    throw new HttpError(422, 'El enlace no devuelve un calendario válido (.ics). Usa el enlace ICS, no el HTML.');
  }
  if (cal.name !== 'vcalendar') throw new HttpError(422, 'El enlace no devuelve un calendario válido (.ics)');
  // Outlook incluye sus zonas horarias (con nombres de Windows) dentro del propio archivo.
  for (const tz of cal.getAllSubcomponents('vtimezone')) {
    try { ICAL.TimezoneService.register(tz); } catch { /* zona mal formada: se usará la hora local */ }
  }
  const desde = ICAL.Time.fromDateString(desdeISO);
  const hasta = ICAL.Time.fromDateString(hastaISO);
  const maestros = new Map();
  const excepciones = [];
  const sueltos = [];
  for (const v of cal.getAllSubcomponents('vevent')) {
    const ev = new ICAL.Event(v);
    if (!ev.startDate) continue;
    if (ev.isRecurrenceException()) excepciones.push(ev);
    else if (ev.uid && !maestros.has(ev.uid)) maestros.set(ev.uid, ev);
    else sueltos.push(ev);
  }
  for (const ex of excepciones) {
    const m = maestros.get(ex.uid);
    if (m) m.relateException(ex); else sueltos.push(ex);
  }

  const out = [];
  const anadir = (item, ini, fin) => {
    if (String(item.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return;
    out.push({
      uid: item.uid || null,
      titulo: String(item.summary || '').trim().slice(0, 300) || '(Sin título)',
      lugar: String(item.location || '').trim().slice(0, 300) || null,
      inicio: aTexto(ini),
      fin: fin ? aTexto(fin) : null,
      todo_el_dia: ini.isDate ? 1 : 0,
    });
  };
  for (const ev of [...maestros.values(), ...sueltos]) {
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let t;
      let vueltas = 0;
      while ((t = it.next()) && vueltas++ < 50000 && out.length < MAX_EVENTOS) {
        if (t.compare(hasta) > 0) break;
        const det = ev.getOccurrenceDetails(t);
        if ((det.endDate || det.startDate).compare(desde) < 0) continue;
        anadir(det.item, det.startDate, det.endDate);
      }
    } else {
      const fin = ev.endDate || ev.startDate;
      if (fin.compare(desde) < 0 || ev.startDate.compare(hasta) > 0) continue;
      anadir(ev, ev.startDate, ev.endDate);
    }
    if (out.length >= MAX_EVENTOS) break;
  }
  return out.sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export const PROVEEDORES = ['outlook', 'google'];

// Proveedor elegido o, si no consta, deducido del enlace.
export function proveedorDe(url, elegido) {
  if (PROVEEDORES.includes(elegido)) return elegido;
  return /(^|\.)google\.com$/i.test(url ? new URL(url).hostname : '') ? 'google' : 'outlook';
}

async function estado(userId) {
  const u = await db.get('SELECT outlook_ics_url, outlook_ultima, outlook_error, calendario_proveedor FROM usuarios WHERE id = ?', userId);
  const { n } = await db.get('SELECT COUNT(*) AS n FROM eventos_externos WHERE user_id = ?', userId);
  return {
    conectado: !!u.outlook_ics_url,
    proveedor: u.outlook_ics_url ? proveedorDe(u.outlook_ics_url, u.calendario_proveedor) : null,
    url: u.outlook_ics_url, ultima: u.outlook_ultima, error: u.outlook_error, total: n,
  };
}

const enCurso = new Set();

// Descarga y guarda el calendario. Con `url` se prueba un enlace nuevo y solo se guarda si funciona.
export async function sincronizar(userId, url = null, proveedor = null) {
  if (enCurso.has(userId)) throw new HttpError(409, 'Ya se está sincronizando; espera un momento');
  enCurso.add(userId);
  let enlace = url;
  try {
    enlace ||= (await db.get('SELECT outlook_ics_url FROM usuarios WHERE id = ?', userId))?.outlook_ics_url;
    if (!enlace) throw new HttpError(400, 'No hay ningún calendario conectado');
    const hoy = hoyISO();
    const eventos = extraerEventos(await descargar(enlace), sumarDias(hoy, -DIAS_ATRAS), sumarDias(hoy, DIAS_ADELANTE));
    await tx(async () => {
      await db.run('DELETE FROM eventos_externos WHERE user_id = ?', userId);
      // Se insertan por tandas (una consulta por cada 200 citas) para no hacer miles de viajes a la base de datos
      for (let i = 0; i < eventos.length; i += 200) {
        const tanda = eventos.slice(i, i + 200);
        await db.run(`INSERT INTO eventos_externos (user_id, uid, titulo, lugar, inicio, fin, todo_el_dia) VALUES ${tanda.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
          ...tanda.flatMap((e) => [userId, e.uid, e.titulo, e.lugar, e.inicio, e.fin, e.todo_el_dia ? 1 : 0]));
      }
      await db.run('UPDATE usuarios SET outlook_ics_url = ?, outlook_ultima = ?, outlook_error = NULL WHERE id = ?', enlace, new Date().toISOString(), userId);
      if (url) await db.run('UPDATE usuarios SET calendario_proveedor = ? WHERE id = ?', proveedorDe(enlace, proveedor), userId);
    });
    return await estado(userId);
  } catch (e) {
    // Un enlace nuevo que falla no se guarda; uno ya conectado conserva el error para mostrarlo.
    if (!url) await db.run('UPDATE usuarios SET outlook_error = ? WHERE id = ?', e.message, userId);
    throw e;
  } finally {
    enCurso.delete(userId);
  }
}

export function iniciarOutlook() {
  const ciclo = async () => {
    const usuarios = await db.all('SELECT id FROM usuarios WHERE outlook_ics_url IS NOT NULL');
    for (const u of usuarios) {
      try { await sincronizar(u.id); } catch (e) { console.error(`Calendario externo (usuario ${u.id}):`, e.message); }
    }
  };
  setTimeout(ciclo, 10_000);
  setInterval(ciclo, INTERVALO_MIN * 60_000);
}

export const outlookRouter = Router();

outlookRouter.get('/outlook', async (req, res) => res.json(await estado(req.user.id)));

outlookRouter.put('/outlook', async (req, res) => {
  const proveedor = req.body?.proveedor;
  if (proveedor != null && !PROVEEDORES.includes(proveedor)) throw new HttpError(400, 'Proveedor de calendario no válido');
  res.json(await sincronizar(req.user.id, normalizarUrl(req.body?.url), proveedor));
});

outlookRouter.post('/outlook/sincronizar', async (req, res) => {
  res.json(await sincronizar(req.user.id));
});

outlookRouter.delete('/outlook', async (req, res) => {
  await tx(async () => {
    await db.run('DELETE FROM eventos_externos WHERE user_id = ?', req.user.id);
    await db.run('UPDATE usuarios SET outlook_ics_url = NULL, outlook_ultima = NULL, outlook_error = NULL, calendario_proveedor = NULL WHERE id = ?', req.user.id);
  });
  res.json(await estado(req.user.id));
});

outlookRouter.get('/outlook/eventos', async (req, res) => {
  // Con la nota propia que el abogado haya añadido a cada cita (ver notas.js)
  res.json(await db.all(`SELECT e.id, COALESCE(e.uid, 'sin-uid:' || e.titulo) AS uid, e.titulo, e.lugar, e.inicio, e.fin, e.todo_el_dia, n.texto AS nota
    FROM eventos_externos e
    LEFT JOIN notas_externos n ON n.user_id = e.user_id AND n.uid = COALESCE(e.uid, 'sin-uid:' || e.titulo) AND n.inicio = e.inicio
    WHERE e.user_id = ?
      AND NOT EXISTS (SELECT 1 FROM citas x WHERE x.user_id = e.user_id AND x.origen_uid = COALESCE(e.uid, 'sin-uid:' || e.titulo) AND x.origen_inicio = e.inicio)
      AND NOT EXISTS (SELECT 1 FROM plazos x WHERE x.user_id = e.user_id AND x.origen_uid = COALESCE(e.uid, 'sin-uid:' || e.titulo) AND x.origen_inicio = e.inicio)
      AND NOT EXISTS (SELECT 1 FROM juicios x WHERE x.user_id = e.user_id AND x.origen_uid = COALESCE(e.uid, 'sin-uid:' || e.titulo) AND x.origen_inicio = e.inicio)
    ORDER BY e.inicio`, req.user.id));
});
