// «Exportar mis datos»: un ZIP con todo lo del abogado (RGPD, derecho a la portabilidad).
//   · datos/<módulo>.json y .csv (el CSV con «;» y BOM para que Excel lo abra bien en español)
//   · documentos/<cliente>/<archivo> (la versión actual; si está sombreado, también el original)
//   · plantillas/ (las propias), perfil.json y LEEME.txt
// Se pide la contraseña y da un enlace de un solo uso que dura 2 minutos; no se puede con un acceso de soporte.
// El ZIP se va enviando mientras se crea (no se carga entero en memoria).
import { Router } from 'express';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { extname } from 'node:path';
import { ZipArchive } from 'archiver';
import { db } from './db.js';
import { ENTITIES, PROFILE_FIELDS } from './schema.js';
import { leerArchivo } from './almacen.js';
import { rutaUsuario } from './documentos.js';
import { sinSoporte, auditar } from './soporte.js';
import { HttpError, hoyISO } from './util.js';

const scryptAsync = promisify(scrypt);
async function contrasenaValida(password, guardada) {
  const [, sal, hash] = String(guardada).split('$');
  if (!sal || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  return timingSafeEqual(esperado, await scryptAsync(String(password), Buffer.from(sal, 'hex'), esperado.length));
}

const pases = new Map(); // token → { userId, hasta }
const limpio = (s, max = 80) => String(s ?? '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, max) || 'sin-nombre';

function csv(filas, campos) {
  const celda = (v) => {
    if (v == null) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `﻿${[campos.map((c) => c.label || c.name).join(';'), ...filas.map((f) => campos.map((c) => celda(f[c.name])).join(';'))].join('\r\n')}\r\n`;
}

export const exportarRouter = Router();

exportarRouter.post('/exportar', sinSoporte, async (req, res) => {
  const u = await db.get('SELECT password_hash FROM usuarios WHERE id = ?', req.user.id);
  if (!(await contrasenaValida(req.body?.password || '', u?.password_hash))) throw new HttpError(400, 'La contraseña no es correcta');
  const token = randomBytes(24).toString('hex');
  pases.set(token, { userId: req.user.id, hasta: Date.now() + 2 * 60_000 });
  for (const [k, v] of pases) if (v.hasta < Date.now()) pases.delete(k);
  res.json({ url: `/api/exportar/${token}` });
});

exportarRouter.get('/exportar/:token', sinSoporte, async (req, res) => {
  const pase = pases.get(req.params.token);
  pases.delete(req.params.token);
  if (!pase || pase.hasta < Date.now() || pase.userId !== req.user.id) throw new HttpError(410, 'Este enlace de descarga ya no vale. Vuelve a pedir la exportación.');
  const userId = req.user.id;
  const perfil = await db.get(`SELECT email, ${PROFILE_FIELDS.map((f) => f.name).join(', ')}, created_at FROM usuarios WHERE id = ?`, userId);
  const nombreZip = `Venia - ${limpio(perfil.despacho || perfil.nombre || 'mis datos', 60)} - ${hoyISO()}.zip`;

  const zip = new ZipArchive({ zlib: { level: 6 } });
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreZip.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nombreZip)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  zip.on('warning', (e) => console.error('Exportar (aviso):', e.message));
  zip.on('error', (e) => { console.error('Exportar:', e.message); res.destroy(e); });
  zip.pipe(res);

  // Datos de cada módulo
  const datos = {};
  for (const [tabla, d] of Object.entries(ENTITIES)) {
    const filas = await db.all(`SELECT * FROM ${tabla} WHERE user_id = ? ORDER BY id`, userId);
    for (const f of filas) delete f.user_id;
    datos[tabla] = filas;
    zip.append(JSON.stringify(filas, null, 2), { name: `datos/${tabla}.json` });
    zip.append(csv(filas, [{ name: 'id', label: 'id' }, ...d.fields, ...(d.extraColumns || []), { name: 'creado_por', label: 'Creado por' }, { name: 'created_at', label: 'Creado' }]), { name: `datos/${tabla}.csv` });
  }
  zip.append(JSON.stringify(perfil, null, 2), { name: 'perfil.json' });

  // Documentos: uno a uno, agrupados por cliente
  const clientes = new Map(datos.clientes.map((c) => [c.id, c.nombre]));
  const usados = new Set();
  const nombreUnico = (ruta) => {
    let r = ruta;
    let n = 2;
    while (usados.has(r.toLowerCase())) { r = ruta.replace(/(\.[^./]+)?$/, ` (${n++})$1`); }
    usados.add(r.toLowerCase());
    return r;
  };
  let faltan = 0;
  for (const doc of datos.documentos) {
    if (!doc.archivo) continue;
    const carpeta = `documentos/${limpio(clientes.get(doc.cliente_id) || 'Sin cliente')}`;
    const ext = extname(doc.archivo).toLowerCase();
    const base = limpio(String(doc.nombre_original || doc.nombre).replace(/\.[^.]+$/, ''), 120);
    for (const [archivo, sufijo] of [[doc.archivo, ''], [doc.archivo_original, ' (original sin sombrear)']]) {
      if (!archivo) continue;
      const contenido = await leerArchivo(rutaUsuario(userId, archivo));
      if (!contenido) { faltan++; continue; }
      zip.append(contenido, { name: nombreUnico(`${carpeta}/${base}${sufijo}${ext}`) });
    }
  }
  // Plantillas propias
  for (const p of await db.all('SELECT nombre, archivo FROM plantillas WHERE user_id = ?', userId)) {
    const contenido = await leerArchivo(rutaUsuario(userId, p.archivo));
    if (contenido) zip.append(contenido, { name: nombreUnico(`plantillas/${limpio(p.nombre, 120)}${extname(p.archivo)}`) });
  }
  const resumen = Object.entries(datos).map(([t, f]) => `  ${ENTITIES[t].label}: ${f.length}`).join('\n');
  zip.append([
    `Exportación de Venia · ${perfil.despacho || perfil.nombre || ''} · ${hoyISO()}`, '',
    'Contenido:',
    '  datos/      Cada módulo en JSON (completo) y en CSV (se abre con Excel).',
    '  documentos/ Los archivos de cada cliente. Si un documento está sombreado, va también el original.',
    '  plantillas/ Tus plantillas propias.',
    '  perfil.json Los datos del despacho.', '',
    'Registros:', resumen,
    faltan ? `\nAviso: ${faltan} archivo(s) no se encontraron en el almacén.` : '', '',
  ].join('\r\n'), { name: 'LEEME.txt' });
  await auditar('exportar', 'usuarios', userId, 'Exportó todos sus datos');
  await zip.finalize();
});
