// Resumen diario por email: plazos, juicios, citas, documentos que caducan y facturas vencidas.
import { Router } from 'express';
import nodemailer from 'nodemailer';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, ROOT } from './db.js';
import { getPerfil } from './auth.js';
import { HttpError, hoyISO, horaActual, sumarDias, fechaCorta, fechaLarga, dinero } from './util.js';
import { traducir } from '../public/i18n.js';

export const smtpConfigurado = () => !!process.env.SMTP_HOST;

// Firma de todos los correos: logo de Venia con su nombre (imagen incrustada, se ve sin descargar nada)
const LOGO_FIRMA = readFileSync(join(ROOT, 'server', 'recursos', 'venia-firma.png'));
const CID_FIRMA = 'firma-venia@venia';
export function conFirma(m) {
  const web = (process.env.APP_URL || '').replace(/\/$/, '');
  const webTxt = web.replace(/^https?:\/\//, '');
  const html = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:16px">
      <tr><td><img src="cid:${CID_FIRMA}" alt="Venia" width="170" height="48" style="display:block;border:0;width:170px;height:48px"></td></tr>
      <tr><td style="padding-top:6px;font:12px/1.5 Arial,Helvetica,sans-serif;color:#64748b">Gestión del despacho${web ? ` · <a href="${web}" style="color:#2563eb;text-decoration:none">${webTxt}</a>` : ''}</td></tr>
    </table>`;
  return {
    ...m,
    html: m.html ? `${m.html}${html}` : m.html,
    text: m.text ? `${m.text}\n\n--\nVenia · Gestión del despacho${web ? `\n${web}` : ''}\n` : m.text,
    attachments: [...(m.attachments || []), ...(m.html ? [{ filename: 'venia.png', content: LOGO_FIRMA, cid: CID_FIRMA, contentDisposition: 'inline' }] : [])],
  };
}

let transporter;
export function transporte() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    // Todos los envíos de Venia pasan por aquí: se les añade la firma
    const enviar = transporter.sendMail.bind(transporter);
    transporter.sendMail = (m, ...resto) => enviar(conFirma(m), ...resto);
  }
  return transporter;
}

// `ocultos`: módulos que el abogado ha ocultado en Configuración; no salen en el email.
export async function construirResumen(userId, diasAntelacion = 3, ocultos = [], idioma = 'es') {
  const hoy = hoyISO();
  const en = idioma === 'en';
  const tr = (x) => (en ? traducir(x) : x);
  const etiqueta = (f) => (f < hoy ? (en ? 'OVERDUE' : 'VENCIDO') : f === hoy ? (en ? 'TODAY' : 'HOY') : '');

  const plazos = await db.all(`
    SELECT p.fecha, p.descripcion, e.numero, e.titulo FROM plazos p
    LEFT JOIN expedientes e ON e.id = p.expediente_id
    WHERE p.user_id = ? AND COALESCE(p.completado, 0) = 0 AND p.fecha <= ?
    ORDER BY p.fecha`, userId, sumarDias(hoy, diasAntelacion));

  const juicios = await db.all(`
    SELECT j.fecha, j.tipo, j.juzgado, j.sala, e.numero, e.titulo FROM juicios j
    LEFT JOIN expedientes e ON e.id = j.expediente_id
    WHERE j.user_id = ? AND substr(j.fecha, 1, 10) BETWEEN ? AND ?
    ORDER BY j.fecha`, userId, hoy, sumarDias(hoy, 7));

  const citas = await db.all(`
    SELECT c.fecha, c.titulo, c.lugar, cl.nombre AS cliente FROM citas c
    LEFT JOIN clientes cl ON cl.id = c.cliente_id
    WHERE c.user_id = ? AND substr(c.fecha, 1, 10) BETWEEN ? AND ?
    ORDER BY c.fecha`, userId, hoy, sumarDias(hoy, 1));

  const documentos = await db.all(`
    SELECT d.caducidad, d.nombre, d.categoria, cl.nombre AS cliente FROM documentos d
    LEFT JOIN clientes cl ON cl.id = d.cliente_id
    WHERE d.user_id = ? AND d.caducidad IS NOT NULL AND d.caducidad <= ?
    ORDER BY d.caducidad`, userId, sumarDias(hoy, 30));

  const facturas = await db.all(`
    SELECT f.numero, f.vencimiento, f.a_pagar, cl.nombre AS cliente FROM facturas f
    LEFT JOIN clientes cl ON cl.id = f.cliente_id
    WHERE f.user_id = ? AND f.estado = 'Emitida' AND f.vencimiento IS NOT NULL AND f.vencimiento < ?
    ORDER BY f.vencimiento`, userId, hoy);

  const exp = (r) => (r.numero ? ` — ${r.numero} ${r.titulo}` : '');
  return [
    { modulo: 'plazos', titulo: en ? '⏰ Deadlines' : '⏰ Plazos', items: plazos.map((p) => ({ fecha: fechaCorta(p.fecha), texto: p.descripcion + exp(p), marca: etiqueta(p.fecha) })) },
    { modulo: 'juicios', titulo: tr('⚖️ Juicios y vistas (próximos 7 días)'), items: juicios.map((j) => ({ fecha: fechaCorta(j.fecha), texto: `${tr(j.tipo)}${exp(j)}${j.juzgado ? ` · ${j.juzgado}` : ''}${j.sala ? ` · ${tr('Sala')} ${j.sala}` : ''}`, marca: etiqueta(j.fecha.slice(0, 10)) })) },
    { modulo: 'citas', titulo: tr('📅 Citas de hoy y mañana'), items: citas.map((c) => ({ fecha: fechaCorta(c.fecha), texto: `${c.titulo}${c.cliente ? ` — ${c.cliente}` : ''}${c.lugar ? ` · ${c.lugar}` : ''}`, marca: etiqueta(c.fecha.slice(0, 10)) })) },
    { modulo: 'documentos', titulo: tr('📎 Documentos que caducan'), items: documentos.map((d) => ({ fecha: fechaCorta(d.caducidad), texto: `${d.nombre} (${tr(d.categoria || 'Documento')}) — ${d.cliente}`, marca: d.caducidad < hoy ? (en ? 'EXPIRED' : 'CADUCADO') : '' })) },
    { modulo: 'facturas', titulo: tr('🧾 Facturas vencidas sin cobrar'), items: facturas.map((f) => ({ fecha: fechaCorta(f.vencimiento), texto: `${f.numero} — ${f.cliente} · ${dinero(f.a_pagar)}`, marca: '' })) },
  ].filter((s) => s.items.length && !ocultos.includes(s.modulo));
}

const escHtml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function componerEmail(perfil, secciones) {
  const url = process.env.APP_URL;
  const en = perfil.preferencias?.idioma === 'en';
  const fechaHoy = en ? new Date(`${hoyISO()}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : fechaLarga(hoyISO());
  const titulo = en ? `Summary for ${fechaHoy}` : `Resumen del ${fechaHoy}`;
  const total = secciones.reduce((n, s) => n + s.items.length, 0);
  const cuerpo = secciones.map((s) => `
    <h3 style="margin:20px 0 6px;font-size:15px;color:#1f3a5f">${escHtml(s.titulo)}</h3>
    <table style="border-collapse:collapse;width:100%;font-size:14px">
      ${s.items.map((i) => `<tr>
        <td style="padding:4px 8px 4px 0;white-space:nowrap;color:#555;vertical-align:top">${escHtml(i.fecha)}</td>
        <td style="padding:4px 0">${i.marca ? `<strong style="color:#b42318">${escHtml(i.marca)}</strong> ` : ''}${escHtml(i.texto)}</td>
      </tr>`).join('')}
    </table>`).join('');
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;color:#1a1a1a">
    <h2 style="margin:0 0 4px;font-size:18px">${escHtml(titulo)}</h2>
    <p style="margin:0;color:#555">${en ? 'Hello' : 'Hola'} ${escHtml(perfil.nombre || '')}, ${en ? (total ? `you have ${total} alert${total === 1 ? '' : 's'}.` : 'you have nothing pending. This is a test message.') : (total ? `tienes ${total} aviso${total === 1 ? '' : 's'}.` : 'no tienes nada pendiente. Este es un mensaje de prueba.')}</p>
    ${cuerpo}
    ${url ? `<p style="margin-top:24px"><a href="${escHtml(url)}" style="color:#2563eb">${en ? 'Open Venia' : 'Abrir Venia'}</a></p>` : ''}
  </div>`;
  const text = [titulo, '',
    ...secciones.flatMap((s) => [s.titulo, ...s.items.map((i) => `  ${i.fecha}  ${i.marca ? `[${i.marca}] ` : ''}${i.texto}`), '']),
    total ? '' : (en ? 'You have nothing pending.' : 'No tienes nada pendiente.'), url || ''].join('\n');
  return { html, text, total };
}

export async function enviarResumen(userId, { forzar = false } = {}) {
  const perfil = await getPerfil(userId);
  const secciones = await construirResumen(userId, perfil.avisos_dias ?? 3, perfil.preferencias?.ocultos || [], perfil.preferencias?.idioma);
  const { html, text, total } = componerEmail(perfil, secciones);
  if (!total && !forzar) return { enviado: false, total };
  await transporte().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: perfil.avisos_email || perfil.email,
    subject: perfil.preferencias?.idioma === 'en'
      ? (total ? `${total} alert${total === 1 ? '' : 's'} for today` : 'Test alert')
      : (total ? `${total} aviso${total === 1 ? '' : 's'} para hoy` : 'Aviso de prueba'),
    html,
    text,
  });
  return { enviado: true, total, para: perfil.avisos_email || perfil.email };
}

// Comprueba cada minuto qué abogados deben recibir hoy su resumen.
export function iniciarAvisos() {
  if (!smtpConfigurado()) {
    console.log('  Avisos por email: desactivados (configura SMTP_HOST en .env)');
    return;
  }
  console.log('  Avisos por email: activos');
  const tick = async () => {
    const hoy = hoyISO();
    const pendientes = await db.all(`
      SELECT id FROM usuarios
      WHERE avisos_activos = 1 AND COALESCE(avisos_hora, '08:00') <= ? AND COALESCE(avisos_ultimo, '') != ?`, horaActual(), hoy);
    for (const u of pendientes) {
      await db.run('UPDATE usuarios SET avisos_ultimo = ? WHERE id = ?', hoy, u.id);
      try {
        await enviarResumen(u.id);
      } catch (e) {
        console.error(`Error enviando el resumen al usuario ${u.id}:`, e.message);
      }
    }
  };
  setInterval(tick, 60_000);
  tick();
}

export const avisosRouter = Router();

avisosRouter.get('/avisos/estado', (_req, res) => res.json({ smtp: smtpConfigurado() }));

avisosRouter.post('/avisos/prueba', async (req, res) => {
  if (!smtpConfigurado()) throw new HttpError(400, 'El servidor de correo no está configurado. Rellena los datos SMTP en el archivo .env y reinicia.');
  try {
    res.json(await enviarResumen(req.user.id, { forzar: true }));
  } catch (e) {
    throw new HttpError(502, `No se pudo enviar el email: ${e.message}`);
  }
});
