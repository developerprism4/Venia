// Administración de Venia: cuentas de los abogados e invitaciones para darse de alta.
// Solo para administradores. No da acceso a los datos de clientes de nadie.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, tx } from './db.js';
import { requireAdmin, huella, crearRestablecimiento } from './auth.js';
import { smtpConfigurado, transporte } from './avisos.js';
import { HttpError } from './util.js';

const DIAS_INVITACION = 7;
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export const adminRouter = Router();
adminRouter.use('/admin', requireAdmin);

// ----- Usuarios -----
adminRouter.get('/admin/usuarios', async (req, res) => {
  const filas = await db.all(`SELECT id, nombre, email, created_at, ultimo_acceso, COALESCE(activo, 1) AS activo, COALESCE(es_admin, 0) AS es_admin
    FROM usuarios ORDER BY lower(nombre)`);
  res.json(filas.map((u) => ({ ...u, activo: !!u.activo, es_admin: !!u.es_admin, yo: u.id === req.user.id })));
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
  const filas = await db.all(`SELECT i.id, i.email, i.creada, i.caduca, i.usada, i.revocada, u.nombre AS creada_por
    FROM invitaciones i LEFT JOIN usuarios u ON u.id = i.creada_por ORDER BY i.id DESC LIMIT 100`);
  res.json(filas.map((i) => ({ ...i, estado: estadoInvitacion(i) })));
});

adminRouter.post('/admin/invitaciones', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!emailValido(email)) throw new HttpError(400, 'Email no válido');
  if (await db.get('SELECT 1 FROM usuarios WHERE email = ?', email)) throw new HttpError(409, 'Ya existe una cuenta con ese email');
  const token = randomBytes(32).toString('hex');
  const caduca = Date.now() + DIAS_INVITACION * 86400_000;
  await tx(async () => {
    // Una invitación nueva anula las anteriores pendientes para ese email
    await db.run('UPDATE invitaciones SET revocada = 1 WHERE email = ? AND usada IS NULL AND revocada = 0', email);
    await db.run('INSERT INTO invitaciones (email, token_hash, creada_por, caduca) VALUES (?, ?, ?, ?)', email, huella(token), req.user.id, caduca);
  });
  // El enlace se forma con la dirección desde la que se usa Venia (o APP_URL si está configurada)
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const enlace = `${base}/#/registro?invitacion=${token}`;
  let enviado = false;
  if (smtpConfigurado()) {
    try {
      await transporte().sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: email,
        subject: 'Invitación a Venia',
        text: `Te han invitado a Venia, la aplicación de gestión del despacho.\n\nCrea tu cuenta con este enlace (caduca en ${DIAS_INVITACION} días y solo se puede usar una vez):\n${enlace}\n`,
        html: `<p>Te han invitado a <strong>Venia</strong>, la aplicación de gestión del despacho.</p>
          <p><a href="${enlace}">Crear mi cuenta</a></p>
          <p style="color:#555">El enlace caduca en ${DIAS_INVITACION} días y solo se puede usar una vez.</p>`,
      });
      enviado = true;
    } catch (e) {
      console.error('No se pudo enviar la invitación:', e.message);
    }
  }
  // El enlace solo se muestra ahora: en la base de datos solo queda su huella
  res.status(201).json({ email, enlace, caduca, enviado });
});

adminRouter.delete('/admin/invitaciones/:id', async (req, res) => {
  const r = await db.run('UPDATE invitaciones SET revocada = 1 WHERE id = ? AND usada IS NULL', Number(req.params.id) || 0);
  if (!r.changes) throw new HttpError(404, 'Invitación no encontrada o ya usada');
  res.json({ ok: true });
});
