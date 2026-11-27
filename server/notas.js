// Notas propias en las citas importadas de Outlook o Google.
// Las citas importadas se vuelven a descargar en cada sincronización (cambian de id), así que la nota
// se guarda aparte, ligada a la cita por su identificador del calendario (uid) y su hora de inicio
// (las repeticiones de una cita periódica comparten uid). Si la cita se borra en Outlook, su nota deja de verse.
import { Router } from 'express';
import { db } from './db.js';
import { HttpError } from './util.js';
import { auditar } from './soporte.js';

const MAX = 10_000;

export async function iniciarNotas() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS notas_externos (
      user_id integer NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      uid text NOT NULL,
      inicio text NOT NULL,
      texto text NOT NULL,
      actualizado text NOT NULL,
      PRIMARY KEY (user_id, uid, inicio)
    );
    -- Las notas generales de cada día ya no existen
    DROP TABLE IF EXISTS notas_dia;
  `);
}

export const notasRouter = Router();

// Guarda la nota de una cita importada (vacía = se borra)
// La cita se identifica por su uid y su inicio (no por el id, que cambia en cada sincronización)
notasRouter.put('/outlook/nota', async (req, res) => {
  const uid = String(req.body?.uid || '');
  const inicio = String(req.body?.inicio || '');
  const ev = await db.get(`SELECT inicio, titulo FROM eventos_externos WHERE user_id = ? AND COALESCE(uid, 'sin-uid:' || titulo) = ? AND inicio = ?`, req.user.id, uid, inicio);
  if (!ev) throw new HttpError(404, 'Cita no encontrada. Puede que se haya borrado de tu calendario.');
  const texto = String(req.body?.texto ?? '').replace(/\r/g, '').trimEnd();
  if (texto.length > MAX) throw new HttpError(400, 'La nota es demasiado larga');
  if (!texto.trim()) {
    const r = await db.run('DELETE FROM notas_externos WHERE user_id = ? AND uid = ? AND inicio = ?', req.user.id, uid, ev.inicio);
    if (r.changes) await auditar('borrar', 'notas_externos', null, `Borró la nota de la cita «${ev.titulo}» del calendario`);
  } else {
    await db.run(`INSERT INTO notas_externos (user_id, uid, inicio, texto, actualizado) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (user_id, uid, inicio) DO UPDATE SET texto = EXCLUDED.texto, actualizado = EXCLUDED.actualizado`,
    req.user.id, uid, ev.inicio, texto, new Date().toISOString());
    await auditar('editar', 'notas_externos', null, `Escribió una nota en la cita «${ev.titulo}» del calendario`);
  }
  res.json({ nota: texto.trim() ? texto : '' });
});
