// Peticiones públicas (sin sesión) que llegan desde la web de presentación (venia.prism4.io).
// Ahora mismo, solo «Solicitar demo»: se guarda la solicitud (aparece en Venia, en Usuarios → Solicitudes de demo,
// y como aviso en la campana de los administradores) y se envía un email a venia@prism4.io con «Responder a» la
// persona interesada. Nunca se envía nada a la dirección que escribe el visitante (no sirve para mandar spam).
import { Router } from 'express';
import { HttpError } from './util.js';
import { smtpConfigurado, transporte } from './avisos.js';
import { db } from './db.js';
import { notificar } from './notificaciones.js';

const DESTINO = process.env.DEMO_DESTINO || 'venia@prism4.io';
const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const limpio = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);

// Freno sencillo: como mucho 5 solicitudes por hora desde la misma dirección
const recientes = new Map();
function frenar(ip) {
  const ahora = Date.now();
  const lista = (recientes.get(ip) || []).filter((t) => ahora - t < 3600_000);
  if (lista.length >= 5) throw new HttpError(429, 'Has enviado varias solicitudes seguidas. Inténtalo dentro de un rato o escríbenos a venia@prism4.io.');
  lista.push(ahora);
  recientes.set(ip, lista);
  if (recientes.size > 5000) recientes.clear();
}

export const publicoRouter = Router();

publicoRouter.post('/demo', async (req, res) => {
  const b = req.body || {};
  // Campo trampa: invisible para las personas; si viene relleno, es un robot (se responde «ok» sin enviar)
  if (b.web) return res.json({ ok: true });
  const datos = {
    nombre: limpio(b.nombre, 120),
    despacho: limpio(b.despacho, 160),
    email: limpio(b.email, 160).toLowerCase(),
    telefono: limpio(b.telefono, 40),
    abogados: limpio(b.abogados, 40),
    mensaje: limpio(b.mensaje, 4000),
  };
  if (!datos.nombre) throw new HttpError(400, 'Escribe tu nombre');
  if (!emailValido(datos.email)) throw new HttpError(400, 'Escribe un email válido para poder responderte');
  if (datos.mensaje.length < 10) throw new HttpError(400, 'Escribe un mensaje');
  frenar(req.ip);
  // Se guarda y se avisa a los administradores en la app (aunque el correo falle, la solicitud no se pierde)
  let guardada = false;
  try {
    await db.run('INSERT INTO solicitudes_demo (nombre, despacho, email, telefono, abogados, mensaje) VALUES (?, ?, ?, ?, ?, ?)',
      datos.nombre, datos.despacho || null, datos.email, datos.telefono || null, datos.abogados || null, datos.mensaje);
    guardada = true;
    const admins = await db.all('SELECT id FROM usuarios WHERE es_admin = 1 AND COALESCE(activo, 1) = 1');
    for (const a of admins) {
      await notificar(a.id, { tipo: 'demo', texto: `Solicitud de demo: ${datos.nombre}${datos.despacho ? ` (${datos.despacho})` : ''}`, enlace: '#/usuarios?seccion=demos' });
    }
  } catch (e) {
    console.error('No se pudo guardar la solicitud de demo:', e.message);
    if (!smtpConfigurado()) throw new HttpError(503, 'Ahora mismo no podemos enviar la solicitud. Escríbenos a venia@prism4.io.');
  }
  if (!smtpConfigurado()) return res.json({ ok: true });
  const filas = [
    ['Nombre', datos.nombre], ['Despacho', datos.despacho], ['Email', datos.email],
    ['Teléfono', datos.telefono], ['Abogados en el despacho', datos.abogados],
  ].filter(([, v]) => v);
  try {
    await transporte().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: DESTINO,
      replyTo: `"${datos.nombre.replace(/["\\]/g, '')}" <${datos.email}>`,
      subject: `Solicitud de demo · ${datos.nombre}${datos.despacho ? ` (${datos.despacho})` : ''}`,
      text: `${datos.mensaje}\n\n--\n${filas.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nEnviado desde la web venia.prism4.io. Responde a este correo para contestar a ${datos.nombre}.\n`,
      html: `<div style="white-space:pre-wrap;font:15px/1.6 Arial,sans-serif;color:#0f172a">${esc(datos.mensaje)}</div>
        <table style="margin-top:20px;border-top:1px solid #e2e8f0;padding-top:12px;font:14px/1.6 Arial,sans-serif;color:#334155">
          ${filas.map(([k, v]) => `<tr><td style="padding-right:16px;color:#64748b">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}
        </table>
        <p style="font:12px Arial,sans-serif;color:#64748b">Enviado desde la web venia.prism4.io. Responde a este correo para contestar a ${esc(datos.nombre)}.</p>`,
    });
  } catch (e) {
    // Ya está guardada en Venia: el email es solo una copia
    console.error('No se pudo enviar por email la solicitud de demo:', e.message);
    if (!guardada) throw new HttpError(502, 'No se pudo enviar la solicitud. Inténtalo de nuevo o escríbenos a venia@prism4.io.');
  }
  res.json({ ok: true });
});
