// Administración de Venia: cuentas de los abogados e invitaciones para darse de alta.
// Solo para administradores. No da acceso a los datos de clientes de nadie.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, tx } from './db.js';
import { requireAdmin, huella, crearRestablecimiento, leerPreferencias } from './auth.js';
import { smtpConfigurado, transporte } from './avisos.js';
import { HttpError } from './util.js';

const DIAS_INVITACION = 7;
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export const adminRouter = Router();
adminRouter.use('/admin', requireAdmin);

// ----- Usuarios -----
adminRouter.get('/admin/usuarios', async (req, res) => {
  const filas = await db.all(`SELECT u.id, u.nombre, u.email, u.created_at, u.ultimo_acceso, COALESCE(u.activo, 1) AS activo, COALESCE(u.es_admin, 0) AS es_admin,
      u.despacho_id, u.despacho_rol, d.nombre AS despacho, u.preferencias
    FROM usuarios u LEFT JOIN despachos d ON d.id = u.despacho_id ORDER BY lower(u.nombre)`);
  res.json(filas.map(({ preferencias, ...u }) => ({ ...u, activo: !!u.activo, es_admin: !!u.es_admin, yo: u.id === req.user.id,
    bloqueados: leerPreferencias(preferencias).bloqueados.length, plantillas_extra: leerPreferencias(preferencias).plantillas_extra.length })));
});

adminRouter.put('/admin/usuarios/:id', async (req, res) => {
  const id = Number(req.params.id) || 0;
  const cambios = req.body || {};
  if (id === req.user.id && (cambios.activo === false || cambios.es_admin === false)) {
    throw new HttpError(400, 'No puedes desactivarte ni quitarte el papel de administrador a ti mismo');
  }
  await tx(async () => {
    const u = await db.get('SELECT id FROM usuarios WHERE id = ?', id);
    if (!u) throw new HttpError(404, 'Usuario no encontrado');
    if ('es_admin' in cambios) await db.run('UPDATE usuarios SET es_admin = ? WHERE id = ?', cambios.es_admin ? 1 : 0, id);
    if ('activo' in cambios) {
      await db.run('UPDATE usuarios SET activo = ? WHERE id = ?', cambios.activo ? 1 : 0, id);
      // Al desactivar una cuenta se cierran sus sesiones abiertas
      if (!cambios.activo) await db.run('DELETE FROM sesiones WHERE user_id = ?', id);
    }
    // Siempre tiene que quedar al menos un administrador activo
    const { n } = await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE es_admin = 1 AND COALESCE(activo, 1) = 1');
    if (!n) throw new HttpError(400, 'Tiene que quedar al menos un administrador activo');
  });
  res.json({ ok: true });
});

// Enlace para que un abogado ponga una contraseña nueva (si la ha olvidado y no hay correo configurado)
adminRouter.post('/admin/usuarios/:id/restablecer', async (req, res) => {
  const u = await db.get('SELECT id, email FROM usuarios WHERE id = ? AND COALESCE(activo, 1) = 1', Number(req.params.id) || 0);
  if (!u) throw new HttpError(404, 'Usuario no encontrado');
  res.json({ email: u.email, enlace: await crearRestablecimiento(req, u.id) });
});

// ----- Invitaciones -----
const estadoInvitacion = (i) => (i.usada ? 'usada' : i.revocada ? 'revocada' : Number(i.caduca) < Date.now() ? 'caducada' : 'pendiente');

adminRouter.get('/admin/invitaciones', async (_req, res) => {
  const filas = await db.all(`SELECT i.id, i.email, i.creada, i.caduca, i.usada, i.revocada, i.datos, i.despacho_rol, d.nombre AS despacho, u.nombre AS creada_por
    FROM invitaciones i LEFT JOIN usuarios u ON u.id = i.creada_por LEFT JOIN despachos d ON d.id = i.despacho_id ORDER BY i.id DESC LIMIT 100`);
  res.json(filas.map((i) => ({ ...i, estado: estadoInvitacion(i) })));
});

// Crea una invitación (y la envía por email si hay correo configurado). La usan el administrador,
// el jefe de un despacho (para sus trabajadores) y «Dar acceso» de una solicitud de demo.
//   despachoId / rol: el alta entra directamente en ese despacho ('jefe' o 'miembro')
//   datos: 'ejemplo' (la cuenta empieza con datos ficticios para probar) o 'vacio'
export async function crearInvitacion(req, { email, despachoId = null, rol = null, datos = 'vacio', solicitudId = null, invitador = null }) {
  email = String(email || '').trim().toLowerCase();
  if (!emailValido(email)) throw new HttpError(400, 'Email no válido');
  if (await db.get('SELECT 1 FROM usuarios WHERE email = ?', email)) throw new HttpError(409, 'Ya existe una cuenta con ese email');
  const token = randomBytes(32).toString('hex');
  const caduca = Date.now() + DIAS_INVITACION * 86400_000;
  await tx(async () => {
    // Una invitación nueva anula las anteriores pendientes para ese email
    await db.run('UPDATE invitaciones SET revocada = 1 WHERE email = ? AND usada IS NULL AND revocada = 0', email);
    await db.run(`INSERT INTO invitaciones (email, token_hash, creada_por, caduca, despacho_id, despacho_rol, datos, solicitud_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, email, huella(token), req.user.id, caduca, despachoId, despachoId ? rol || 'miembro' : null,
      datos === 'ejemplo' ? 'ejemplo' : 'vacio', solicitudId);
  });
  // El enlace se forma con la dirección desde la que se usa Venia (o APP_URL si está configurada)
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const enlace = `${base}/#/registro?invitacion=${token}`;
  const quien = invitador ? `${invitador} te ha invitado` : 'Te han invitado';
  let enviado = false;
  if (smtpConfigurado()) {
    try {
      await transporte().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'Invitación a Venia',
        text: `${quien} a Venia, la aplicación de gestión del despacho.\n\nCrea tu cuenta con este enlace (caduca en ${DIAS_INVITACION} días y solo se puede usar una vez):\n${enlace}\n`,
        html: `<p>${quien} a <strong>Venia</strong>, la aplicación de gestión del despacho.</p>
          <p><a href="${enlace}">Crear mi cuenta</a></p>
          <p style="color:#555">El enlace caduca en ${DIAS_INVITACION} días y solo se puede usar una vez.</p>`,
      });
      enviado = true;
    } catch (e) {
      console.error('No se pudo enviar la invitación:', e.message);
    }
  }
  // El enlace solo se muestra ahora: en la base de datos solo queda su huella
  return { email, enlace, caduca, enviado };
}

adminRouter.post('/admin/invitaciones', async (req, res) => {
  const b = req.body || {};
  const despachoId = Number(b.despacho_id) || null;
  if (despachoId && !(await db.get('SELECT 1 FROM despachos WHERE id = ?', despachoId))) throw new HttpError(404, 'Despacho no encontrado');
  res.status(201).json(await crearInvitacion(req, { email: b.email, despachoId, rol: b.rol === 'jefe' ? 'jefe' : 'miembro', datos: b.datos }));
});

adminRouter.delete('/admin/invitaciones/:id', async (req, res) => {
  const r = await db.run('UPDATE invitaciones SET revocada = 1 WHERE id = ? AND usada IS NULL', Number(req.params.id) || 0);
  if (!r.changes) throw new HttpError(404, 'Invitación no encontrada o ya usada');
  res.json({ ok: true });
});
