import { Router } from 'express';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { db, tx } from './db.js';
import { PROFILE_FIELDS, AVISOS_FIELDS, CLAVES_APARTADOS, ENTITIES, META_FIELDS } from './schema.js';
import { HttpError, ZONA } from './util.js';
import { smtpConfigurado, transporte } from './avisos.js';
import { COOKIE_SOPORTE, accesoDeCookie, conSoporte, sinSoporte, quitarCookieSoporte } from './soporte.js';

const scryptAsync = promisify(scrypt);
const SESION_DIAS = 30;
const COOKIE = 'sid';

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [, saltHex, hashHex] = String(stored).split('$');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setSessionCookie(req, res, token, maxAgeSec) {
  const secure = req.secure ? '; Secure' : '';
  res.append('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure}`);
}

async function crearSesion(req, res, userId) {
  const token = randomBytes(32).toString('hex');
  const expires = Date.now() + SESION_DIAS * 86400_000;
  await db.run('INSERT INTO sesiones (token, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expires);
  await db.run('DELETE FROM sesiones WHERE expires_at < ?', Date.now());
  setSessionCookie(req, res, token, SESION_DIAS * 86400);
}

const PERFIL_COLS = ['id', 'email', ...PROFILE_FIELDS.map((f) => f.name), ...AVISOS_FIELDS.map((f) => f.name)];

export const TEMAS = ['claro', 'oscuro'];
export const IDIOMAS = ['es', 'en'];

// Columnas que se pueden mostrar en el listado de cada entidad (no las líneas de factura ni los campos internos)
export const columnasPosibles = (entidad) => (ENTITIES[entidad] ? [...ENTITIES[entidad].fields.filter((f) => f.type !== 'lines' && !f.soloEnlace), ...META_FIELDS] : []).map((f) => f.name);

// Lista de columnas válida (sin repetidas ni desconocidas) o null si no queda ninguna
function columnasValidas(entidad, lista) {
  if (!Array.isArray(lista)) return null;
  const posibles = new Set(columnasPosibles(entidad));
  const out = [...new Set(lista.map(String))].filter((c) => posibles.has(c)).slice(0, 30);
  return out.length ? out : null;
}

// Preferencias del abogado: apartados ocultos, tema de color, idioma y columnas de los listados
export function leerPreferencias(texto) {
  let p = {};
  try { p = JSON.parse(texto || '{}') || {}; } catch { /* se usan los valores por defecto */ }
  return {
    ocultos: Array.isArray(p.ocultos) ? p.ocultos.filter((c) => CLAVES_APARTADOS.has(c)) : [],
    tema: TEMAS.includes(p.tema) ? p.tema : 'claro', // quien tuviera «sistema» (ya no existe) pasa a claro
    idioma: IDIOMAS.includes(p.idioma) ? p.idioma : 'es',
    // Ya ha visto (o saltado) el recorrido de bienvenida
    tutorial: !!p.tutorial,
    columnas: Object.fromEntries(Object.entries(p.columnas && typeof p.columnas === 'object' ? p.columnas : {})
      .map(([e, l]) => [e, ENTITIES[e] ? columnasValidas(e, l) : null]).filter(([, l]) => l)),
  };
}

export async function getPerfil(userId) {
  const u = await db.get(`SELECT ${PERFIL_COLS.join(', ')}, preferencias, foto_v, es_admin FROM usuarios WHERE id = ?`, userId);
  if (u) {
    u.preferencias = leerPreferencias(u.preferencias);
    u.foto_v = u.foto_v || 0; // 0 = sin foto; si no, versión para que el navegador no use una copia antigua
    u.es_admin = !!u.es_admin;
  }
  return u;
}

// Sesión válida de una cuenta activa (una cuenta desactivada no puede usar sus sesiones).
// Si es un administrador con un acceso de soporte en curso (cookie «sop»), actúa como el abogado.
async function usuarioDeSesion(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE];
  if (!token) return null;
  const row = await db.get(`SELECT s.user_id, u.es_admin FROM sesiones s JOIN usuarios u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ? AND COALESCE(u.activo, 1) = 1`, token, Date.now());
  if (!row) return null;
  if (row.es_admin && cookies[COOKIE_SOPORTE]) {
    const a = await accesoDeCookie(cookies[COOKIE_SOPORTE], row.user_id);
    if (a) {
      return {
        id: a.user_id, token, admin: false,
        soporte: { accesoId: a.id, adminId: row.user_id, adminNombre: a.admin_nombre, usuarioNombre: a.usuario_nombre, usuarioEmail: a.usuario_email, hasta: Number(a.hasta) },
      };
    }
  }
  // La cookie de soporte ya no vale (terminado, caducado…): se vuelve a la cuenta propia y se avisa a la app
  return { id: row.user_id, token, admin: !!row.es_admin, soporteTerminado: !!cookies[COOKIE_SOPORTE] };
}

function avisarFinSoporte(s, req, res) {
  if (!s?.soporteTerminado) return;
  quitarCookieSoporte(req, res);
  res.setHeader('X-Soporte-Fin', '1');
}

// Perfil tal como lo ve quien está usando la sesión (con un acceso de soporte nunca es administrador)
async function perfilDeSesion(s) {
  const u = await getPerfil(s.id);
  if (u) {
    u.es_admin = s.admin;
    if (s.soporte) u.soporte = { adminNombre: s.soporte.adminNombre, hasta: s.soporte.hasta };
  }
  return u;
}

// ----- Altas por invitación -----
// Solo puede darse de alta quien tenga una invitación (enlace de un solo uso, ligado a su email).
// Excepción: el primer usuario de Venia, que queda como administrador.
// REGISTRO_SIN_INVITACION=1 abre el registro a cualquiera (solo para pruebas).
export const huella = (token) => createHash('sha256').update(String(token)).digest('hex');
const registroLibre = async () => process.env.REGISTRO_SIN_INVITACION === '1' || !(await db.get('SELECT 1 FROM usuarios LIMIT 1'));

// Invitación vigente a partir del token del enlace
async function invitacionVigente(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.get('SELECT * FROM invitaciones WHERE token_hash = ? AND usada IS NULL AND revocada = 0 AND caduca > ?', huella(token), Date.now());
}

// Middleware: exige sesión válida y deja el usuario en req.user
export async function requireAuth(req, res, next) {
  const s = await usuarioDeSesion(req);
  if (!s) return next(new HttpError(401, 'Sesión no iniciada'));
  avisarFinSoporte(s, req, res);
  req.user = { id: s.id, admin: s.admin, soporte: s.soporte || null };
  req.sessionToken = s.token;
  // Con un acceso de soporte, lo que se cree, cambie o borre queda en el historial del abogado
  if (s.soporte) return conSoporte(req, res, { userId: s.id, accesoId: s.soporte.accesoId, adminNombre: s.soporte.adminNombre }, next);
  next();
}

// Middleware: solo administradores
export function requireAdmin(req, _res, next) {
  if (!req.user?.admin) return next(new HttpError(403, 'Solo un administrador puede hacer esto'));
  next();
}

// Freno sencillo a intentos de contraseña por fuerza bruta.
const intentos = new Map();
function comprobarIntentos(clave) {
  const ahora = Date.now();
  const reg = intentos.get(clave);
  if (reg && reg.hasta > ahora && reg.n >= 10) {
    throw new HttpError(429, 'Demasiados intentos. Espera unos minutos.');
  }
}
function fallo(clave) {
  const ahora = Date.now();
  const reg = intentos.get(clave);
  if (!reg || reg.hasta < ahora) intentos.set(clave, { n: 1, hasta: ahora + 15 * 60_000 });
  else reg.n++;
}

const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export const authRouter = Router();

// Estado inicial de la app: si el registro está abierto sin invitación (solo el primer usuario) y, si hay sesión, el usuario.
authRouter.get('/config', async (req, res) => {
  const s = await usuarioDeSesion(req);
  avisarFinSoporte(s, req, res);
  res.json({ registroAbierto: await registroLibre(), zona: ZONA, usuario: s ? await perfilDeSesion(s) : null });
});

// Datos de una invitación para rellenar el formulario de alta
authRouter.get('/invitacion/:token', async (req, res) => {
  const inv = await invitacionVigente(req.params.token);
  if (!inv) throw new HttpError(404, 'Esta invitación no es válida o ha caducado. Pide una nueva a quien te invitó.');
  res.json({ email: inv.email });
});

authRouter.post('/registro', async (req, res) => {
  const nombre = String(req.body?.nombre || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const libre = await registroLibre();
  const inv = libre ? null : await invitacionVigente(String(req.body?.invitacion || ''));
  if (!libre && !inv) throw new HttpError(403, 'Para crear una cuenta necesitas una invitación. Pídesela al administrador de Venia.');
  if (inv && inv.email !== email) throw new HttpError(403, 'Esta invitación es para otro email');
  if (!nombre) throw new HttpError(400, 'Indica tu nombre');
  if (!emailValido(email)) throw new HttpError(400, 'Email no válido');
  if (password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  if (await db.get('SELECT 1 FROM usuarios WHERE email = ?', email)) {
    throw new HttpError(409, 'Ya existe una cuenta con ese email');
  }
  const hash = await hashPassword(password);
  // El primer usuario de Venia es el administrador
  const primero = !(await db.get('SELECT 1 FROM usuarios LIMIT 1'));
  const id = await tx(async () => {
    const r = await db.run(`INSERT INTO usuarios (email, password_hash, nombre, avisos_hora, avisos_dias, activo, es_admin, ultimo_acceso)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)`, email, hash, nombre, '08:00', 3, primero ? 1 : 0, new Date().toISOString());
    if (inv) await db.run('UPDATE invitaciones SET usada = ? WHERE id = ?', new Date().toISOString(), inv.id);
    return Number(r.lastInsertRowid);
  });
  await crearSesion(req, res, id);
  res.status(201).json(await getPerfil(id));
});

authRouter.post('/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const clave = `${req.ip}|${email}`;
  comprobarIntentos(clave);
  const user = await db.get('SELECT id, password_hash, activo FROM usuarios WHERE email = ?', email);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    fallo(clave);
    throw new HttpError(401, 'Email o contraseña incorrectos');
  }
  intentos.delete(clave);
  if (user.activo === 0) throw new HttpError(403, 'Esta cuenta está desactivada. Habla con el administrador de Venia.');
  await db.run('UPDATE usuarios SET ultimo_acceso = ? WHERE id = ?', new Date().toISOString(), user.id);
  await crearSesion(req, res, user.id);
  res.json(await getPerfil(user.id));
});

// ----- ¿Has olvidado tu contraseña? -----
// Enlace de un solo uso, válido 1 hora, que se envía por email (o que genera un administrador).
const HORAS_RESTABLECER = 1;
const baseUrl = (req) => (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

export async function crearRestablecimiento(req, userId) {
  const token = randomBytes(32).toString('hex');
  await db.run('UPDATE restablecimientos SET usado = ? WHERE user_id = ? AND usado IS NULL', 'anulado', userId);
  await db.run('INSERT INTO restablecimientos (user_id, token_hash, caduca) VALUES (?, ?, ?)', userId, huella(token), Date.now() + HORAS_RESTABLECER * 3600_000);
  return `${baseUrl(req)}/#/restablecer?token=${token}`;
}

async function restablecimientoVigente(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return db.get(`SELECT r.id, r.user_id, u.email FROM restablecimientos r JOIN usuarios u ON u.id = r.user_id
    WHERE r.token_hash = ? AND r.usado IS NULL AND r.caduca > ? AND COALESCE(u.activo, 1) = 1`, huella(token), Date.now());
}

authRouter.post('/olvido', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!emailValido(email)) throw new HttpError(400, 'Email no válido');
  const clave = `olvido|${req.ip}`;
  comprobarIntentos(clave);
  fallo(clave); // cuenta cada petición: como mucho 10 cada 15 minutos por dirección
  if (!smtpConfigurado()) {
    throw new HttpError(503, 'El envío de correos de Venia todavía no está configurado. Pide al administrador un enlace para cambiar la contraseña.');
  }
  const u = await db.get('SELECT id, nombre FROM usuarios WHERE email = ? AND COALESCE(activo, 1) = 1', email);
  // La respuesta es la misma exista o no la cuenta, para no revelar qué emails están dados de alta
  if (u) {
    const enlace = await crearRestablecimiento(req, u.id);
    try {
      await transporte().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'Cambiar tu contraseña',
        text: `Hola ${u.nombre || ''}:\n\nPara poner una contraseña nueva en Venia, abre este enlace (caduca en ${HORAS_RESTABLECER} hora y solo se puede usar una vez):\n${enlace}\n\nSi no lo has pedido tú, ignora este mensaje: tu contraseña no cambia.\n`,
        html: `<p>Hola ${String(u.nombre || '').replace(/[<>&"]/g, '')}:</p>
          <p>Para poner una contraseña nueva en <strong>Venia</strong>, pulsa aquí:</p>
          <p><a href="${enlace}">Cambiar mi contraseña</a></p>
          <p style="color:#555">El enlace caduca en ${HORAS_RESTABLECER} hora y solo se puede usar una vez. Si no lo has pedido tú, ignora este mensaje: tu contraseña no cambia.</p>`,
      });
    } catch (e) {
      console.error('No se pudo enviar el email para cambiar la contraseña:', e.message);
      throw new HttpError(502, 'No se pudo enviar el email. Inténtalo más tarde o pide ayuda al administrador.');
    }
  }
  res.json({ ok: true });
});

authRouter.get('/restablecer/:token', async (req, res) => {
  const r = await restablecimientoVigente(req.params.token);
  if (!r) throw new HttpError(404, 'Este enlace no es válido o ha caducado. Pide uno nuevo.');
  res.json({ email: r.email });
});

authRouter.post('/restablecer', async (req, res) => {
  const password = String(req.body?.password || '');
  if (password.length < 8) throw new HttpError(400, 'La contraseña debe tener al menos 8 caracteres');
  const r = await restablecimientoVigente(String(req.body?.token || ''));
  if (!r) throw new HttpError(404, 'Este enlace no es válido o ha caducado. Pide uno nuevo.');
  const hash = await hashPassword(password);
  await tx(async () => {
    await db.run('UPDATE usuarios SET password_hash = ?, ultimo_acceso = ? WHERE id = ?', hash, new Date().toISOString(), r.user_id);
    await db.run('UPDATE restablecimientos SET usado = ? WHERE id = ?', new Date().toISOString(), r.id);
    // Con la contraseña nueva se cierran todas las sesiones abiertas
    await db.run('DELETE FROM sesiones WHERE user_id = ?', r.user_id);
  });
  await crearSesion(req, res, r.user_id);
  res.json(await getPerfil(r.user_id));
});

authRouter.post('/logout', async (req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) await db.run('DELETE FROM sesiones WHERE token = ?', token);
  setSessionCookie(req, res, '', 0);
  quitarCookieSoporte(req, res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(await perfilDeSesion(req.user));
});

authRouter.put('/me', requireAuth, async (req, res) => {
  const body = req.body || {};
  const sets = [];
  const vals = [];
  for (const f of [...PROFILE_FIELDS, ...AVISOS_FIELDS]) {
    if (!(f.name in body)) continue;
    let v = body[f.name];
    if (f.type === 'checkbox') v = v ? 1 : 0;
    else if (f.type === 'number') v = v === '' || v == null ? null : Math.max(0, Math.min(60, Math.round(Number(v)) || 0));
    else if (f.type === 'time') v = /^\d{2}:\d{2}$/.test(v) ? v : '08:00';
    else v = String(v ?? '').trim() || null;
    if (f.required && !v) throw new HttpError(400, `El campo «${f.label}» es obligatorio`);
    if (f.type === 'email' && v && !emailValido(v)) throw new HttpError(400, `«${f.label}» no es un email válido`);
    sets.push(`${f.name} = ?`);
    vals.push(v);
  }
  if (sets.length) await db.run(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = ?`, ...vals, req.user.id);
  res.json(await getPerfil(req.user.id));
});

// Preferencias: se puede mandar solo lo que cambia (apartados ocultos, tema o idioma)
authRouter.put('/preferencias', requireAuth, async (req, res) => {
  const body = req.body || {};
  const fila = await db.get('SELECT preferencias FROM usuarios WHERE id = ?', req.user.id);
  const p = leerPreferencias(fila?.preferencias);
  if ('ocultos' in body) {
    if (!Array.isArray(body.ocultos)) throw new HttpError(400, 'Formato de preferencias no válido');
    p.ocultos = [...new Set(body.ocultos.map(String).filter((c) => CLAVES_APARTADOS.has(c)))];
  }
  if ('tema' in body) {
    if (!TEMAS.includes(body.tema)) throw new HttpError(400, 'Tema no válido');
    p.tema = body.tema;
  }
  if ('idioma' in body) {
    if (!IDIOMAS.includes(body.idioma)) throw new HttpError(400, 'Idioma no válido');
    p.idioma = body.idioma;
  }
  if ('tutorial' in body) p.tutorial = !!body.tutorial;
  // Columnas de un listado: { entidad, campos } (campos null = volver a las de serie)
  if ('columnas' in body) {
    const { entidad, campos } = body.columnas || {};
    if (!ENTITIES[entidad]) throw new HttpError(400, 'Listado no válido');
    if (campos == null) delete p.columnas[entidad];
    else {
      const l = columnasValidas(entidad, campos);
      if (!l) throw new HttpError(400, 'Elige al menos una columna');
      p.columnas[entidad] = l;
    }
  }
  if (!['ocultos', 'tema', 'idioma', 'columnas', 'tutorial'].some((k) => k in body)) throw new HttpError(400, 'Formato de preferencias no válido');
  await db.run('UPDATE usuarios SET preferencias = ? WHERE id = ?', JSON.stringify(p), req.user.id);
  res.json(await getPerfil(req.user.id));
});

// Foto de perfil. El navegador la recorta y la reduce (cuadrada, unos 256 px) antes de enviarla.
const FOTO_MAX = 400 * 1024;
const FIRMAS = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

authRouter.get('/foto', requireAuth, async (req, res) => {
  const u = await db.get('SELECT foto FROM usuarios WHERE id = ?', req.user.id);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(u?.foto || '');
  if (!m) throw new HttpError(404, 'Sin foto');
  res.setHeader('Content-Type', m[1]);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(Buffer.from(m[2], 'base64'));
});

authRouter.put('/foto', requireAuth, async (req, res) => {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.imagen || ''));
  if (!m) throw new HttpError(400, 'La foto debe ser una imagen JPG, PNG o WebP');
  const bytes = Buffer.from(m[2], 'base64');
  if (bytes.length > FOTO_MAX) throw new HttpError(413, 'La foto es demasiado grande');
  if (!FIRMAS[m[1]](bytes)) throw new HttpError(400, 'El archivo no es una imagen válida');
  await db.run('UPDATE usuarios SET foto = ?, foto_v = ? WHERE id = ?', `data:${m[1]};base64,${bytes.toString('base64')}`, Date.now(), req.user.id);
  res.json(await getPerfil(req.user.id));
});

authRouter.delete('/foto', requireAuth, async (req, res) => {
  await db.run('UPDATE usuarios SET foto = NULL, foto_v = 0 WHERE id = ?', req.user.id);
  res.json(await getPerfil(req.user.id));
});

// Cerrar sesión en todos los dispositivos (también en este)
authRouter.post('/cerrar-todas', requireAuth, sinSoporte, async (req, res) => {
  const r = await db.run('DELETE FROM sesiones WHERE user_id = ?', req.user.id);
  setSessionCookie(req, res, '', 0);
  res.json({ ok: true, cerradas: Number(r.changes) });
});

authRouter.put('/password', requireAuth, sinSoporte, async (req, res) => {
  const actual = String(req.body?.actual || '');
  const nueva = String(req.body?.nueva || '');
  if (nueva.length < 8) throw new HttpError(400, 'La nueva contraseña debe tener al menos 8 caracteres');
  const user = await db.get('SELECT password_hash FROM usuarios WHERE id = ?', req.user.id);
  if (!(await verifyPassword(actual, user.password_hash))) throw new HttpError(400, 'La contraseña actual no es correcta');
  await db.run('UPDATE usuarios SET password_hash = ? WHERE id = ?', await hashPassword(nueva), req.user.id);
  // Cierra el resto de sesiones abiertas
  await db.run('DELETE FROM sesiones WHERE user_id = ? AND token != ?', req.user.id, req.sessionToken);
  res.json({ ok: true });
});
