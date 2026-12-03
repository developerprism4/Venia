// Cómputo de plazos procesales (sin dependencias: lo usa la app y se puede probar en Node).
// Arts. 130, 133 y 135 LEC; 182 y 183 LOPJ:
//   · Se empieza a contar el día siguiente a la notificación.
//   · Inhábiles: sábados, domingos, 24 y 31 de diciembre, festivos (nacionales, autonómicos y locales) y, si se
//     indica, todo agosto.
//   · Por días hábiles se saltan los inhábiles. Por días naturales, meses o años (de fecha a fecha), si el último
//     día es inhábil se pasa al siguiente hábil.
//   · Se puede presentar hasta las 15:00 del día hábil siguiente al del vencimiento.
// Fechas en formato 'AAAA-MM-DD'. `festivos`: Map fecha → nombre.

export const sumarDias = (iso, n) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

export function motivoInhabil(iso, festivos = new Map(), agostoInhabil = true) {
  const dia = new Date(`${iso}T12:00:00Z`).getUTCDay();
  if (dia === 0 || dia === 6) return 'fin de semana';
  if (iso.slice(5) === '12-24') return '24 de diciembre';
  if (iso.slice(5) === '12-31') return '31 de diciembre';
  if (festivos.has(iso)) return festivos.get(iso);
  if (agostoInhabil && iso.slice(5, 7) === '08') return 'agosto';
  return null;
}

export function siguienteHabil(iso, festivos, agostoInhabil) {
  let d = sumarDias(iso, 1);
  while (motivoInhabil(d, festivos, agostoInhabil)) d = sumarDias(d, 1);
  return d;
}

// unidad: 'habiles' | 'naturales' | 'meses' | 'anios'
export function calcularPlazo({ desde, cantidad, unidad = 'habiles', agostoInhabil = true, festivos = new Map() }) {
  const saltados = [];
  let vence;
  if (unidad === 'habiles') {
    let d = desde;
    let contados = 0;
    while (contados < cantidad) {
      d = sumarDias(d, 1);
      const m = motivoInhabil(d, festivos, agostoInhabil);
      if (m) saltados.push({ fecha: d, motivo: m }); else contados++;
    }
    vence = d;
  } else if (unidad === 'naturales') {
    vence = sumarDias(desde, cantidad);
  } else {
    // Meses y años: de fecha a fecha; si ese día no existe en el mes de destino, el último de ese mes
    const [y, m, d] = desde.split('-').map(Number);
    const meses = unidad === 'anios' ? cantidad * 12 : cantidad;
    const destino = new Date(Date.UTC(y, m - 1 + meses, 1));
    const ultimo = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth() + 1, 0)).getUTCDate();
    vence = new Date(Date.UTC(destino.getUTCFullYear(), destino.getUTCMonth(), Math.min(d, ultimo))).toISOString().slice(0, 10);
  }
  // Último día inhábil → primer día hábil siguiente
  let prorroga = null;
  const mVence = motivoInhabil(vence, festivos, agostoInhabil);
  if (mVence) {
    prorroga = { de: vence, motivo: mVence };
    vence = siguienteHabil(vence, festivos, agostoInhabil);
  }
  return { vence, saltados, prorroga, presentarHasta: siguienteHabil(vence, festivos, agostoInhabil) };
}
