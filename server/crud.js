// API genérica para todas las entidades de schema.js:
//   GET/POST /api/:entidad    GET/PUT/DELETE /api/:entidad/:id
// Cada consulta está filtrada por el usuario de la sesión.
import { Router } from 'express';
import { db, tx, aLaVez, AHORA_SQL } from './db.js';
import { ENTITIES } from './schema.js';
import { HttpError, hoyISO, ahoraISO, redondear } from './util.js';
import { auditar, autorSoporte } from './soporte.js';
import { ZONA } from './util.js';

// Fecha de creación (guardada en UTC) en la hora local: «AAAA-MM-DDTHH:MM»
const FORMATO_LOCAL = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fechaLocal = (utc) => {
  if (!utc) return null;
  const d = new Date(`${String(utc).replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? null : FORMATO_LOCAL.format(d).replace(' ', 'T');
};

// Quién crea el registro: el abogado o, con un acceso de soporte, el administrador
async function autor(userId) {
  const admin = autorSoporte();
  if (admin) return `${admin} (soporte)`;
  return (await db.get('SELECT nombre FROM usuarios WHERE id = ?', userId))?.nombre || null;
}

// Texto para el historial de un acceso de soporte: «Cliente «Ana Pérez»»
function rotulo(entity, row) {
  const d = ENTITIES[entity];
  const partes = [d.displayPrefix && row[d.displayPrefix], row[d.display]].filter((x) => x != null && x !== '');
  return `${d.singular} «${partes.join(' ') || `#${row.id}`}»`;
}

const RX_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RX_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function getDef(entity) {
  const d = Object.hasOwn(ENTITIES, entity) ? ENTITIES[entity] : null;
  if (!d) throw new HttpError(404, 'Recurso no encontrado');
  return d;
}

function resolveDefault(f) {
  if (f.default === '@today') return hoyISO();
  if (f.default === '@now') return ahoraISO();
  return f.default;
}

function cleanLines(v) {
  let arr = v;
  if (typeof v === 'string') {
    try { arr = JSON.parse(v); } catch { throw new HttpError(400, 'Conceptos no válidos'); }
  }
  if (!Array.isArray(arr)) throw new HttpError(400, 'Conceptos no válidos');
  return arr.slice(0, 200).map((l) => {
    const cantidad = Number(String(l?.cantidad ?? 1).replace(',', '.'));
    const precio = Number(String(l?.precio ?? 0).replace(',', '.'));
    const gasto = Number(l?.gasto_id);
    const hora = Number(l?.hora_id);
    return {
      concepto: String(l?.concepto ?? '').trim().slice(0, 500),
      cantidad: Number.isFinite(cantidad) ? cantidad : 1,
      precio: Number.isFinite(precio) ? redondear(precio) : 0,
      suplido: !!l?.suplido,
      gasto_id: Number.isInteger(gasto) && gasto > 0 ? gasto : null,
      hora_id: Number.isInteger(hora) && hora > 0 ? hora : null,
    };
  }).filter((l) => l.concepto || l.precio);
}

export function cleanValue(f, v) {
  if (v === undefined || v === null || v === '') return f.type === 'checkbox' ? 0 : null;
  switch (f.type) {
    case 'checkbox':
      return v === true || v === 1 || v === '1' || v === 'true' || v === 'on' ? 1 : 0;
    case 'number':
    case 'money': {
      const n = Number(String(v).replace(',', '.'));
      if (!Number.isFinite(n)) throw new HttpError(400, `«${f.label}» debe ser un número`);
      return f.type === 'money' ? redondear(n) : n;
    }
    case 'ref': {
      const n = Number(v);
      if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Valor no válido en «${f.label}»`);
      return n;
    }
    case 'date': {
      const s = String(v).slice(0, 10);
      if (!RX_DATE.test(s)) throw new HttpError(400, `Fecha no válida en «${f.label}»`);
      return s;
    }
    case 'datetime': {
      const s = String(v).slice(0, 16);
      if (!RX_DATETIME.test(s)) throw new HttpError(400, `Fecha y hora no válidas en «${f.label}»`);
      return s;
    }
    case 'select': {
      const s = String(v).trim();
      if (!f.options.includes(s)) throw new HttpError(400, `Valor no válido en «${f.label}»`);
      return s;
    }
    case 'lines':
      return JSON.stringify(cleanLines(v));
    default:
      return String(v).trim().slice(0, 20000) || null;
  }
}

// Construye los datos a guardar. En una edición solo se tocan los campos enviados.
function buildData(d, body, existing) {
  const data = {};
  for (const f of d.fields) {
    if (f.computed || f.readonly) continue;
    if (f.name in body) data[f.name] = cleanValue(f, body[f.name]);
    else if (!existing) data[f.name] = cleanValue(f, f.default !== undefined ? resolveDefault(f) : null);
  }
  return data;
}

function validarObligatorios(d, merged) {
  for (const f of d.fields) {
    if (f.required && !(f.requiredUnless && merged[f.requiredUnless] != null) && (merged[f.name] == null || merged[f.name] === '')) {
      throw new HttpError(400, `El campo «${f.label}» es obligatorio`);
    }
  }
}

export async function getOwned(entity, id, userId) {
  getDef(entity);
  const row = await db.get(`SELECT * FROM ${entity} WHERE id = ? AND user_id = ?`, Number(id) || 0, userId);
  if (!row) throw new HttpError(404, `${ENTITIES[entity].singular} no encontrado`);
  return row;
}

async function checkRefs(d, data, userId) {
  for (const f of d.fields) {
    if (f.type !== 'ref' || f.readonly || data[f.name] == null) continue;
    const ok = await db.get(`SELECT 1 FROM ${f.ref} WHERE id = ? AND user_id = ?`, data[f.name], userId);
    if (!ok) throw new HttpError(400, `${ENTITIES[f.ref].singular} no válido en «${f.label}»`);
  }
}

// Si un registro tiene cliente y expediente, ambos deben cuadrar.
// Si solo se indica el expediente, se rellena el cliente automáticamente.
async function syncClienteExpediente(d, merged, data, userId) {
  const names = new Set(d.fields.map((f) => f.name));
  if (!names.has('cliente_id') || !names.has('expediente_id') || merged.expediente_id == null) return;
  const exp = await db.get('SELECT cliente_id FROM expedientes WHERE id = ? AND user_id = ?', merged.expediente_id, userId);
  if (!exp) return; // checkRefs dará el error
  if (exp.cliente_id == null) return; // asunto sin cliente: vale para cualquiera
  if (merged.cliente_id == null) {
    data.cliente_id = merged.cliente_id = exp.cliente_id;
  } else if (merged.cliente_id !== exp.cliente_id) {
    throw new HttpError(400, 'El asunto seleccionado no pertenece a ese cliente');
  }
}

export function serialize(entity, row) {
  if (!row) return row;
  const out = { ...row };
  delete out.user_id;
  if ('created_at' in out) out.created_at = fechaLocal(out.created_at);
  for (const f of ENTITIES[entity].fields) {
    if (f.type === 'lines') {
      try { out[f.name] = JSON.parse(out[f.name] || '[]'); } catch { out[f.name] = []; }
    }
  }
  return out;
}

export async function siguienteNumero(table, userId, prefix, digits) {
  const rows = await db.all(`SELECT numero FROM ${table} WHERE user_id = ? AND substr(numero, 1, ?::int) = ?`, userId, prefix.length, prefix);
  let max = 0;
  for (const r of rows) {
    const n = parseInt(r.numero.slice(prefix.length), 10);
    if (n > max) max = n;
  }
  return prefix + String(max + 1).padStart(digits, '0');
}

async function numeroUnico(table, userId, numero, id) {
  if (!numero) return;
  const dup = await db.get(`SELECT 1 FROM ${table} WHERE user_id = ? AND numero = ? AND id != ?`, userId, numero, id ?? 0);
  if (dup) throw new HttpError(409, `Ya existe el número ${numero}`);
}

export function calcularTotales(rec) {
  let lineas = rec.lineas;
  if (typeof lineas === 'string') lineas = JSON.parse(lineas || '[]');
  let base = 0;
  let sup = 0;
  for (const l of lineas || []) {
    const imp = redondear((Number(l.cantidad) || 0) * (Number(l.precio) || 0));
    if (l.suplido) sup += imp; else base += imp;
  }
  base = redondear(base);
  const cuota_iva = redondear((base * (Number(rec.iva) || 0)) / 100);
  const cuota_irpf = redondear((base * (Number(rec.irpf) || 0)) / 100);
  const suplidos = redondear(sup);
  const total = redondear(base + cuota_iva - cuota_irpf + suplidos);
  const a_pagar = redondear(total - (Number(rec.provision_aplicada) || 0));
  return { base, cuota_iva, cuota_irpf, suplidos, total, a_pagar };
}

// Comprueba la letra de control de un DNI o NIE español; otros formatos (CIF, pasaporte) se aceptan.
function errorNif(nif) {
  const m = nif.match(/^([XYZ]?)(\d{7,8})([A-Z])$/);
  if (!m || (m[1] && m[2].length !== 7) || (!m[1] && m[2].length !== 8)) return null;
  const num = Number(({ X: '0', Y: '1', Z: '2' }[m[1]] || '') + m[2]);
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[num % 23] === m[3] ? null : 'La letra del DNI/NIE no es correcta';
}

// Reglas específicas de cada entidad.
const hooks = {
  clientes: {
    beforeSave(data) {
      if (!data.nif) return;
      data.nif = data.nif.toUpperCase().replace(/[\s.-]/g, '');
      const fallo = errorNif(data.nif);
      if (fallo) throw new HttpError(400, fallo);
    },
  },

  // Pago de una factura: tiene que ser del mismo cliente y estar emitida; pagada entera pasa a «Pagada»
  pagos: {
    async beforeSave(data, existing, userId, merged) {
      if (!merged.factura_id) return;
      const f = await db.get('SELECT cliente_id, expediente_id, estado FROM facturas WHERE id = ? AND user_id = ?', merged.factura_id, userId);
      if (!f) return; // checkRefs dará el error
      if (f.cliente_id !== merged.cliente_id) throw new HttpError(400, 'La minuta elegida es de otro cliente');
      if (!['Emitida', 'Pagada'].includes(f.estado)) throw new HttpError(400, 'Solo se pueden registrar pagos de minutas emitidas');
      if (merged.expediente_id == null && f.expediente_id) data.expediente_id = merged.expediente_id = f.expediente_id;
    },
    async afterSave(row, existing, userId) {
      await estadoFacturaPorPagos(row.factura_id, userId, false);
      if (existing?.factura_id && existing.factura_id !== row.factura_id) await estadoFacturaPorPagos(existing.factura_id, userId, true);
      else if (existing) await estadoFacturaPorPagos(row.factura_id, userId, true);
    },
    async afterDelete(row, userId) {
      await estadoFacturaPorPagos(row.factura_id, userId, true);
    },
  },

  // Horas: si no tiene tarifa propia se usa la del despacho; el importe es horas × tarifa
  horas: {
    async beforeSave(data, existing, userId, merged) {
      if (merged.horas != null && (merged.horas <= 0 || merged.horas > 24 * 31)) throw new HttpError(400, 'Las horas no son válidas');
      if (merged.tarifa == null) {
        const u = await db.get('SELECT tarifa_hora FROM usuarios WHERE id = ?', userId);
        if (u?.tarifa_hora != null) data.tarifa = merged.tarifa = Number(u.tarifa_hora);
      }
      data.importe = merged.importe = merged.tarifa != null ? redondear((Number(merged.horas) || 0) * Number(merged.tarifa)) : null;
    },
  },

  expedientes: {
    async beforeSave(data, existing, userId, merged) {
      if (!merged.numero) {
        data.numero = merged.numero = await siguienteNumero('expedientes', userId, `EXP-${hoyISO().slice(0, 4)}-`, 3);
      }
      await numeroUnico('expedientes', userId, merged.numero, existing?.id);
    },
  },

  facturas: {
    async beforeSave(data, existing, userId, merged) {
      if (existing && existing.estado !== 'Borrador') {
        // Factura ya emitida: su contenido queda bloqueado, solo cambia el estado.
        const nuevo = data.estado ?? existing.estado;
        for (const k of Object.keys(data)) delete data[k];
        if (nuevo === 'Borrador') throw new HttpError(400, 'Una minuta emitida no puede volver a borrador. Anúlala y crea una nueva.');
        if (existing.estado === 'Anulada' && nuevo !== 'Anulada') throw new HttpError(400, 'Una minuta anulada no se puede reactivar');
        data.estado = nuevo;
        return;
      }
      const lineas = JSON.parse(merged.lineas || '[]');
      for (const l of lineas) {
        if (!l.gasto_id) continue;
        const g = await db.get('SELECT factura_id FROM gastos WHERE id = ? AND user_id = ?', l.gasto_id, userId);
        if (!g) throw new HttpError(400, 'Uno de los gastos de la minuta no existe');
        if (g.factura_id && g.factura_id !== existing?.id) {
          throw new HttpError(400, `El gasto «${l.concepto}» ya está incluido en otra minuta`);
        }
      }
      for (const l of lineas) {
        if (!l.hora_id) continue;
        const h = await db.get('SELECT factura_id FROM horas WHERE id = ? AND user_id = ?', l.hora_id, userId);
        if (!h) throw new HttpError(400, 'Uno de los registros de horas de la minuta no existe');
        if (h.factura_id && h.factura_id !== existing?.id) throw new HttpError(400, `Las horas «${l.concepto}» ya están incluidas en otra minuta`);
      }
      const totales = calcularTotales(merged);
      Object.assign(data, totales);
      Object.assign(merged, totales);
      if (merged.estado !== 'Borrador') {
        if (!lineas.length) throw new HttpError(400, 'No se puede emitir una minuta sin conceptos');
        if (!merged.numero) {
          data.numero = merged.numero = await siguienteNumero('facturas', userId, `${merged.fecha.slice(0, 4)}/`, 4);
        }
      }
      await numeroUnico('facturas', userId, merged.numero, existing?.id);
    },
    async afterSave(row, existing, userId) {
      if (row.estado === 'Anulada') {
        // Los gastos de una factura anulada vuelven a estar disponibles
        await db.run('UPDATE gastos SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
      await db.run('UPDATE horas SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
        return;
      }
      if (existing && existing.estado !== 'Borrador') return;
      await db.run('UPDATE gastos SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
      await db.run('UPDATE horas SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
      for (const l of JSON.parse(row.lineas || '[]')) {
        if (l.gasto_id) await db.run('UPDATE gastos SET factura_id = ? WHERE id = ? AND user_id = ?', row.id, l.gasto_id, userId);
        if (l.hora_id) await db.run('UPDATE horas SET factura_id = ? WHERE id = ? AND user_id = ?', row.id, l.hora_id, userId);
      }
    },
    async beforeDelete(row, userId) {
      if (row.estado !== 'Borrador') {
        throw new HttpError(409, 'Solo se pueden borrar borradores. Las minutas emitidas se anulan cambiando su estado.');
      }
      await db.run('UPDATE gastos SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
      await db.run('UPDATE horas SET factura_id = NULL WHERE factura_id = ? AND user_id = ?', row.id, userId);
    },
  },
};

// Una factura emitida pasa a «Pagada» cuando lo pagado llega al total a pagar.
// Si se borra o se rebaja un pago (`puedeVolver`) y ya no llega, vuelve a «Emitida».
async function estadoFacturaPorPagos(facturaId, userId, puedeVolver) {
  if (!facturaId) return;
  const f = await db.get('SELECT estado, a_pagar FROM facturas WHERE id = ? AND user_id = ?', facturaId, userId);
  if (!f || !['Emitida', 'Pagada'].includes(f.estado)) return;
  const { pagado } = await db.get('SELECT COALESCE(SUM(importe), 0) AS pagado FROM pagos WHERE factura_id = ? AND user_id = ?', facturaId, userId);
  const completa = Number(pagado) + 0.005 >= Number(f.a_pagar || 0);
  if (completa && f.estado === 'Emitida') await db.run(`UPDATE facturas SET estado = 'Pagada' WHERE id = ? AND user_id = ?`, facturaId, userId);
  else if (!completa && f.estado === 'Pagada' && puedeVolver) await db.run(`UPDATE facturas SET estado = 'Emitida' WHERE id = ? AND user_id = ?`, facturaId, userId);
}

export function registerHooks(entity, h) {
  hooks[entity] = { ...(hooks[entity] || {}), ...h };
}

// Crea (id = null) o actualiza un registro. `extra` son columnas internas ya validadas.
export async function guardar(entity, userId, body, id = null, extra = {}) {
  const d = getDef(entity);
  return tx(async () => {
    const existing = id ? await getOwned(entity, id, userId) : null;
    const data = buildData(d, body || {}, existing);
    const merged = { ...(existing || {}), ...data };
    // Primero se completa el cliente a partir del asunto; después se exigen los obligatorios.
    await syncClienteExpediente(d, merged, data, userId);
    validarObligatorios(d, merged);
    await checkRefs(d, data, userId);
    await hooks[entity]?.beforeSave?.(data, existing, userId, merged);
    Object.assign(data, extra);
    const cols = Object.keys(data);
    let rowId = existing?.id;
    if (existing) {
      if (cols.length) {
        await db.run(`UPDATE ${entity} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ${AHORA_SQL} WHERE id = ? AND user_id = ?`,
          ...cols.map((c) => data[c]), existing.id, userId);
      }
    } else {
      data.creado_por = await autor(userId);
      cols.push('creado_por');
      const r = await db.run(`INSERT INTO ${entity} (user_id${cols.map((c) => `, ${c}`).join('')}) VALUES (?${', ?'.repeat(cols.length)})`,
        userId, ...cols.map((c) => data[c]));
      rowId = Number(r.lastInsertRowid);
    }
    const row = await getOwned(entity, rowId, userId);
    await hooks[entity]?.afterSave?.(row, existing, userId);
    if (existing) {
      const cambiados = d.fields.filter((f) => f.name in data && String(existing[f.name] ?? '') !== String(row[f.name] ?? '')).map((f) => f.label);
      if (cambiados.length) await auditar('editar', entity, row.id, `Cambió ${rotulo(entity, row)}: ${cambiados.join(', ')}`);
    } else {
      await auditar('crear', entity, row.id, `Creó ${rotulo(entity, row)}`);
    }
    return serialize(entity, row);
  });
}

async function referencias(entity, id, userId) {
  const out = [];
  for (const [name, d2] of Object.entries(ENTITIES)) {
    for (const f of d2.fields) {
      // Los que se borran con el registro (justificantes de un gasto) no impiden borrarlo
      if (f.type !== 'ref' || f.ref !== entity || f.readonly || f.cascade) continue;
      const { n } = await db.get(`SELECT COUNT(*) AS n FROM ${name} WHERE user_id = ? AND ${f.name} = ?`, userId, id);
      if (n) out.push(`${n} ${n === 1 ? d2.singular.toLowerCase() : d2.label.toLowerCase()}`);
    }
  }
  return out;
}

export async function borrar(entity, id, userId) {
  getDef(entity);
  return tx(async () => {
    const row = await getOwned(entity, id, userId);
    const refs = await referencias(entity, row.id, userId);
    if (refs.length) {
      throw new HttpError(409, `No se puede borrar: tiene ${refs.join(', ')} asociados. Bórralos o cámbialos antes.`);
    }
    await hooks[entity]?.beforeDelete?.(row, userId);
    await db.run(`DELETE FROM ${entity} WHERE id = ? AND user_id = ?`, row.id, userId);
    await hooks[entity]?.afterDelete?.(row, userId);
    await auditar('borrar', entity, row.id, `Borró ${rotulo(entity, row)}`);
    return { ok: true };
  });
}

// Todo lo que cuelga de un cliente: registros con su cliente_id o con alguno de sus asuntos.
async function alcanceCliente(clienteId, userId) {
  const asuntos = (await db.all('SELECT id FROM expedientes WHERE user_id = ? AND cliente_id = ?', userId, clienteId)).map((r) => r.id);
  const out = [];
  for (const [name, d] of Object.entries(ENTITIES)) {
    if (name === 'clientes') continue;
    const campos = new Set(d.fields.map((f) => f.name));
    const cond = [];
    const params = [];
    if (campos.has('cliente_id')) { cond.push('cliente_id = ?'); params.push(clienteId); }
    if (name !== 'expedientes' && campos.has('expediente_id') && asuntos.length) {
      cond.push(`expediente_id IN (${asuntos.map(() => '?').join(', ')})`);
      params.push(...asuntos);
    }
    // Justificantes de los gastos del cliente (también los que no tienen cliente ni asunto propios)
    if (name === 'documentos') {
      const deGastos = ['cliente_id = ?', ...(asuntos.length ? [`expediente_id IN (${asuntos.map(() => '?').join(', ')})`] : [])].join(' OR ');
      cond.push(`gasto_id IN (SELECT id FROM gastos WHERE user_id = ? AND (${deGastos}))`);
      params.push(userId, clienteId, ...asuntos);
    }
    if (cond.length) out.push({ name, where: `user_id = ? AND (${cond.join(' OR ')})`, params: [userId, ...params] });
  }
  return out;
}

// Lo que hay que hacer tras borrar un registro fuera del CRUD (p. ej. borrar el archivo de un documento)
export async function trasBorrar(entity, row, userId) {
  await hooks[entity]?.afterDelete?.(row, userId);
}

export async function dependenciasCliente(id, userId) {
  const c = await getOwned('clientes', id, userId);
  const alcance = await alcanceCliente(c.id, userId);
  // Los recuentos van en paralelo (cada consulta a Supabase es un viaje por internet)
  const f = alcance.find((a) => a.name === 'facturas');
  const resultados = await aLaVez([
    ...alcance.map((a) => () => db.get(`SELECT COUNT(*) AS n FROM ${a.name} WHERE ${a.where}`, ...a.params)),
    // Las facturas emitidas, pagadas o anuladas forman parte de la numeración y deben conservarse.
    () => db.get(`SELECT COUNT(*) AS n FROM facturas WHERE ${f.where} AND estado != 'Borrador'`, ...f.params),
  ]);
  const conteos = alcance.map((a, i) => ({ entidad: a.name, label: ENTITIES[a.name].label, singular: ENTITIES[a.name].singular, n: resultados[i].n })).filter((x) => x.n);
  const facturasConservar = resultados.at(-1).n;
  return { cliente: c.nombre, conteos, facturasConservar };
}

// Borra el cliente y todo lo suyo (documentos y archivos incluidos) en una sola transacción.
export async function borrarClienteCompleto(id, userId) {
  const documentos = [];
  const bloqueo = (n) => new HttpError(409, `No se puede borrar: tiene ${n === 1 ? '1 minuta emitida' : `${n} minutas emitidas`} (pagada o anulada incluidas) que la ley obliga a conservar.`);
  // Los recuentos se hacen antes, en paralelo; dentro de la transacción solo se vuelve a comprobar lo legal
  const dep = await dependenciasCliente(id, userId);
  if (dep.facturasConservar) throw bloqueo(dep.facturasConservar);
  const resultado = await tx(async () => {
    const clienteId = Number(id);
    const alcance = await alcanceCliente(clienteId, userId);
    const f = alcance.find((a) => a.name === 'facturas');
    const { n: emitidas } = await db.get(`SELECT COUNT(*) AS n FROM facturas WHERE ${f.where} AND estado != 'Borrador'`, ...f.params);
    if (emitidas) throw bloqueo(emitidas);
    await db.run(`UPDATE gastos SET factura_id = NULL WHERE user_id = ? AND factura_id IN (SELECT id FROM facturas WHERE ${f.where})`, userId, ...f.params);
    await db.run(`UPDATE horas SET factura_id = NULL WHERE user_id = ? AND factura_id IN (SELECT id FROM facturas WHERE ${f.where})`, userId, ...f.params);
    const d = alcance.find((a) => a.name === 'documentos');
    documentos.push(...await db.all(`SELECT * FROM documentos WHERE ${d.where}`, ...d.params));
    // Primero lo que cuelga de los asuntos; después los asuntos y por último el cliente.
    const orden = [...alcance.filter((a) => a.name !== 'expedientes'), ...alcance.filter((a) => a.name === 'expedientes')];
    for (const a of orden) await db.run(`DELETE FROM ${a.name} WHERE ${a.where}`, ...a.params);
    await db.run('DELETE FROM clientes WHERE id = ? AND user_id = ?', clienteId, userId);
    const resto = dep.conteos.map((c) => `${c.n} ${(c.n === 1 ? c.singular : c.label).toLowerCase()}`).join(', ');
    await auditar('borrar', 'clientes', clienteId, `Borró Cliente «${dep.cliente}»${resto ? ` con todo lo suyo: ${resto}` : ''}`);
    return { ok: true, borrados: dep.conteos };
  });
  // Los archivos se borran del disco solo cuando la transacción ya se ha confirmado.
  for (const doc of documentos) await hooks.documentos?.afterDelete?.(doc, userId);
  return resultado;
}

export const crudRouter = Router();

crudRouter.get('/clientes/:id/dependencias', async (req, res) => {
  res.json(await dependenciasCliente(req.params.id, req.user.id));
});

crudRouter.delete('/clientes/:id/todo', async (req, res) => {
  res.json(await borrarClienteCompleto(req.params.id, req.user.id));
});

// Barra de estado del asunto: marcar o desmarcar a mano un paso (aunque no haya documentos que lo respalden)
const PASOS_ASUNTO = { provision: 'Provisión', nota: 'Nota informativa', minuta: 'Minuta', cobrado: 'Todo cobrado' };
crudRouter.put('/expedientes/:id/pasos', async (req, res) => {
  const row = await getOwned('expedientes', req.params.id, req.user.id);
  const paso = String(req.body?.paso || '');
  if (!Object.hasOwn(PASOS_ASUNTO, paso)) throw new HttpError(400, 'Paso no válido');
  let pasos = {};
  try { pasos = JSON.parse(row.pasos || '{}') || {}; } catch { pasos = {}; }
  // La nota marcada a mano antes de existir «pasos» cuenta como marcada
  if (!('nota' in pasos) && row.nota_entregada) pasos.nota = true;
  const hecho = req.body?.hecho === true;
  pasos[paso] = hecho;
  await db.run(`UPDATE expedientes SET pasos = ?, updated_at = ${AHORA_SQL} WHERE id = ? AND user_id = ?`, JSON.stringify(pasos), row.id, req.user.id);
  await auditar('editar', 'expedientes', row.id, `${hecho ? 'Marcó' : 'Desmarcó'} «${PASOS_ASUNTO[paso]}» en ${rotulo('expedientes', row)}`);
  res.json(serialize('expedientes', await getOwned('expedientes', row.id, req.user.id)));
});

// Convertir una cita, un plazo o un juicio en otro de esos tipos: se crea el nuevo y se borra el anterior a la vez
const CONVERTIBLES = new Set(['citas', 'plazos', 'juicios']);
// «externo»: una cita importada de Outlook o Google (se identifica por su uid y su inicio). Al pasarla a cita,
// plazo o juicio, el registro de Venia guarda de dónde viene y la importada deja de mostrarse aparte.
// Volver a «importado» borra el registro de Venia (su nota pasa a la cita importada) y la importada reaparece.
crudRouter.post('/convertir', async (req, res) => {
  const { de, id, a, datos, uid, inicio } = req.body || {};
  const valido = (t) => CONVERTIBLES.has(t) || t === 'externo';
  if (!valido(de) || !valido(a) || de === a || (de === 'externo' && a === 'externo')) throw new HttpError(400, 'Solo se pueden convertir citas, plazos y juicios entre sí');
  const userId = req.user.id;
  const resultado = await tx(async () => {
    // Origen del registro: la cita importada (si se convierte desde ella) o el que ya tuviera el registro
    let origen = {};
    if (de === 'externo') {
      const ev = await db.get(`SELECT e.inicio, u.calendario_proveedor FROM eventos_externos e JOIN usuarios u ON u.id = e.user_id
        WHERE e.user_id = ? AND COALESCE(e.uid, 'sin-uid:' || e.titulo) = ? AND e.inicio = ?`, userId, String(uid || ''), String(inicio || ''));
      if (!ev) throw new HttpError(404, 'Cita no encontrada. Puede que se haya borrado de tu calendario.');
      origen = { origen: ev.calendario_proveedor || 'outlook', origen_uid: String(uid), origen_inicio: ev.inicio };
    } else {
      const fila = await getOwned(de, Number(id), userId);
      if (fila.origen_uid) origen = { origen: fila.origen, origen_uid: fila.origen_uid, origen_inicio: fila.origen_inicio };
      if (a === 'externo') {
        if (!fila.origen_uid) throw new HttpError(400, 'Este registro no viene de tu calendario');
        await borrar(de, fila.id, userId);
        // Las notas del registro se quedan como nota de la cita importada
        const nota = String(fila.notas || '').trim();
        if (nota) {
          await db.run(`INSERT INTO notas_externos (user_id, uid, inicio, texto, actualizado) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (user_id, uid, inicio) DO UPDATE SET texto = EXCLUDED.texto, actualizado = EXCLUDED.actualizado`,
          userId, fila.origen_uid, fila.origen_inicio, nota, new Date().toISOString());
        }
        return { ok: true, externo: true };
      }
    }
    const creado = await guardar(a, userId, datos || {}, null, origen);
    if (de === 'externo') await db.run('DELETE FROM notas_externos WHERE user_id = ? AND uid = ? AND inicio = ?', userId, origen.origen_uid, origen.origen_inicio);
    else await borrar(de, Number(id), userId);
    return creado;
  });
  res.status(201).json(resultado);
});

crudRouter.get('/:entity', async (req, res) => {
  const d = getDef(req.params.entity);
  const rows = await db.all(`SELECT * FROM ${req.params.entity} WHERE user_id = ? ORDER BY ${d.order}`, req.user.id);
  res.json(rows.map((r) => serialize(req.params.entity, r)));
});

crudRouter.get('/:entity/:id', async (req, res) => {
  res.json(serialize(req.params.entity, await getOwned(req.params.entity, req.params.id, req.user.id)));
});

crudRouter.post('/:entity', async (req, res) => {
  const d = getDef(req.params.entity);
  if (d.upload) throw new HttpError(400, 'Este recurso se crea subiendo un archivo');
  res.status(201).json(await guardar(req.params.entity, req.user.id, req.body));
});

crudRouter.put('/:entity/:id', async (req, res) => {
  res.json(await guardar(req.params.entity, req.user.id, req.body, Number(req.params.id)));
});

crudRouter.delete('/:entity/:id', async (req, res) => {
  res.json(await borrar(req.params.entity, Number(req.params.id), req.user.id));
});
