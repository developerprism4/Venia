// Archivos (documentos de clientes, plantillas propias y documentos generados).
// Con SUPABASE_URL y SUPABASE_SERVICE_KEY van a Supabase Storage, en un bucket privado:
// nadie puede descargarlos directamente; solo este servidor, tras comprobar el propietario.
// Sin esas claves se guardan en la carpeta data/uploads del ordenador.
import { mkdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { ROOT } from './db.js';

const URL_SB = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const CLAVE = process.env.SUPABASE_SERVICE_KEY || '';
const BUCKET = process.env.SUPABASE_BUCKET || 'venia';
const LOCAL = join(process.env.DATA_DIR || join(ROOT, 'data'), 'uploads');
export const enSupabase = !!(URL_SB && CLAVE);

// Ruta segura dentro del almacén: «<usuario>/<archivo>» sin «..» ni barras raras
const limpiar = (ruta) => String(ruta).split('/').filter((p) => p && p !== '.' && p !== '..').map((p) => p.replace(/[^\w.-]/g, '_')).join('/');
const cabeceras = (extra = {}) => ({ Authorization: `Bearer ${CLAVE}`, apikey: CLAVE, ...extra });
const urlObjeto = (ruta) => `${URL_SB}/storage/v1/object/${BUCKET}/${limpiar(ruta).split('/').map(encodeURIComponent).join('/')}`;

async function fallo(r, que) {
  let detalle = '';
  try { detalle = (await r.json())?.message || ''; } catch { /* sin cuerpo */ }
  return new Error(`Almacén de archivos (${que}): ${r.status} ${detalle}`.trim());
}

// Crea el bucket privado si no existe (al arrancar)
export async function iniciarAlmacen() {
  if (!enSupabase) {
    await mkdir(LOCAL, { recursive: true });
    return 'disco local';
  }
  const r = await fetch(`${URL_SB}/storage/v1/bucket/${BUCKET}`, { headers: cabeceras() });
  if (r.status === 200) return `Supabase Storage (${BUCKET})`;
  const c = await fetch(`${URL_SB}/storage/v1/bucket`, {
    method: 'POST',
    headers: cabeceras({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
  });
  if (!c.ok) {
    // Si otro proceso lo acaba de crear, Supabase responde «already exists» (con 400 o 409): vale igual
    const texto = await c.text();
    if (!/already exists/i.test(texto) && c.status !== 409) throw new Error(`Almacén de archivos (crear bucket): ${c.status} ${texto.slice(0, 200)}`);
  }
  return `Supabase Storage (${BUCKET})`;
}

export async function guardarArchivo(ruta, buffer, tipo = 'application/octet-stream') {
  if (!enSupabase) {
    const destino = join(LOCAL, limpiar(ruta));
    await mkdir(dirname(destino), { recursive: true });
    await writeFile(destino, buffer);
    return;
  }
  const r = await fetch(urlObjeto(ruta), {
    method: 'POST',
    headers: cabeceras({ 'Content-Type': tipo, 'x-upsert': 'true', 'cache-control': 'no-cache' }),
    body: buffer,
  });
  if (!r.ok) throw await fallo(r, 'subir');
}

// Devuelve el contenido o null si no existe
export async function leerArchivo(ruta) {
  if (!enSupabase) {
    try { return await readFile(join(LOCAL, limpiar(ruta))); } catch { return null; }
  }
  const r = await fetch(urlObjeto(ruta), { headers: cabeceras() });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw await fallo(r, 'descargar');
  return Buffer.from(await r.arrayBuffer());
}

// Borra sin lanzar error (un archivo que ya no está no impide nada)
export async function borrarArchivos(rutas) {
  const lista = rutas.filter(Boolean).map(limpiar);
  if (!lista.length) return;
  if (!enSupabase) {
    await Promise.all(lista.map((p) => unlink(join(LOCAL, p)).catch(() => {})));
    return;
  }
  try {
    const r = await fetch(`${URL_SB}/storage/v1/object/${BUCKET}`, {
      method: 'DELETE',
      headers: cabeceras({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefixes: lista }),
    });
    if (!r.ok) console.error((await fallo(r, 'borrar')).message);
  } catch (e) {
    console.error('Almacén de archivos (borrar):', e.message);
  }
}
