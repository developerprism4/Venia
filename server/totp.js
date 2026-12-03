// Códigos de 6 cifras de las apps de autenticación (TOTP, RFC 6238: HMAC-SHA1, 30 s), sin dependencias.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buf) {
  let bits = 0;
  let valor = 0;
  let out = '';
  for (const b of buf) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5) { out += B32[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(valor << (5 - bits)) & 31];
  return out;
}

export function deBase32(texto) {
  const limpio = String(texto).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let valor = 0;
  const out = [];
  for (const c of limpio) {
    valor = (valor << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) { out.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const nuevoSecreto = () => base32(randomBytes(20));

// Código del paso de 30 s número `paso`
export function codigoTotp(secreto, paso) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const h = createHmac('sha1', deBase32(secreto)).update(contador).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

// Devuelve el paso que coincide (para no aceptar dos veces el mismo código) o null.
// Se admite un paso antes y otro después por si el reloj del móvil va un poco desfasado.
export function verificarTotp(secreto, codigo, ultimoPaso = -1, ahora = Date.now()) {
  const c = String(codigo || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const actual = Math.floor(ahora / 30_000);
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (paso <= ultimoPaso) continue;
    const esperado = codigoTotp(secreto, paso);
    if (timingSafeEqual(Buffer.from(esperado), Buffer.from(c))) return paso;
  }
  return null;
}

export const urlOtpauth = (secreto, cuenta, emisor = 'Venia') =>
  `otpauth://totp/${encodeURIComponent(emisor)}:${encodeURIComponent(cuenta)}?secret=${secreto}&issuer=${encodeURIComponent(emisor)}&algorithm=SHA1&digits=6&period=30`;

// Códigos de recuperación de un solo uso: «abcd-efgh» (sin letras que se confunden)
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
export function codigosRecuperacion(n = 10) {
  return Array.from({ length: n }, () => {
    const b = randomBytes(8);
    const s = [...b].map((x) => LETRAS[x % LETRAS.length]).join('');
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}
