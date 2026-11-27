// Festivos para la agenda: nacionales y autonómicos (o regionales en otros países) se
// descargan de date.nager.at, un servicio público y gratuito; solo se envían el país y el año.
// Se guardan en festivos_cache (compartida entre abogados: son datos públicos) y se renuevan
// cada 30 días. Los festivos del municipio los añade cada abogado a mano en Configuración.
import { Router } from 'express';
import { db } from './db.js';
import { HttpError, ahoraISO } from './util.js';

const API = (process.env.FESTIVOS_API || 'https://date.nager.at/api/v3').replace(/\/$/, '');
const DIAS_VALIDEZ = 30;
const MAX_LOCALES = 40;

// La tabla festivos_cache se crea en db.js

// Nombres de las comunidades y ciudades autónomas (el servicio solo da el código ISO)
const REGIONES_ES = {
  'ES-AN': 'Andalucía', 'ES-AR': 'Aragón', 'ES-AS': 'Asturias', 'ES-IB': 'Illes Balears', 'ES-CN': 'Canarias',
  'ES-CB': 'Cantabria', 'ES-CL': 'Castilla y León', 'ES-CM': 'Castilla-La Mancha', 'ES-CT': 'Cataluña',
  'ES-EX': 'Extremadura', 'ES-GA': 'Galicia', 'ES-MD': 'Comunidad de Madrid', 'ES-MC': 'Región de Murcia',
  'ES-NC': 'Navarra', 'ES-PV': 'País Vasco', 'ES-RI': 'La Rioja', 'ES-VC': 'Comunitat Valenciana',
  'ES-CE': 'Ceuta', 'ES-ML': 'Melilla',
};
const nombresPais = new Intl.DisplayNames(['es'], { type: 'region' });
const nombrePais = (c) => { try { return nombresPais.of(c) || c; } catch { return c; } };

function caducado(fila) {
  return !fila || Date.now() - Date.parse(fila.actualizado) > DIAS_VALIDEZ * 86400000;
}

// Descarga con caché; si no hay internet se usa la copia guardada aunque sea antigua.
async function conCache(clave, ruta) {
  const fila = await db.get('SELECT datos, actualizado FROM festivos_cache WHERE clave = ?', clave);
  if (!caducado(fila)) return JSON.parse(fila.datos);
  try {
    const r = await fetch(`${API}${ruta}`, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
    if (r.status === 204 || r.status === 404) throw new HttpError(404, 'No hay festivos para ese país');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const datos = await r.json();
    await db.run(`INSERT INTO festivos_cache (clave, datos, actualizado) VALUES (?, ?, ?)
      ON CONFLICT(clave) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado`, clave, JSON.stringify(datos), new Date().toISOString());
    return datos;
  } catch (err) {
    if (fila) return JSON.parse(fila.datos);
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, 'No se pudieron descargar los festivos. ¿Hay conexión a internet?');
  }
}

async function paises() {
  const lista = await conCache('paises', '/AvailableCountries');
  return lista
    .map((p) => ({ codigo: p.countryCode, nombre: nombrePais(p.countryCode) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

const festivosAnio = (pais, anio) => conCache(`${pais}:${anio}`, `/PublicHolidays/${anio}/${pais}`);

// Regiones con festivos propios, sacadas de los festivos del año en curso
async function regiones(pais) {
  const anio = Number(ahoraISO().slice(0, 4));
  const codigos = new Set();
  for (const f of await festivosAnio(pais, anio)) for (const c of f.counties || []) codigos.add(c);
  if (pais === 'ES') for (const c of Object.keys(REGIONES_ES)) codigos.add(c);
  return [...codigos]
    .map((c) => ({ codigo: c, nombre: REGIONES_ES[c] || c }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

function leerLocales(texto) {
  try {
    const l = JSON.parse(texto || '[]');
    return Array.isArray(l) ? l : [];
  } catch { return []; }
}

export async function configFestivos(userId) {
  const u = (await db.get('SELECT festivos_pais, festivos_region, festivos_locales FROM usuarios WHERE id = ?', userId)) || {};
  return {
    // Por defecto España: los abogados son españoles y así ven los nacionales sin configurar nada
    pais: u.festivos_pais ?? 'ES',
    region: u.festivos_region || '',
    locales: leerLocales(u.festivos_locales),
  };
}

// Festivos del abogado para los años pedidos: [{ fecha, nombre, ambito: nacional|autonomico|local }]
async function festivosDe(userId, anios) {
  const cfg = await configFestivos(userId);
  const salida = [];
  let error = null;
  if (cfg.pais) {
    for (const anio of anios) {
      try {
        for (const f of await festivosAnio(cfg.pais, anio)) {
          if (!(f.types || []).includes('Public')) continue;
          const nacional = f.global || !f.counties?.length;
          if (!nacional && !(cfg.region && f.counties.includes(cfg.region))) continue;
          salida.push({ fecha: f.date, nombre: f.localName || f.name, nombre_en: f.name, ambito: nacional ? 'nacional' : 'autonomico' });
        }
      } catch (err) { error = err.message; }
    }
  }
  for (const l of cfg.locales) {
    if (anios.includes(Number(l.fecha.slice(0, 4)))) salida.push({ fecha: l.fecha, nombre: l.nombre || 'Festivo local', ambito: 'local' });
  }
  // Un mismo día puede salir dos veces (p. ej. Jueves Santo nacional y autonómico): se deja uno
  const vistos = new Set();
  const unicos = salida.filter((f) => { const k = `${f.fecha}|${f.nombre}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
  return { festivos: unicos.sort((a, b) => a.fecha.localeCompare(b.fecha)), error };
}

export const festivosRouter = Router();

festivosRouter.get('/festivos', async (req, res) => {
  const anios = String(req.query.anios || ahoraISO().slice(0, 4)).split(',').map(Number)
    .filter((a) => Number.isInteger(a) && a >= 1990 && a <= 2100).slice(0, 3);
  if (!anios.length) throw new HttpError(400, 'Año no válido');
  res.json(await festivosDe(req.user.id, anios));
});

festivosRouter.get('/festivos/config', async (req, res) => {
  const cfg = await configFestivos(req.user.id);
  let lista = [];
  let regs = [];
  let error = null;
  try {
    lista = await paises();
    if (cfg.pais) regs = await regiones(cfg.pais);
  } catch (err) { error = err.message; }
  if (!lista.some((p) => p.codigo === 'ES')) lista.unshift({ codigo: 'ES', nombre: 'España' });
  if (!regs.length && cfg.pais === 'ES') regs = Object.entries(REGIONES_ES).map(([codigo, nombre]) => ({ codigo, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  res.json({ ...cfg, paises: lista, regiones: regs, error });
});

festivosRouter.get('/festivos/regiones', async (req, res) => {
  const pais = String(req.query.pais || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(pais)) throw new HttpError(400, 'País no válido');
  res.json(await regiones(pais).catch(() => (pais === 'ES' ? Object.entries(REGIONES_ES).map(([codigo, nombre]) => ({ codigo, nombre })) : [])));
});

festivosRouter.put('/festivos/config', async (req, res) => {
  const { pais = '', region = '', locales = [] } = req.body || {};
  if (pais && !/^[A-Z]{2}$/.test(pais)) throw new HttpError(400, 'País no válido');
  if (region && (!/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(region) || !region.startsWith(`${pais}-`))) throw new HttpError(400, 'Región no válida');
  if (!Array.isArray(locales) || locales.length > MAX_LOCALES) throw new HttpError(400, `Puedes añadir hasta ${MAX_LOCALES} festivos locales`);
  const limpios = [];
  for (const l of locales) {
    const fecha = String(l?.fecha || '');
    const nombre = String(l?.nombre || '').trim().slice(0, 80);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) throw new HttpError(400, 'Hay un festivo local con una fecha no válida');
    if (!limpios.some((x) => x.fecha === fecha)) limpios.push({ fecha, nombre: nombre || 'Festivo local' });
  }
  limpios.sort((a, b) => a.fecha.localeCompare(b.fecha));
  await db.run('UPDATE usuarios SET festivos_pais = ?, festivos_region = ?, festivos_locales = ? WHERE id = ?', pais, pais ? region : '', JSON.stringify(limpios), req.user.id);
  res.json(await configFestivos(req.user.id));
});
