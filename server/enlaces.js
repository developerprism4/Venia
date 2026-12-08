// Enlaces para que un cliente suba documentos sin tener cuenta en Venia.
// El abogado crea el enlace desde la ficha del cliente (con un mensaje de lo que necesita) y lo manda por
// email o WhatsApp. El cliente abre /subir.html#<token>, sube fotos o archivos y entran directos en su
// documentación. El enlace caduca, se puede revocar y admite un número máximo de archivos.
// Solo se guarda la huella del enlace (sha256), nunca el enlace.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';
import { db } from './db.js';
import { getOwned } from './crud.js';
import { huella } from './auth.js';
import { subida, crearDocumento, enviarDocumento, TIPOS, MAX_MB } from './documentos.js';
import { smtpConfigurado, transporte } from './avisos.js';
import { HttpError, fechaCorta, ahoraISO } from './util.js';
import { notificar } from './notificaciones.js';

export const MAX_ARCHIVOS_ENLACE = 30;
const nombrePila = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const urlBase = (req) => String(process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

async function enlaceVigente(token) {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(String(token || ''))) return null;
  const e = await db.get('SELECT * FROM enlaces_subida WHERE token_hash = ? AND revocado = 0 AND caduca > ?', huella(token), Date.now());
  if (!e) return null;
  const c = await db.get('SELECT id, nombre FROM clientes WHERE id = ? AND user_id = ?', e.cliente_id, e.user_id);
  return c ? { ...e, cliente: c } : null;
}

// ----- Aviso al abogado (por el correo de Venia): se agrupan los archivos que lleguen en unos minutos -----
const pendientesAviso = new Map(); // enlace id → { userId, cliente, nombres[], timer }
function avisarAbogado(e, nombre) {
  if (!smtpConfigurado()) return;
  const p = pendientesAviso.get(e.id) || { userId: e.user_id, cliente: e.cliente, nombres: [] };
  p.nombres.push(nombre);
  clearTimeout(p.timer);
  p.timer = setTimeout(async () => {
    pendientesAviso.delete(e.id);
    try {
      const u = await db.get('SELECT email, avisos_email, nombre FROM usuarios WHERE id = ?', p.userId);
      const url = String(process.env.APP_URL || '').replace(/\/$/, '');
      const n = p.nombres.length;
      const titulo = `${p.cliente.nombre} ha subido ${n === 1 ? 'un documento' : `${n} documentos`}`;
      const lista = p.nombres.map((x) => `- ${x}`).join('\n');
      await transporte().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: u.avisos_email || u.email,
        subject: titulo,
        text: `${titulo} con el enlace que le enviaste:\n\n${lista}\n\nYa están en su documentación${url ? `: ${url}/#/e/clientes/${p.cliente.id}` : '.'}`,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55"><p><strong>${titulo.replace(/</g, '&lt;')}</strong> con el enlace que le enviaste:</p>
          <ul>${p.nombres.map((x) => `<li>${String(x).replace(/</g, '&lt;')}</li>`).join('')}</ul>
          ${url ? `<p><a href="${url}/#/e/clientes/${p.cliente.id}" style="color:#2563eb">Ver su documentación</a></p>` : ''}</div>`,
      });
    } catch (err) {
      console.error('No se pudo avisar de documentos subidos:', err.message);
    }
  }, 3 * 60_000);
  pendientesAviso.set(e.id, p);
}

// Freno por dirección: como mucho 60 archivos por hora
const subidasIp = new Map();
function frenar(ip) {
  const ahora = Date.now();
  const l = (subidasIp.get(ip) || []).filter((t) => ahora - t < 3600_000);
  if (l.length >= 60) throw new HttpError(429, 'Has subido muchos archivos seguidos. Espera un rato e inténtalo de nuevo.');
  l.push(ahora);
  subidasIp.set(ip, l);
  if (subidasIp.size > 5000) subidasIp.clear();
}

// ===================== Rutas del abogado (con sesión) =====================
export const enlacesRouter = Router();

const vista = (e, req, token) => ({
  id: e.id, cliente_id: e.cliente_id, expediente_id: e.expediente_id, mensaje: e.mensaje, creado: e.creado,
  caduca: Number(e.caduca), subidos: e.subidos, ultimo: e.ultimo, revocado: !!e.revocado,
  vigente: !e.revocado && Number(e.caduca) > Date.now() && e.subidos < MAX_ARCHIVOS_ENLACE,
  ...(token ? { url: `${urlBase(req)}/subir.html#${token}` } : {}),
});

enlacesRouter.get('/clientes/:id/enlaces-subida', async (req, res) => {
  const c = await getOwned('clientes', req.params.id, req.user.id);
  const filas = await db.all('SELECT * FROM enlaces_subida WHERE user_id = ? AND cliente_id = ? ORDER BY id DESC LIMIT 20', req.user.id, c.id);
  res.json(filas.map((e) => vista(e, req)));
});

enlacesRouter.post('/clientes/:id/enlaces-subida', async (req, res) => {
  const c = await getOwned('clientes', req.params.id, req.user.id);
  const b = req.body || {};
  const dias = Math.min(30, Math.max(1, Math.round(Number(b.dias) || 7)));
  let expedienteId = Number(b.expediente_id) || null;
  if (expedienteId) {
    const x = await db.get('SELECT cliente_id FROM expedientes WHERE id = ? AND user_id = ?', expedienteId, req.user.id);
    if (!x) throw new HttpError(400, 'Asunto no válido');
    if (x.cliente_id && x.cliente_id !== c.id) throw new HttpError(400, 'El asunto seleccionado no pertenece a ese cliente');
  } else expedienteId = null;
  const token = randomBytes(32).toString('base64url');
  const r = await db.run('INSERT INTO enlaces_subida (user_id, cliente_id, expediente_id, token_hash, mensaje, caduca) VALUES (?, ?, ?, ?, ?, ?)',
    req.user.id, c.id, expedienteId, huella(token), String(b.mensaje || '').trim().slice(0, 1000) || null, Date.now() + dias * 86400_000);
  const e = await db.get('SELECT * FROM enlaces_subida WHERE id = ?', r.lastInsertRowid);
  res.status(201).json(vista(e, req, token));
});

enlacesRouter.delete('/enlaces-subida/:id', async (req, res) => {
  const r = await db.run('UPDATE enlaces_subida SET revocado = 1 WHERE id = ? AND user_id = ?', Number(req.params.id) || 0, req.user.id);
  if (!r.changes) throw new HttpError(404, 'Enlace no encontrado');
  res.json({ ok: true });
});

// ----- Enlace para que el cliente descargue un documento (para mandarlo por WhatsApp desde el ordenador) -----
const DIAS_DESCARGA = 14;
enlacesRouter.post('/documentos/:id/enlace-descarga', async (req, res) => {
  const d = await getOwned('documentos', req.params.id, req.user.id);
  if (d.url) throw new HttpError(400, 'Este documento es un enlace: compártelo directamente');
  const token = randomBytes(32).toString('base64url');
  const caduca = Date.now() + DIAS_DESCARGA * 86400_000;
  await db.run('INSERT INTO enlaces_descarga (user_id, documento_id, token_hash, caduca) VALUES (?, ?, ?, ?)', req.user.id, d.id, huella(token), caduca);
  res.status(201).json({ url: `${urlBase(req)}/api/publico/descarga/${token}`, caduca, dias: DIAS_DESCARGA });
});

// ===================== Rutas públicas (las usa el cliente, sin sesión) =====================
export const subidaPublicaRouter = Router();

const NO_VALE = 'Este enlace ya no sirve: ha caducado o el despacho lo ha anulado. Pide uno nuevo a tu abogado.';

subidaPublicaRouter.get('/subida/:token', async (req, res) => {
  const e = await enlaceVigente(req.params.token);
  if (!e) throw new HttpError(404, NO_VALE);
  const u = await db.get('SELECT nombre, despacho FROM usuarios WHERE id = ?', e.user_id);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    despacho: u.despacho || u.nombre || '', abogado: u.despacho ? u.nombre : '',
    cliente: nombrePila(e.cliente.nombre), mensaje: e.mensaje || '', caduca: fechaCorta(new Date(Number(e.caduca)).toISOString().slice(0, 10)),
    maxMb: MAX_MB, quedan: Math.max(0, MAX_ARCHIVOS_ENLACE - e.subidos), tipos: Object.keys(TIPOS),
  });
});

subidaPublicaRouter.get('/descarga/:token', async (req, res) => {
  const token = String(req.params.token || '');
  const e = /^[A-Za-z0-9_-]{40,64}$/.test(token) ? await db.get('SELECT * FROM enlaces_descarga WHERE token_hash = ? AND caduca > ?', huella(token), Date.now()) : null;
  const d = e ? await db.get('SELECT * FROM documentos WHERE id = ? AND user_id = ?', e.documento_id, e.user_id) : null;
  if (!d) throw new HttpError(404, 'Este enlace ya no sirve: ha caducado o el documento ya no está. Pide uno nuevo a tu abogado.');
  await db.run('UPDATE enlaces_descarga SET descargas = descargas + 1 WHERE id = ?', e.id);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  await enviarDocumento(res, d, e.user_id, {});
});

subidaPublicaRouter.post('/subida/:token', (req, _res, next) => {
  try { frenar(req.ip); next(); } catch (err) { next(err); }
}, subida(Object.keys(TIPOS)), async (req, res) => {
  const e = await enlaceVigente(req.params.token);
  if (!e) throw new HttpError(404, NO_VALE);
  if (e.subidos >= MAX_ARCHIVOS_ENLACE) throw new HttpError(409, `Con este enlace se pueden subir como mucho ${MAX_ARCHIVOS_ENLACE} archivos. Pide uno nuevo a tu abogado.`);
  if (!req.file) throw new HttpError(400, 'Falta el archivo');
  const ext = extname(req.file.originalname).toLowerCase();
  const original = String(req.body.nombre_original || req.file.originalname).replace(/[\u0000-\u001f]/g, '').slice(0, 200);
  const nota = String(req.body.nota || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 300);
  const nombre = (nota || original.replace(/\.[^.]+$/, '')).slice(0, 150) || 'Documento';
  const doc = await crearDocumento(e.user_id, req.file.buffer, ext, {
    nombre, categoria: 'Otro', cliente_id: e.cliente_id, expediente_id: e.expediente_id,
    notas: `Subido por el cliente con un enlace el ${fechaCorta(ahoraISO().replace('T', ' '))}${nota ? `. Nota del cliente: ${nota}` : ''}`,
  }, { nombre_original: original });
  await db.run('UPDATE documentos SET creado_por = ? WHERE id = ? AND user_id = ?', 'El cliente (con enlace)', doc.id, e.user_id);
  await db.run('UPDATE enlaces_subida SET subidos = subidos + 1, ultimo = ? WHERE id = ?', ahoraISO(), e.id);
  avisarAbogado(e, nombre);
  await notificar(e.user_id, { tipo: 'documento', texto: `${e.cliente.nombre} ha subido «${nombre}» con el enlace que le enviaste`, enlace: `#/e/documentos/${doc.id}` });
  res.status(201).json({ ok: true, nombre, quedan: Math.max(0, MAX_ARCHIVOS_ENLACE - e.subidos - 1) });
});
