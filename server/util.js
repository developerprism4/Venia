// Utilidades compartidas: fechas en la zona horaria del despacho, formato y errores HTTP.

// Las fechas se calculan siempre en una zona explícita y no con la hora del sistema:
// un Windows con el cambio de horario de verano desactivado daría una hora de desfase.
function zonaValida(z) {
  try { new Intl.DateTimeFormat('es-ES', { timeZone: z }); return true; } catch { return false; }
}
export const ZONA = zonaValida(process.env.ZONA_HORARIA || '') ? process.env.ZONA_HORARIA : 'Europe/Madrid';
if (process.env.ZONA_HORARIA && ZONA !== process.env.ZONA_HORARIA) {
  console.warn(`ZONA_HORARIA «${process.env.ZONA_HORARIA}» no es válida; se usa Europe/Madrid`);
}

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const partes = (d) => Object.fromEntries(formato.formatToParts(d).map((p) => [p.type, p.value]));

export function hoyISO(d = new Date()) {
  const p = partes(d);
  return `${p.year}-${p.month}-${p.day}`;
}

export function ahoraISO(d = new Date()) {
  const p = partes(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function horaActual(d = new Date()) {
  const p = partes(d);
  return `${p.hour}:${p.minute}`;
}

// Aritmética de calendario pura (sin zonas): 'YYYY-MM-DD' + n días.
export function sumarDias(iso, n) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function fechaLarga(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${y}`;
}

export function fechaCorta(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  const hora = iso.length > 10 ? ` ${iso.slice(11, 16)}` : '';
  return `${d}/${m}/${y}${hora}`;
}

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const dinero = (n) => (n == null || n === '' ? '' : euros.format(Number(n)));

export const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
