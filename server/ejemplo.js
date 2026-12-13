// Datos de ejemplo (ficticios) para probar Venia: clientes, asuntos, agenda, horas, gastos, facturas y pagos.
// Se crean con la misma lógica que usa la app (numeración, totales, estados) y quedan marcados como
// «Datos de ejemplo» en «Creado por», para poder quitarlos después sin tocar lo que haya creado el abogado.
import { db, tx } from './db.js';
import { guardar, trasBorrar } from './crud.js';
import { ZONA } from './util.js';

export const AUTOR_EJEMPLO = 'Datos de ejemplo';
const ORDEN_BORRADO = ['pagos', 'provisiones', 'notas_informativas', 'horas', 'gastos', 'contactos', 'plazos', 'juicios', 'citas', 'documentos', 'facturas', 'expedientes', 'clientes'];

// Fecha «AAAA-MM-DD» a tantos días de hoy (en la zona horaria del despacho)
function dia(desplazamiento) {
  const d = new Date(Date.now() + desplazamiento * 86400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
// Día laborable más cercano (hacia delante) a tantos días de hoy, con hora
function diaHora(desplazamiento, hora) {
  let n = desplazamiento;
  for (;;) {
    const sem = new Date(`${dia(n)}T12:00:00`).getDay();
    if (sem !== 0 && sem !== 6) break;
    n += 1;
  }
  return `${dia(n)}T${hora}`;
}

const CLIENTES = [
  { tipo: 'Particular', nombre: 'Lucía Fernández Ortega', nif: '12345678Z', email: 'lucia.fernandez@ejemplo.es', telefono: '600 111 222', direccion: 'C/ Mayor 12, 3º B, Madrid' },
  { tipo: 'Empresa', nombre: 'Construcciones Albar, S.L.', nif: 'B12345674', email: 'administracion@albar-ejemplo.es', telefono: '910 222 333', direccion: 'Pol. Ind. Las Arenas, nave 4, Getafe' },
  { tipo: 'Particular', nombre: 'Javier Morales Ruiz', nif: '87654321X', email: 'javier.morales@ejemplo.es', telefono: '611 333 444', direccion: 'Av. de la Constitución 45, Sevilla' },
  { tipo: 'Particular', nombre: 'Carmen Navarro Gil', nif: '45678912S', email: 'carmen.navarro@ejemplo.es', telefono: '622 444 555', direccion: 'C/ San Vicente 8, Valencia' },
  { tipo: 'Empresa', nombre: 'Talleres Duero, S.A.', nif: 'A87654323', email: 'gerencia@talleresduero-ejemplo.es', telefono: '983 555 666', direccion: 'C/ Industria 21, Valladolid' },
  { tipo: 'Particular', nombre: 'Andrés Castillo Vega', nif: '23456789D', email: 'andres.castillo@ejemplo.es', telefono: '633 666 777', direccion: 'Pza. España 3, Zaragoza' },
  { tipo: 'Particular', nombre: 'María José Romero Díaz', nif: '34567891H', email: 'mj.romero@ejemplo.es', telefono: '644 777 888', direccion: 'C/ Real 56, A Coruña' },
  { tipo: 'Empresa', nombre: 'Asesoría Brisa, S.L.', nif: 'B23456785', email: 'hola@brisa-ejemplo.es', telefono: '952 888 999', direccion: 'Alameda Principal 10, Málaga' },
];

// [cliente, título, materia, estado, juzgado, nº procedimiento, parte contraria, días desde la apertura, honorarios]
const ASUNTOS = [
  [0, 'Divorcio de mutuo acuerdo', 'Familia', 'En trámite', 'Juzgado de Primera Instancia nº 24 de Madrid', '512/2026', 'Pablo Sanz Martín', -60, 1500],
  [1, 'Reclamación de cantidad a promotora', 'Civil', 'Abierto', 'Juzgado de Primera Instancia nº 3 de Getafe', '1187/2026', 'Promociones Levante, S.L.', -35, 4200],
  [1, 'Despido disciplinario de un encargado', 'Laboral', 'Pendiente de sentencia', 'Juzgado de lo Social nº 12 de Madrid', '845/2026', 'Ramón Iglesias Prieto', -120, 2500],
  [2, 'Accidente de tráfico: lesiones', 'Civil', 'En trámite', 'Juzgado de Primera Instancia nº 7 de Sevilla', '233/2026', 'Seguros Atlántida', -90, 1800],
  [3, 'Herencia y partición', 'Civil', 'Abierto', '', '', '', -20, 2000],
  [4, 'Impago de proveedor', 'Mercantil', 'Recurrido', 'Audiencia Provincial de Valladolid, Sección 3ª', '98/2026', 'Recambios Norte, S.L.', -200, 3000],
  [5, 'Defensa por delito leve', 'Penal', 'En trámite', 'Juzgado de Instrucción nº 2 de Zaragoza', '1450/2026', 'Ministerio Fiscal', -15, 900],
  [6, 'Modificación de medidas', 'Familia', 'Cerrado', 'Juzgado de Primera Instancia nº 5 de A Coruña', '77/2025', 'Luis Pereira Castro', -300, 1200],
  [7, 'Recurso contra sanción de Hacienda', 'Administrativo', 'Abierto', 'Tribunal Económico-Administrativo Regional de Andalucía', '', 'AEAT', -10, 1600],
  [3, 'Arrendamiento: desahucio por impago', 'Civil', 'En trámite', 'Juzgado de Primera Instancia nº 11 de Valencia', '602/2026', 'Óscar Benítez Lara', -45, 1100],
];

// Crea los datos de ejemplo en la cuenta. Devuelve cuántos registros ha creado.
export async function cargarEjemplo(userId) {
  const creados = {};
  const crear = async (entidad, datos) => {
    const r = await guardar(entidad, userId, datos);
    (creados[entidad] ||= []).push(r.id);
    return r;
  };
  await tx(async () => {
    const clientes = [];
    for (const c of CLIENTES) clientes.push(await crear('clientes', { ...c, activo: true, notas: 'Cliente ficticio de ejemplo.' }));
    const asuntos = [];
    for (const [ci, titulo, materia, estado, juzgado, num, contraria, dias, honorarios] of ASUNTOS) {
      asuntos.push(await crear('expedientes', {
        titulo, cliente_id: clientes[ci].id, materia, estado, juzgado, num_procedimiento: num, parte_contraria: contraria,
        fecha_apertura: dia(dias), honorarios,
      }));
    }
    const a = (i) => asuntos[i].id;
    // Agenda: citas, juicios y plazos repartidos alrededor de hoy
    const citas = [
      ['Reunión para firmar el convenio regulador', 1, '10:00', 0, 0, 'Despacho'],
      ['Revisión de minutas impagadas', 2, '12:30', 1, 1, 'Videollamada'],
      ['Primera reunión: inventario de bienes', 4, '17:00', 3, 4, 'Despacho'],
      ['Preparar declaración', 6, '09:30', 5, 6, 'Despacho'],
      ['Llamada con la gestoría', 9, '16:00', 7, 8, 'Teléfono'],
    ];
    for (const [titulo, d, h, ci, ai, lugar] of citas) await crear('citas', { titulo, fecha: diaHora(d, h), duracion: 60, cliente_id: clientes[ci].id, expediente_id: a(ai), lugar });
    const juicios = [
      ['Vista', 3, '10:30', 0, 'Juzgado de Primera Instancia nº 24 de Madrid', 'Sala 2'],
      ['Audiencia previa', 8, '11:00', 1, 'Juzgado de Primera Instancia nº 3 de Getafe', 'Sala 1'],
      ['Juicio', 12, '09:45', 6, 'Juzgado de Instrucción nº 2 de Zaragoza', 'Sala de vistas'],
      ['Juicio', 20, '12:00', 3, 'Juzgado de Primera Instancia nº 7 de Sevilla', 'Sala 4'],
    ];
    for (const [tipo, d, h, ai, juzgado, sala] of juicios) await crear('juicios', { tipo, expediente_id: a(ai), fecha: diaHora(d, h), juzgado, sala, notas: 'Llevar el escrito y la prueba documental.' });
    const plazos = [
      ['Contestación a la demanda', 1, -2, false],
      ['Presentar escrito de proposición de prueba', 3, 2, false],
      ['Recurso de apelación', 5, 6, false],
      ['Aportar documentación a la aseguradora', 3, 10, false],
      ['Escrito de alegaciones', 8, 14, false],
      ['Liquidación del impuesto de sucesiones', 4, 25, false],
      ['Firma del convenio', 0, -10, true],
    ];
    for (const [descripcion, ai, d, completado] of plazos) await crear('plazos', { descripcion, expediente_id: a(ai), fecha: dia(d), completado });
    // Historial de contactos
    const contactos = [
      [0, 0, 'Llamada', 'Entrante', 'Pregunta por la fecha de la vista y la custodia de los hijos.', -3],
      [1, 1, 'Email', 'Saliente', 'Envío del burofax a la promotora y copia al cliente.', -7],
      [2, 3, 'Reunión', 'Entrante', 'Entrega del informe médico y las facturas de rehabilitación.', -12],
      [4, 5, 'Videollamada', 'Saliente', 'Explicación de los motivos del recurso.', -20],
    ];
    for (const [ci, ai, tipo, sentido, resumen, d] of contactos) await crear('contactos', { cliente_id: clientes[ci].id, expediente_id: a(ai), tipo, sentido, resumen, fecha: `${dia(d)}T11:00` });
    // Horas trabajadas en el último mes
    const horas = [
      [0, 'Redacción del convenio regulador', 3, -25], [0, 'Reunión con la clienta', 1, -18],
      [1, 'Estudio de la documentación de la obra', 2.5, -30], [1, 'Redacción de la demanda', 4, -21],
      [2, 'Preparación del juicio', 3.5, -9], [3, 'Valoración de las lesiones con el perito', 1.5, -14],
      [5, 'Redacción del recurso de apelación', 5, -40], [6, 'Estudio del atestado', 2, -5],
      [8, 'Análisis de la liquidación', 2, -4], [9, 'Requerimiento previo al inquilino', 1, -2],
    ];
    for (const [ai, descripcion, h, d] of horas) await crear('horas', { expediente_id: a(ai), descripcion, horas: h, tarifa: 90, fecha: dia(d), facturable: true });
    // Gastos (suplidos)
    const gastos = [
      [1, 'Tasa judicial', 'Tasa judicial', 150, -20], [3, 'Informe pericial médico', 'Perito', 600, -15],
      [5, 'Procurador: alta en el recurso', 'Procurador', 180, -38], [4, 'Certificado de últimas voluntades', 'Registro', 3.86, -10],
    ];
    for (const [ai, concepto, tipo, importe, d] of gastos) await crear('gastos', { expediente_id: a(ai), concepto, tipo, importe, fecha: dia(d), repercutible: true });
    // Provisiones de fondos
    for (const [ci, ai, importe, d] of [[0, 0, 500, -55], [2, 3, 400, -80], [4, 5, 1000, -190]]) {
      await crear('provisiones', { cliente_id: clientes[ci].id, expediente_id: a(ai), importe, fecha: dia(d), forma_pago: 'Transferencia' });
    }
    // Facturas: una pagada, una emitida y vencida, una emitida al día y un borrador
    const linea = (concepto, precio, cantidad = 1) => ({ concepto, cantidad, precio });
    const pagada = await crear('facturas', { cliente_id: clientes[4].id, expediente_id: a(5), fecha: dia(-60), vencimiento: dia(-30), iva: 21, irpf: 15, lineas: [linea('Honorarios por la primera instancia', 1500)] });
    await guardar('facturas', userId, { estado: 'Emitida' }, pagada.id);
    const vencida = await crear('facturas', { cliente_id: clientes[1].id, expediente_id: a(2), fecha: dia(-45), vencimiento: dia(-15), iva: 21, irpf: 15, lineas: [linea('Honorarios: procedimiento por despido', 1200)] });
    await guardar('facturas', userId, { estado: 'Emitida' }, vencida.id);
    const emitida = await crear('facturas', { cliente_id: clientes[0].id, expediente_id: a(0), fecha: dia(-5), vencimiento: dia(25), iva: 21, irpf: 0, lineas: [linea('Honorarios: divorcio de mutuo acuerdo (50%)', 750)] });
    await guardar('facturas', userId, { estado: 'Emitida' }, emitida.id);
    await crear('facturas', { cliente_id: clientes[3].id, expediente_id: a(4), fecha: dia(0), iva: 21, irpf: 0, lineas: [linea('Estudio de la herencia', 90, 4)] });
    // Pago completo de la primera (pasa a «Pagada») y un pago parcial de la vencida
    const fp = await db.get('SELECT a_pagar FROM facturas WHERE id = ?', pagada.id);
    await crear('pagos', { cliente_id: clientes[4].id, expediente_id: a(5), factura_id: pagada.id, importe: Number(fp.a_pagar), fecha: dia(-28), forma_pago: 'Transferencia' });
    await crear('pagos', { cliente_id: clientes[1].id, expediente_id: a(2), factura_id: vencida.id, importe: 300, fecha: dia(-10), forma_pago: 'Transferencia' });
    // Todo lo creado queda marcado como de ejemplo
    for (const [tabla, ids] of Object.entries(creados)) {
      await db.run(`UPDATE ${tabla} SET creado_por = ? WHERE user_id = ? AND id = ANY(?::int[])`, AUTOR_EJEMPLO, userId, ids);
    }
  });
  return Object.values(creados).reduce((n, l) => n + l.length, 0);
}

// ¿Cuántos registros de ejemplo tiene la cuenta?
export async function cuantosEjemplo(userId) {
  let n = 0;
  for (const t of ORDEN_BORRADO) n += (await db.get(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ? AND creado_por = ?`, userId, AUTOR_EJEMPLO)).n;
  return n;
}

// Quita los datos de ejemplo: los clientes y asuntos ficticios con todo lo que cuelgue de ellos
// (aunque lo haya creado el abogado al probar) y el resto de registros de ejemplo.
export async function quitarEjemplo(userId) {
  return tx(async () => {
    const ids = async (t) => (await db.all(`SELECT id FROM ${t} WHERE user_id = ? AND creado_por = ?`, userId, AUTOR_EJEMPLO)).map((r) => r.id);
    const clientes = await ids('clientes');
    const asuntos = [...new Set([...await ids('expedientes'),
      ...(await db.all('SELECT id FROM expedientes WHERE user_id = ? AND cliente_id = ANY(?::int[])', userId, clientes)).map((r) => r.id)])];
    const facturas = (await db.all(`SELECT id FROM facturas WHERE user_id = ? AND (creado_por = ? OR cliente_id = ANY(?::int[]) OR expediente_id = ANY(?::int[]))`,
      userId, AUTOR_EJEMPLO, clientes, asuntos)).map((r) => r.id);
    let n = 0;
    const documentos = [];
    for (const t of ORDEN_BORRADO) {
      const campos = new Set((await db.all('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?', t)).map((c) => c.column_name));
      const cond = ['creado_por = ?'];
      const params = [AUTOR_EJEMPLO];
      const en = (col, lista) => { cond.push(`${col} = ANY(?::int[])`); params.push(lista); };
      if (campos.has('cliente_id')) en('cliente_id', clientes);
      if (campos.has('expediente_id')) en('expediente_id', asuntos);
      if (campos.has('factura_id') && t !== 'gastos' && t !== 'horas') en('factura_id', facturas);
      if (t === 'clientes') en('id', clientes);
      if (t === 'expedientes') en('id', asuntos);
      if (t === 'facturas') en('id', facturas);
      // Gastos y horas propios del abogado que estaban en una factura de ejemplo quedan sin facturar
      if (t === 'gastos' || t === 'horas') await db.run(`UPDATE ${t} SET factura_id = NULL WHERE user_id = ? AND factura_id = ANY(?::int[])`, userId, facturas);
      const where = `user_id = ? AND (${cond.join(' OR ')})`;
      if (t === 'documentos') documentos.push(...await db.all(`SELECT * FROM documentos WHERE ${where}`, userId, ...params));
      n += (await db.run(`DELETE FROM ${t} WHERE ${where}`, userId, ...params)).changes;
    }
    return { n, documentos };
  }).then(async ({ n, documentos }) => {
    // Los archivos se borran del disco cuando ya se ha confirmado el borrado
    for (const d of documentos) await trasBorrar('documentos', d, userId);
    return n;
  });
}
