// Correo propio de cada abogado: los emails a clientes (facturas, recordatorios de pago, documentos)
// salen de SU dirección, no de la de Venia.
//   · SMTP con contraseña de aplicación: Gmail, IONOS, Zoho, iCloud, Yahoo, correo del dominio…
//   · Microsoft (Outlook.com y Microsoft 365): inicio de sesión con Microsoft (OAuth) y envío con Microsoft Graph.
//     Necesita MS_CLIENT_ID y MS_CLIENT_SECRET (aplicación registrada en Azure) y APP_URL.
// La contraseña y el token de Microsoft se guardan cifrados (server/cifrado.js).
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { randomBytes, createHash } from 'node:crypto';
import { db } from './db.js';
import { getOwned, guardar } from './crud.js';
import { cifrar, descifrar } from './cifrado.js';
import { leerArchivo } from './almacen.js';
import { rutaUsuario } from './documentos.js';
import { facturaPdf } from './facturaPdf.js';
import { sinSoporte } from './soporte.js';
import { HttpError, hoyISO, ahoraISO, horaActual, fechaCorta, dinero, redondear } from './util.js';
import { notificar } from './notificaciones.js';

// ----- Proveedores con contraseña de aplicación -----
export const PROVEEDORES = {
  gmail: { nombre: 'Gmail o Google Workspace', host: 'smtp.gmail.com', puerto: 465, seguro: true },
  ionos: { nombre: 'IONOS', host: 'smtp.ionos.es', puerto: 465, seguro: true },
  zoho: { nombre: 'Zoho Mail', host: 'smtp.zoho.eu', puerto: 465, seguro: true },
  icloud: { nombre: 'iCloud', host: 'smtp.mail.me.com', puerto: 587, seguro: false },
  yahoo: { nombre: 'Yahoo', host: 'smtp.mail.yahoo.com', puerto: 465, seguro: true },
  otro: { nombre: 'Otro servidor de correo (SMTP)' },
};
// Tamaño máximo de los adjuntos de un email (en bytes, sin codificar)
const MAX_ADJUNTOS = { smtp: 18 * 1048576, microsoft: 30 * 1048576 };

const MS_TENANT = process.env.MS_TENANT || 'common';
const MS_LOGIN = `https://login.microsoftonline.com/${MS_TENANT}/oauth2/v2.0`;
const MS_SCOPES = 'offline_access User.Read Mail.Send';
export const microsoftDisponible = () => !!(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET && process.env.APP_URL);
const urlVuelta = () => `${String(process.env.APP_URL || '').replace(/\/$/, '')}/api/correo/microsoft/vuelta`;

const emailValido = (e) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(e);
const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COLS = 'id, email, nombre, despacho, iban, correo_proveedor, correo_email, correo_nombre, correo_firma, correo_error, smtp_host, smtp_puerto, smtp_seguro, smtp_usuario, smtp_clave, ms_token, recordatorios_activos, recordatorios_dias';
const cuenta = (userId) => db.get(`SELECT ${COLS} FROM usuarios WHERE id = ?`, userId);

// Lista de direcciones «a@x.es, b@y.es» → array validado
function direcciones(texto, campo, { obligatorio = false } = {}) {
  const lista = String(texto || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
  if (obligatorio && !lista.length) throw new HttpError(400, `Falta el email en «${campo}»`);
  const mala = lista.find((e) => !emailValido(e));
  if (mala) throw new HttpError(400, `«${mala}» no es un email válido`);
  if (lista.length > 10) throw new HttpError(400, 'Como mucho 10 destinatarios');
  return [...new Set(lista.map((e) => e.toLowerCase()))];
}

// Estado que ve la app (sin secretos)
function estadoCorreo(u) {
  return {
    conectado: !!u.correo_proveedor,
    proveedor: u.correo_proveedor || null,
    email: u.correo_email || null,
    nombre: u.correo_nombre || u.despacho || u.nombre || '',
    firma: u.correo_firma ?? '',
    error: u.correo_error || null,
    smtp: u.correo_proveedor === 'smtp' ? { host: u.smtp_host, puerto: u.smtp_puerto, seguro: !!u.smtp_seguro, usuario: u.smtp_usuario } : null,
    microsoftDisponible: microsoftDisponible(),
    proveedores: Object.fromEntries(Object.entries(PROVEEDORES).map(([k, p]) => [k, p])),
    recordatorios: { activos: !!u.recordatorios_activos, dias: diasRecordatorio(u.recordatorios_dias) },
  };
}

// «3,15» → [3, 15] (de menor a mayor, entre 1 y 365, como mucho 5)
export function diasRecordatorio(texto) {
  const l = [...new Set(String(texto ?? '3,15').split(/[,;\s]+/).map((x) => Math.round(Number(x))).filter((n) => n >= 1 && n <= 365))].sort((a, b) => a - b).slice(0, 5);
  return l.length ? l : [3, 15];
}

// ----- SMTP -----
function transporteSmtp({ host, puerto, seguro, usuario, clave }) {
  return nodemailer.createTransport({
    host, port: puerto, secure: !!seguro, requireTLS: !seguro,
    auth: { user: usuario, pass: clave },
    connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 60_000,
  });
}
function errorSmtp(e, host, puerto) {
  if (e.code === 'EAUTH' || e.responseCode === 535 || e.responseCode === 534) {
    return new HttpError(400, 'El servidor ha rechazado el usuario o la contraseña. Si usas Gmail, iCloud o Yahoo, tiene que ser una contraseña de aplicación, no la de siempre.');
  }
  if (['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'ECONNREFUSED', 'ENOTFOUND', 'EDNS'].includes(e.code)) {
    return new HttpError(400, `No se pudo conectar con ${host}:${puerto}. Revisa el servidor y el puerto.`);
  }
  return new HttpError(502, `El servidor de correo ha respondido con un error: ${e.response || e.message}`);
}

// ----- Microsoft (OAuth + Graph) -----
const estadosMs = new Map(); // state → { userId, verifier, hasta }
const tokensMs = new Map(); // userId → { token, hasta }

async function pedirTokenMs(params) {
  const r = await fetch(`${MS_LOGIN}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.MS_CLIENT_ID, client_secret: process.env.MS_CLIENT_SECRET, ...params }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(j.error_description?.split('\r\n')[0] || j.error || `Error ${r.status}`);
    e.codigo = j.error;
    throw e;
  }
  return j;
}

async function tokenMicrosoft(u) {
  const c = tokensMs.get(u.id);
  if (c && c.hasta > Date.now() + 60_000) return c.token;
  const refresh = descifrar(u.ms_token);
  if (!refresh) throw new HttpError(409, 'Vuelve a conectar tu cuenta de Microsoft en Configuración → Correo.');
  let j;
  try {
    j = await pedirTokenMs({ grant_type: 'refresh_token', refresh_token: refresh, scope: MS_SCOPES });
  } catch (e) {
    if (e.codigo === 'invalid_grant') {
      await db.run('UPDATE usuarios SET correo_error = ? WHERE id = ?', 'Microsoft ha cerrado la conexión. Vuelve a conectar tu cuenta.', u.id);
      throw new HttpError(409, 'Microsoft ha cerrado la conexión con tu correo. Vuelve a conectarlo en Configuración → Correo.');
    }
    throw new HttpError(502, `Microsoft no ha respondido bien: ${e.message}`);
  }
  if (j.refresh_token && j.refresh_token !== refresh) await db.run('UPDATE usuarios SET ms_token = ? WHERE id = ?', cifrar(j.refresh_token), u.id);
  tokensMs.set(u.id, { token: j.access_token, hasta: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
  return j.access_token;
}

async function graph(token, method, ruta, cuerpo) {
  const r = await fetch(ruta.startsWith('https://') ? ruta : `https://graph.microsoft.com/v1.0${ruta}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new HttpError(502, `Microsoft no ha podido enviar el email: ${j.error?.message || r.status}`);
  }
  return r.status === 202 || r.status === 204 ? null : r.json();
}

async function enviarMicrosoft(u, m) {
  const token = await tokenMicrosoft(u);
  const dest = (l) => l.map((address) => ({ emailAddress: { address } }));
  const borrador = await graph(token, 'POST', '/me/messages', {
    subject: m.asunto,
    body: { contentType: 'HTML', content: m.html },
    toRecipients: dest(m.para), ccRecipients: dest(m.cc), bccRecipients: dest(m.cco),
  });
  try {
    for (const a of m.adjuntos) {
      if (a.contenido.length < 3 * 1048576) {
        await graph(token, 'POST', `/me/messages/${borrador.id}/attachments`, {
          '@odata.type': '#microsoft.graph.fileAttachment', name: a.nombre, contentType: a.tipo, contentBytes: a.contenido.toString('base64'),
        });
        continue;
      }
      // Adjuntos grandes: sesión de subida por trozos
      const ses = await graph(token, 'POST', `/me/messages/${borrador.id}/attachments/createUploadSession`, {
        AttachmentItem: { attachmentType: 'file', name: a.nombre, size: a.contenido.length, contentType: a.tipo },
      });
      const TROZO = 320 * 1024 * 9;
      for (let ini = 0; ini < a.contenido.length; ini += TROZO) {
        const trozo = a.contenido.subarray(ini, ini + TROZO);
        const r = await fetch(ses.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(trozo.length), 'Content-Range': `bytes ${ini}-${ini + trozo.length - 1}/${a.contenido.length}` },
          body: trozo,
        });
        if (!r.ok) throw new HttpError(502, `Microsoft no ha aceptado el adjunto «${a.nombre}» (${r.status})`);
      }
    }
    await graph(token, 'POST', `/me/messages/${borrador.id}/send`);
  } catch (e) {
    await graph(token, 'DELETE', `/me/messages/${borrador.id}`).catch(() => {});
    throw e;
  }
}

// ----- Envío común -----
// m: { para[], cc[], asunto, texto, adjuntos: [{ nombre, contenido (Buffer), tipo }], copia }
export async function enviarComoAbogado(userId, m) {
  const u = await cuenta(userId);
  if (!u?.correo_proveedor) throw new HttpError(409, 'Primero conecta tu correo en Configuración → Correo. Los emails a tus clientes salen desde tu dirección.');
  const total = m.adjuntos.reduce((n, a) => n + a.contenido.length, 0);
  const max = MAX_ADJUNTOS[u.correo_proveedor] || MAX_ADJUNTOS.smtp;
  if (total > max) throw new HttpError(413, `Los adjuntos suman ${(total / 1048576).toFixed(1)} MB y el máximo es ${Math.round(max / 1048576)} MB. Quita alguno o envíalos en dos emails.`);
  const firma = String(u.correo_firma ?? '').trim();
  const texto = `${m.texto.trim()}${firma ? `\n\n${firma}` : ''}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#1a1a1a">${escHtml(texto).replace(/\n/g, '<br>')}</div>`;
  const cco = m.copia ? [u.correo_email] : [];
  if (u.correo_proveedor === 'microsoft') {
    await enviarMicrosoft(u, { ...m, html, cco });
  } else {
    const clave = descifrar(u.smtp_clave);
    if (!clave) throw new HttpError(409, 'Vuelve a escribir la contraseña de tu correo en Configuración → Correo.');
    try {
      await transporteSmtp({ host: u.smtp_host, puerto: u.smtp_puerto, seguro: u.smtp_seguro, usuario: u.smtp_usuario, clave }).sendMail({
        from: { name: u.correo_nombre || u.despacho || u.nombre || '', address: u.correo_email },
        to: m.para, cc: m.cc, bcc: cco, subject: m.asunto, text: texto, html,
        attachments: m.adjuntos.map((a) => ({ filename: a.nombre, content: a.contenido, contentType: a.tipo })),
      });
    } catch (e) {
      throw errorSmtp(e, u.smtp_host, u.smtp_puerto);
    }
  }
  if (u.correo_error) await db.run('UPDATE usuarios SET correo_error = NULL WHERE id = ?', userId);
}

// ----- Borradores de los mensajes -----
const pagado = async (userId, facturaId) => Number((await db.get('SELECT COALESCE(SUM(importe), 0) AS s FROM pagos WHERE factura_id = ? AND user_id = ?', facturaId, userId)).s);
export const pendienteDe = async (userId, f) => Math.max(0, redondear((Number(f.a_pagar) || 0) - await pagado(userId, f.id)));
const saludo = (c) => `Estimado/a ${c?.nombre || ''}:`.replace(' :', ':');

export async function borrador(userId, { tipo, clienteId, facturaId }) {
  const u = await cuenta(userId);
  const despacho = u.despacho || u.nombre || '';
  if (tipo === 'factura' || tipo === 'recordatorio') {
    const f = await getOwned('facturas', facturaId, userId);
    const c = await db.get('SELECT * FROM clientes WHERE id = ? AND user_id = ?', f.cliente_id, userId);
    const pendiente = await pendienteDe(userId, f);
    const cuentaBanco = u.iban ? `Puede abonarla mediante transferencia a la cuenta ${u.iban}${f.numero ? `, indicando el número de factura` : ''}.` : '';
    if (tipo === 'factura') {
      return {
        para: c?.email || '', cliente_id: f.cliente_id, expediente_id: f.expediente_id,
        asunto: `Factura ${f.numero}${despacho ? ` · ${despacho}` : ''}`,
        mensaje: [saludo(c), '',
          `Le adjunto la factura ${f.numero}, por un importe de ${dinero(f.a_pagar)}${f.vencimiento ? `, con vencimiento el ${fechaCorta(f.vencimiento)}` : ''}.`,
          ...(cuentaBanco ? [cuentaBanco] : []), '', 'Quedo a su disposición para cualquier consulta.', '', 'Un saludo,'].join('\n'),
      };
    }
    return {
      para: c?.email || '', cliente_id: f.cliente_id, expediente_id: f.expediente_id,
      asunto: `Recordatorio de pago: factura ${f.numero}`,
      mensaje: [saludo(c), '',
        `Le recordamos que la factura ${f.numero}${f.vencimiento ? `, que venció el ${fechaCorta(f.vencimiento)},` : ''} figura todavía como pendiente de pago por un importe de ${dinero(pendiente)}. Le adjuntamos ${f.enviada || f.recordatorios ? 'de nuevo ' : ''}la factura.`,
        ...(cuentaBanco ? [cuentaBanco] : []), '', 'Si ya la ha abonado, le rogamos que disculpe este mensaje.', '', 'Un saludo,'].join('\n'),
    };
  }
  const c = await getOwned('clientes', clienteId, userId);
  return {
    para: c.email || '', cliente_id: c.id, expediente_id: null,
    asunto: `Documentación${despacho ? ` · ${despacho}` : ''}`,
    mensaje: [saludo(c), '', 'Le adjunto la documentación indicada.', '', 'Quedo a su disposición para cualquier consulta.', '', 'Un saludo,'].join('\n'),
  };
}

// Envía un email a un cliente con documentos de Venia y/o el PDF de una factura, y lo apunta en el historial.
export async function enviarAlCliente(userId, b) {
  const tipo = ['factura', 'recordatorio'].includes(b.tipo) ? b.tipo : 'documentos';
  const para = direcciones(b.para, 'Para', { obligatorio: true });
  const cc = direcciones(b.cc, 'CC');
  const asunto = String(b.asunto || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
  const texto = String(b.mensaje || '').slice(0, 20_000);
  if (!asunto) throw new HttpError(400, 'Escribe el asunto del email');
  if (!texto.trim()) throw new HttpError(400, 'Escribe el mensaje');

  const adjuntos = [];
  const enlaces = [];
  let factura = null;
  if (tipo !== 'documentos') {
    const pdf = await facturaPdf(userId, Number(b.factura_id));
    factura = pdf.factura;
    adjuntos.push({ nombre: pdf.nombre, contenido: pdf.buffer, tipo: 'application/pdf' });
  }
  const ids = [...new Set((Array.isArray(b.documentos) ? b.documentos : []).map(Number).filter((n) => n > 0))].slice(0, 30);
  const nombresDocs = [];
  for (const id of ids) {
    const d = await getOwned('documentos', id, userId);
    nombresDocs.push(d.nombre);
    if (d.url && !d.archivo) { enlaces.push(`${d.nombre}: ${d.url}`); continue; }
    const contenido = d.archivo ? await leerArchivo(rutaUsuario(userId, d.archivo)) : null;
    if (!contenido) throw new HttpError(404, `No se encuentra el archivo de «${d.nombre}»`);
    const ext = (d.archivo.match(/\.[^.]+$/) || [''])[0];
    const base = String(d.nombre_original || `${d.nombre}${ext}`);
    adjuntos.push({ nombre: /\.[^.]+$/.test(base) ? base : `${base}${ext}`, contenido, tipo: d.mime && d.mime !== 'enlace' ? d.mime : 'application/octet-stream' });
  }
  const textoFinal = enlaces.length ? `${texto.trim()}\n\nEnlaces:\n${enlaces.map((e) => `- ${e}`).join('\n')}` : texto;
  await enviarComoAbogado(userId, { para, cc, asunto, texto: textoFinal, adjuntos, copia: !!b.copia });

  // Historial de contactos del cliente
  const clienteId = factura?.cliente_id ?? (Number(b.cliente_id) || null);
  if (clienteId) {
    const adj = [...(factura ? [`factura ${factura.numero}`] : []), ...nombresDocs];
    const que = tipo === 'recordatorio' ? 'Recordatorio de pago' : tipo === 'factura' ? 'Factura enviada' : 'Email enviado';
    await guardar('contactos', userId, {
      fecha: ahoraISO(), cliente_id: clienteId, expediente_id: factura?.expediente_id ?? (Number(b.expediente_id) || null),
      tipo: 'Email', sentido: 'Saliente',
      resumen: `${que} a ${para.join(', ')}: «${asunto}»${adj.length ? `. Adjuntos: ${adj.join(', ')}` : ''}`,
    }).catch((e) => console.error('No se pudo apuntar el email en el historial:', e.message));
  }
  if (factura) {
    if (tipo === 'recordatorio') {
      await db.run('UPDATE facturas SET recordatorios = COALESCE(recordatorios, 0) + 1, recordatorio_ultimo = ? WHERE id = ? AND user_id = ?', hoyISO(), factura.id, userId);
    } else {
      await db.run('UPDATE facturas SET enviada = ?, enviada_a = ? WHERE id = ? AND user_id = ?', ahoraISO(), para.join(', '), factura.id, userId);
    }
  }
  return { ok: true, para };
}

// ----- Recordatorios automáticos de facturas vencidas -----
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400_000);

async function recordatoriosDe(u) {
  const hoy = hoyISO();
  const plan = diasRecordatorio(u.recordatorios_dias);
  const facturas = await db.all(`
    SELECT f.* FROM facturas f JOIN clientes c ON c.id = f.cliente_id AND c.user_id = f.user_id
    WHERE f.user_id = ? AND f.estado = 'Emitida' AND f.vencimiento IS NOT NULL AND f.vencimiento < ?
      AND COALESCE(c.sin_recordatorios, 0) = 0 AND COALESCE(c.email, '') != '' AND COALESCE(f.recordatorio_ultimo, '') != ?`, u.id, hoy, hoy);
  for (const f of facturas) {
    const n = Number(f.recordatorios) || 0;
    if (n >= plan.length || diasEntre(f.vencimiento, hoy) < plan[n]) continue;
    if (await pendienteDe(u.id, f) < 0.01) continue;
    const b = await borrador(u.id, { tipo: 'recordatorio', facturaId: f.id });
    try {
      await enviarAlCliente(u.id, { ...b, tipo: 'recordatorio', factura_id: f.id });
      await notificar(u.id, { tipo: 'recordatorio', texto: `Recordatorio de pago enviado a ${b.para} (factura ${f.numero})`, enlace: `#/e/facturas/${f.id}` });
    } catch (e) {
      await notificar(u.id, { tipo: 'error', texto: `No se pudo enviar el recordatorio de la factura ${f.numero}: ${e.message}`, enlace: '#/perfil?seccion=correo' });
      // Se apunta el fallo (sale en Configuración) y no se insiste hasta la próxima vuelta
      await db.run('UPDATE usuarios SET correo_error = ? WHERE id = ?', `No se pudo enviar un recordatorio de pago: ${e.message}`.slice(0, 500), u.id);
      await db.run('UPDATE facturas SET recordatorio_ultimo = ? WHERE id = ? AND user_id = ?', hoy, f.id, u.id);
      return;
    }
  }
}

// Cada media hora, en horario de oficina (9:00 a 20:00), se mandan los recordatorios que tocan
export async function revisarRecordatorios({ aCualquierHora = false } = {}) {
  const h = horaActual();
  if (!aCualquierHora && (h < '09:00' || h > '20:00')) return;
  const usuarios = await db.all(`SELECT ${COLS} FROM usuarios WHERE recordatorios_activos = 1 AND correo_proveedor IS NOT NULL AND COALESCE(activo, 1) = 1`);
  for (const u of usuarios) {
    try { await recordatoriosDe(u); } catch (e) { console.error(`Recordatorios del usuario ${u.id}:`, e.message); }
  }
}

export function iniciarRecordatorios() {
  const tick = () => revisarRecordatorios();
  setInterval(() => tick().catch((e) => console.error('Recordatorios:', e.message)), 30 * 60_000);
  setTimeout(() => tick().catch((e) => console.error('Recordatorios:', e.message)), 60_000);
}

// ===================== Rutas =====================
export const correoRouter = Router();

correoRouter.get('/correo', async (req, res) => res.json(estadoCorreo(await cuenta(req.user.id))));

// Conectar (o cambiar) un correo por SMTP. Se prueba la conexión antes de guardar.
correoRouter.put('/correo/smtp', sinSoporte, async (req, res) => {
  const b = req.body || {};
  const u = await cuenta(req.user.id);
  const p = PROVEEDORES[b.proveedor] || PROVEEDORES.otro;
  const email = String(b.email || '').trim().toLowerCase();
  if (!emailValido(email)) throw new HttpError(400, 'Escribe tu dirección de correo');
  const host = String(p.host || b.host || '').trim().toLowerCase();
  const puerto = Number(p.puerto || b.puerto) || 465;
  const seguro = p.host ? p.seguro : (b.seguro !== undefined ? !!b.seguro : puerto === 465);
  const usuario = String(b.usuario || email).trim();
  if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host) && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) throw new HttpError(400, 'Escribe el servidor de salida (SMTP), por ejemplo smtp.midominio.es');
  // Solo puertos de correo: así nadie puede usar esta prueba para tocar otros servicios del servidor
  if (![25, 465, 587, 2525].includes(puerto)) throw new HttpError(400, 'El puerto tiene que ser 465, 587, 25 o 2525');
  // Sin contraseña nueva se mantiene la guardada (si es el mismo correo)
  let clave = String(b.clave || '').replace(/\s+/g, b.proveedor === 'gmail' ? '' : ' ').trim();
  if (!clave && u.correo_proveedor === 'smtp' && u.smtp_usuario === usuario) clave = descifrar(u.smtp_clave) || '';
  if (!clave) throw new HttpError(400, 'Escribe la contraseña (de aplicación) de tu correo');
  try {
    await transporteSmtp({ host, puerto, seguro, usuario, clave }).verify();
  } catch (e) {
    throw errorSmtp(e, host, puerto);
  }
  await db.run(`UPDATE usuarios SET correo_proveedor = 'smtp', correo_email = ?, correo_nombre = COALESCE(NULLIF(?, ''), correo_nombre),
    smtp_host = ?, smtp_puerto = ?, smtp_seguro = ?, smtp_usuario = ?, smtp_clave = ?, ms_token = NULL, correo_error = NULL WHERE id = ?`,
  email, String(b.nombre || '').trim().slice(0, 120), host, puerto, seguro ? 1 : 0, usuario, cifrar(clave), req.user.id);
  tokensMs.delete(req.user.id);
  res.json(estadoCorreo(await cuenta(req.user.id)));
});

// Nombre del remitente, firma y recordatorios
correoRouter.put('/correo/ajustes', sinSoporte, async (req, res) => {
  const b = req.body || {};
  const sets = [];
  const vals = [];
  if ('nombre' in b) { sets.push('correo_nombre = ?'); vals.push(String(b.nombre || '').trim().slice(0, 120) || null); }
  if ('firma' in b) { sets.push('correo_firma = ?'); vals.push(String(b.firma ?? '').slice(0, 2000)); }
  if ('recordatorios_activos' in b) { sets.push('recordatorios_activos = ?'); vals.push(b.recordatorios_activos ? 1 : 0); }
  if ('recordatorios_dias' in b) { sets.push('recordatorios_dias = ?'); vals.push(diasRecordatorio(b.recordatorios_dias).join(',')); }
  if (sets.length) await db.run(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = ?`, ...vals, req.user.id);
  res.json(estadoCorreo(await cuenta(req.user.id)));
});

correoRouter.delete('/correo', sinSoporte, async (req, res) => {
  await db.run(`UPDATE usuarios SET correo_proveedor = NULL, correo_email = NULL, smtp_host = NULL, smtp_puerto = NULL, smtp_seguro = NULL,
    smtp_usuario = NULL, smtp_clave = NULL, ms_token = NULL, correo_error = NULL WHERE id = ?`, req.user.id);
  tokensMs.delete(req.user.id);
  res.json(estadoCorreo(await cuenta(req.user.id)));
});

// Email de prueba al propio abogado
correoRouter.post('/correo/prueba', sinSoporte, async (req, res) => {
  const u = await cuenta(req.user.id);
  if (!u?.correo_proveedor) throw new HttpError(409, 'Primero conecta tu correo');
  await enviarComoAbogado(req.user.id, {
    para: [u.correo_email], cc: [], adjuntos: [], copia: false,
    asunto: 'Prueba de envío desde Venia',
    texto: 'Este es un email de prueba. Si lo estás leyendo, tu correo está bien conectado y Venia puede enviar facturas y documentos a tus clientes desde tu dirección.',
  });
  res.json({ ok: true, para: u.correo_email });
});

// Conectar con Microsoft: se va a la página de inicio de sesión de Microsoft y se vuelve a /vuelta
correoRouter.get('/correo/microsoft/conectar', sinSoporte, async (req, res) => {
  if (!microsoftDisponible()) throw new HttpError(503, 'La conexión con Microsoft no está activada en este servidor');
  const state = randomBytes(24).toString('hex');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  estadosMs.set(state, { userId: req.user.id, verifier, hasta: Date.now() + 10 * 60_000 });
  for (const [k, v] of estadosMs) if (v.hasta < Date.now()) estadosMs.delete(k);
  const p = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID, response_type: 'code', redirect_uri: urlVuelta(), response_mode: 'query',
    scope: MS_SCOPES, state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
  });
  res.redirect(`${MS_LOGIN}/authorize?${p}`);
});

correoRouter.get('/correo/microsoft/vuelta', sinSoporte, async (req, res) => {
  const volver = (r) => res.redirect(`/#/perfil?seccion=correo&correo=${r}`);
  const est = estadosMs.get(String(req.query.state || ''));
  estadosMs.delete(String(req.query.state || ''));
  if (!est || est.hasta < Date.now() || est.userId !== req.user.id) return volver('caducado');
  if (req.query.error || !req.query.code) return volver('cancelado');
  try {
    const j = await pedirTokenMs({ grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: urlVuelta(), code_verifier: est.verifier, scope: MS_SCOPES });
    if (!j.refresh_token) throw new Error('Microsoft no ha dado permiso para seguir conectado');
    const me = await (await fetch('https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName,displayName', { headers: { Authorization: `Bearer ${j.access_token}` } })).json();
    const email = String(me.mail || me.userPrincipalName || '').toLowerCase();
    await db.run(`UPDATE usuarios SET correo_proveedor = 'microsoft', correo_email = ?, correo_nombre = COALESCE(correo_nombre, ?), ms_token = ?,
      smtp_host = NULL, smtp_puerto = NULL, smtp_seguro = NULL, smtp_usuario = NULL, smtp_clave = NULL, correo_error = NULL WHERE id = ?`,
    email, me.displayName || null, cifrar(j.refresh_token), req.user.id);
    tokensMs.set(req.user.id, { token: j.access_token, hasta: Date.now() + (Number(j.expires_in) || 3600) * 1000 });
    volver('ok');
  } catch (e) {
    console.error('Conexión con Microsoft:', e.message);
    volver('error');
  }
});

// Texto propuesto para un email (la app lo muestra para que el abogado lo cambie si quiere)
correoRouter.get('/correo/borrador', async (req, res) => {
  res.json(await borrador(req.user.id, { tipo: String(req.query.tipo || 'documentos'), clienteId: Number(req.query.cliente_id), facturaId: Number(req.query.factura_id) }));
});

correoRouter.post('/correo/enviar', sinSoporte, async (req, res) => {
  res.json(await enviarAlCliente(req.user.id, req.body || {}));
});

// PDF de la factura (el mismo que se adjunta)
correoRouter.get('/facturas/:id/pdf', async (req, res) => {
  const { buffer, nombre } = await facturaPdf(req.user.id, Number(req.params.id));
  const ascii = nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, "'");
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${'descargar' in req.query ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.setHeader('Cache-Control', 'private, no-cache');
  res.send(buffer);
});
