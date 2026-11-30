// Cifrado de secretos guardados en la base de datos (contraseña del correo de cada abogado, token de Microsoft).
// AES-256-GCM con una clave que se deriva de CLAVE_CIFRADO o, si no existe, de la clave secreta de Supabase.
// Si esa clave cambia, lo cifrado ya no se puede leer: cada abogado tendría que volver a conectar su correo.
import { createCipheriv, createDecipheriv, randomBytes, hkdfSync } from 'node:crypto';

let clave = null;
function obtenerClave() {
  if (clave) return clave;
  const base = process.env.CLAVE_CIFRADO || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_DB_URL;
  if (!base) throw new Error('Falta CLAVE_CIFRADO para guardar datos cifrados');
  clave = Buffer.from(hkdfSync('sha256', base, 'venia', 'secretos-v1', 32));
  return clave;
}

export function cifrar(texto) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', obtenerClave(), iv);
  const datos = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), datos.toString('base64')].join('.');
}

// Devuelve null si no se puede descifrar (otra clave, dato dañado…)
export function descifrar(guardado) {
  try {
    const [v, iv, tag, datos] = String(guardado || '').split('.');
    if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', obtenerClave(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(datos, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
