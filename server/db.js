// Base de datos: PostgreSQL en Supabase.
// Las tablas viven en su propio esquema (por defecto «venia»), no en «public»: así no quedan
// expuestas por la API REST automática de Supabase y solo se accede a ellas desde este servidor.
//
// API (asíncrona), con «?» como marcador de parámetros:
//   await db.get(sql, ...params)  → primera fila o undefined
//   await db.all(sql, ...params)  → todas las filas
//   await db.run(sql, ...params)  → { changes, lastInsertRowid }
//   await tx(async () => { ... }) → todo lo que se haga dentro va en una transacción
import pg from 'pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENTITIES, PROFILE_FIELDS, AVISOS_FIELDS, SQL_TYPE } from './schema.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const URL_BD = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;
if (!URL_BD) {
  console.error('\nFalta SUPABASE_DB_URL en el archivo .env (cadena de conexión de Supabase).\n');
  process.exit(1);
}
export const ESQUEMA = (process.env.DB_ESQUEMA || 'venia').replace(/[^a-z0-9_]/gi, '');

// COUNT(*) y SUM() de Postgres llegan como texto (bigint/numeric): se convierten a número
pg.types.setTypeParser(20, (v) => (v == null ? null : Number(v)));
pg.types.setTypeParser(1700, (v) => (v == null ? null : Number(v)));

const pool = new pg.Pool({
  connectionString: URL_BD,
  // Supabase exige conexión cifrada
  ssl: /localhost|127\.0\.0\.1/.test(URL_BD) ? false : { rejectUnauthorized: false },
  max: Number(process.env.DB_CONEXIONES || 5),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
});
pool.on('error', (e) => console.error('Base de datos:', e.message));

// Conexión del pool ya situada en el esquema de Venia (se fija una vez por conexión)
async function conexion() {
  const c = await pool.connect();
  if (!c.veniaEsquema) {
    try {
      await c.query(`SET search_path TO "${ESQUEMA}"`);
      c.veniaEsquema = true;
    } catch (e) {
      c.release(true);
      throw e;
    }
  }
  return c;
}

const contexto = new AsyncLocalStorage(); // conexión de la transacción en curso

// Pasa los «?» a $1, $2… (sin tocar los que estén dentro de comillas) y adapta lo propio de SQLite
function adaptar(sql) {
  let n = 0;
  let out = '';
  let enComillas = false;
  for (const ch of sql) {
    if (ch === "'") enComillas = !enComillas;
    out += ch === '?' && !enComillas ? `$${++n}` : ch;
  }
  return out.replace(/(\w+(?:\.\w+)?) COLLATE NOCASE/g, 'lower($1)');
}

async function consulta(sql, params) {
  const valores = params.map((p) => (typeof p === 'boolean' ? (p ? 1 : 0) : p));
  const enTx = contexto.getStore();
  if (enTx) return enTx.query(adaptar(sql), valores);
  const c = await conexion();
  try {
    return await c.query(adaptar(sql), valores);
  } finally {
    c.release();
  }
}

// Marca de tiempo «AAAA-MM-DD HH:MM:SS» en UTC (el mismo formato que tenía SQLite)
export const AHORA_SQL = `to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS')`;

export const db = {
  async get(sql, ...params) { return (await consulta(sql, params)).rows[0]; },
  async all(sql, ...params) { return (await consulta(sql, params)).rows; },
  async run(sql, ...params) {
    // Los INSERT devuelven la fila creada para conocer su id
    const conRetorno = /^\s*insert\b/i.test(sql) && !/\breturning\b/i.test(sql) ? `${sql} RETURNING *` : sql;
    const r = await consulta(conRetorno, params);
    return { changes: r.rowCount, lastInsertRowid: r.rows?.[0]?.id };
  },
  async exec(sql) {
    const enTx = contexto.getStore();
    if (enTx) return enTx.query(sql);
    const c = await conexion();
    try { return await c.query(sql); } finally { c.release(); }
  },
};

// Varias consultas a la vez: en paralelo fuera de una transacción; dentro, una tras otra
// (una transacción usa una sola conexión y Postgres no admite consultas simultáneas en ella).
export async function aLaVez(tareas) {
  if (!contexto.getStore()) return Promise.all(tareas.map((t) => t()));
  const out = [];
  for (const t of tareas) out.push(await t());
  return out;
}

// Ejecuta fn dentro de una transacción (las consultas de dentro usan su misma conexión).
export async function tx(fn) {
  if (contexto.getStore()) return fn(); // ya dentro de una transacción
  const cliente = await conexion();
  try {
    await cliente.query('BEGIN');
    const r = await contexto.run(cliente, fn);
    await cliente.query('COMMIT');
    return r;
  } catch (e) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

// ----- Creación y migración automática del esquema -----
const TIPO_PG = { TEXT: 'text', REAL: 'double precision', INTEGER: 'integer' };
const tipoPg = (f) => TIPO_PG[SQL_TYPE[f.type] || 'TEXT'] || 'text';

async function columnas(tabla) {
  const filas = await db.all('SELECT column_name FROM information_schema.columns WHERE table_schema = ? AND table_name = ?', ESQUEMA, tabla);
  return new Set(filas.map((c) => c.column_name));
}

// Añade las columnas que falten según schema.js: se pueden añadir campos sin perder datos
async function ensureColumns(tabla, campos) {
  const cols = await columnas(tabla);
  for (const f of campos) {
    if (!cols.has(f.name)) await db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${f.name} ${tipoPg(f)}`);
  }
}

export async function iniciarBD() {
  await pool.query(`CREATE SCHEMA IF NOT EXISTS "${ESQUEMA}"`);
  // Supabase da acceso a los roles de su API REST en los esquemas nuevos: aquí se les retira
  await pool.query(`REVOKE ALL ON SCHEMA "${ESQUEMA}" FROM anon, authenticated`).catch(() => {});
  await pool.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA "${ESQUEMA}" REVOKE ALL ON TABLES FROM anon, authenticated`).catch(() => {});
  await db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      email text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      avisos_ultimo text,
      created_at text NOT NULL DEFAULT ${AHORA_SQL}
    );
    CREATE TABLE IF NOT EXISTS sesiones (
      token text PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      expires_at bigint NOT NULL
    );
    CREATE TABLE IF NOT EXISTS plantillas (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      nombre text NOT NULL,
      descripcion text,
      categoria text,
      archivo text NOT NULL,
      created_at text NOT NULL DEFAULT ${AHORA_SQL}
    );
    -- Citas importadas del calendario de Outlook o Google (solo lectura; se reemplazan en cada sincronización)
    CREATE TABLE IF NOT EXISTS eventos_externos (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      uid text,
      titulo text NOT NULL,
      lugar text,
      inicio text NOT NULL,
      fin text,
      todo_el_dia integer NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_eventos_externos_user ON eventos_externos(user_id, inicio);
    -- Invitaciones para darse de alta: enlace de un solo uso (aquí solo se guarda su huella, no el enlace)
    CREATE TABLE IF NOT EXISTS invitaciones (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      email text NOT NULL,
      token_hash text NOT NULL UNIQUE,
      creada_por integer REFERENCES usuarios(id) ON DELETE SET NULL,
      creada text NOT NULL DEFAULT ${AHORA_SQL},
      caduca bigint NOT NULL,
      usada text,
      revocada integer NOT NULL DEFAULT 0
    );
    -- Enlaces para poner una contraseña nueva (de un solo uso; se guarda la huella, no el enlace)
    CREATE TABLE IF NOT EXISTS restablecimientos (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      creado text NOT NULL DEFAULT ${AHORA_SQL},
      caduca bigint NOT NULL,
      usado text
    );
    -- Festivos descargados (datos públicos, compartidos entre abogados)
    CREATE TABLE IF NOT EXISTS festivos_cache (
      clave text PRIMARY KEY,
      datos text NOT NULL,
      actualizado text NOT NULL
    );
  `);
  await ensureColumns('usuarios', [
    ...PROFILE_FIELDS, ...AVISOS_FIELDS, { name: 'avisos_ultimo', type: 'text' },
    // Calendario externo publicado (enlace ICS, secreto) y estado de la última sincronización
    { name: 'outlook_ics_url', type: 'text' }, { name: 'outlook_ultima', type: 'text' }, { name: 'outlook_error', type: 'text' },
    { name: 'calendario_proveedor', type: 'text' },
    // Apartados ocultos, tema e idioma (JSON)
    { name: 'preferencias', type: 'text' },
    // Foto de perfil (data URL pequeña) y su versión para la caché del navegador
    { name: 'foto', type: 'text' }, { name: 'foto_v', type: 'number' },
    { name: 'logo', type: 'text' }, { name: 'logo_v', type: 'number' },
    // Festivos de la agenda: país (ISO), región (p. ej. ES-MD) y festivos del municipio (JSON [{fecha, nombre}])
    { name: 'festivos_pais', type: 'text' }, { name: 'festivos_region', type: 'text' }, { name: 'festivos_locales', type: 'text' },
    // Gestión de cuentas: administrador, cuenta activa y último acceso
    { name: 'es_admin', type: 'checkbox' }, { name: 'activo', type: 'checkbox' }, { name: 'ultimo_acceso', type: 'text' },
    // Correo propio del abogado para enviar facturas y documentos (contraseña y token, cifrados)
    { name: 'correo_proveedor', type: 'text' }, { name: 'correo_email', type: 'text' }, { name: 'correo_nombre', type: 'text' },
    { name: 'correo_firma', type: 'text' }, { name: 'correo_error', type: 'text' },
    { name: 'smtp_host', type: 'text' }, { name: 'smtp_puerto', type: 'number' }, { name: 'smtp_seguro', type: 'checkbox' },
    { name: 'smtp_usuario', type: 'text' }, { name: 'smtp_clave', type: 'text' }, { name: 'ms_token', type: 'text' },
    // Recordatorios automáticos de facturas vencidas: activados y días tras el vencimiento («3,15»)
    { name: 'recordatorios_activos', type: 'checkbox' }, { name: 'recordatorios_dias', type: 'text' },
    // Verificación en dos pasos (app de autenticación): secreto cifrado, códigos de recuperación (huellas)
    { name: 'totp_activo', type: 'checkbox' }, { name: 'totp_secreto', type: 'text' }, { name: 'totp_pendiente', type: 'text' },
    { name: 'totp_recuperacion', type: 'text' }, { name: 'totp_ultimo', type: 'number' },
    // Imágenes de cabecera y pie que se añaden a las plantillas al generarlas (JSON con las imágenes en base64)
    { name: 'franjas', type: 'text' },
  ]);
  // Última vez que se usó cada sesión (para cerrarla por inactividad)
  await ensureColumns('sesiones', [{ name: 'ultima_actividad', type: 'number' }]);
  // Plantilla propia hecha a partir de una de serie (p. ej. una copia editada de la minuta con membrete)
  await ensureColumns('plantillas', [{ name: 'origen', type: 'text' }]);
  // Enlaces para que un cliente suba documentos sin cuenta (se guarda la huella del enlace, no el enlace)
  await db.exec(`
    CREATE TABLE IF NOT EXISTS enlaces_subida (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      cliente_id integer NOT NULL,
      expediente_id integer,
      token_hash text NOT NULL UNIQUE,
      mensaje text,
      creado text NOT NULL DEFAULT ${AHORA_SQL},
      caduca bigint NOT NULL,
      revocado integer NOT NULL DEFAULT 0,
      subidos integer NOT NULL DEFAULT 0,
      ultimo text
    );
    CREATE INDEX IF NOT EXISTS idx_enlaces_subida_cliente ON enlaces_subida(user_id, cliente_id);
    -- Enlaces para que el cliente descargue un documento (se mandan por WhatsApp). Solo se guarda la huella.
    CREATE TABLE IF NOT EXISTS enlaces_descarga (
      id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      documento_id integer NOT NULL,
      token_hash text NOT NULL UNIQUE,
      caduca bigint NOT NULL,
      descargas integer NOT NULL DEFAULT 0
    );
  `);
  await db.exec('UPDATE usuarios SET activo = 1 WHERE activo IS NULL');
  // Si hay usuarios pero ningún administrador (cuentas de antes de existir este papel), lo es el más antiguo
  await db.exec(`UPDATE usuarios SET es_admin = 1 WHERE id = (SELECT min(id) FROM usuarios)
    AND NOT EXISTS (SELECT 1 FROM usuarios WHERE es_admin = 1)`);
  for (const [tabla, def] of Object.entries(ENTITIES)) {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS ${tabla} (
        id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
        user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        created_at text NOT NULL DEFAULT ${AHORA_SQL},
        updated_at text NOT NULL DEFAULT ${AHORA_SQL}
      );
      CREATE INDEX IF NOT EXISTS idx_${tabla}_user ON ${tabla}(user_id);
    `);
    await ensureColumns(tabla, [...def.fields, ...(def.extraColumns || []), { name: 'creado_por', type: 'text' },
      // Si viene de una cita importada de Outlook o Google: proveedor, uid e inicio de esa cita
      ...(['citas', 'plazos', 'juicios'].includes(tabla) ? [{ name: 'origen', type: 'text' }, { name: 'origen_uid', type: 'text' }, { name: 'origen_inicio', type: 'text' }] : [])]);
    await db.exec(`UPDATE ${tabla} t SET creado_por = u.nombre FROM usuarios u WHERE u.id = t.user_id AND t.creado_por IS NULL`);
  }
  // Los clientes sin valor en «activo» se consideran activos
  await db.exec('UPDATE clientes SET activo = 1 WHERE activo IS NULL');
  // Las provisiones de antes de existir «Solicitada» eran todas dinero recibido
  await db.exec("UPDATE provisiones SET estado = 'Recibida' WHERE estado IS NULL");
}

export async function cerrarBD() {
  await pool.end();
}
