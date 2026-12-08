// Factura en PDF hecha en el servidor (para adjuntarla en los emails). Mismo contenido que la factura
// imprimible de la app (vistaImprimir en public/app.js): si se cambia una, hay que cambiar la otra.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { db } from './db.js';
import { getOwned } from './crud.js';
import { getPerfil, logoDe } from './auth.js';
import { HttpError, fechaCorta, dinero, redondear } from './util.js';

// Las fuentes estándar de PDF solo tienen los caracteres de Windows-1252: el resto se sustituye
const WINANSI = /[^\n\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g;
const limpio = (s) => String(s ?? '').normalize('NFC').replace(/−/g, '-').replace(/[‐‑]/g, '-').replace(/\t/g, ' ').replace(WINANSI, '?');
const num = (n) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: 2 });

const A4 = [595.28, 841.89];
const M = 50; // margen
const GRIS = rgb(0.39, 0.45, 0.55);
const TINTA = rgb(0.07, 0.09, 0.15);
const LINEA = rgb(0.85, 0.87, 0.9);
const AZUL = rgb(0.12, 0.23, 0.37);

export async function facturaPdf(userId, facturaId) {
  const f = await getOwned('facturas', facturaId, userId);
  if (f.estado === 'Borrador') throw new HttpError(400, 'Emite la minuta antes de enviarla');
  const [u, c, exp] = await Promise.all([
    getPerfil(userId),
    db.get('SELECT * FROM clientes WHERE id = ? AND user_id = ?', f.cliente_id, userId),
    f.expediente_id ? db.get('SELECT * FROM expedientes WHERE id = ? AND user_id = ?', f.expediente_id, userId) : null,
  ]);
  const buffer = await pdfDeFactura({ f, u, c, exp });
  const nombre = `Minuta ${String(f.numero || f.id).replace(/[\\/:*?"<>|]/g, '-')}.pdf`;
  return { buffer, nombre, factura: f, cliente: c, perfil: u };
}

// Dibuja la factura: f (fila de facturas), u (perfil del abogado), c (cliente), exp (asunto o null)
export async function pdfDeFactura({ f, u, c, exp }) {
  let lineas = [];
  try { lineas = typeof f.lineas === 'string' ? JSON.parse(f.lineas || '[]') : f.lineas || []; } catch { /* sin conceptos */ }

  const pdf = await PDFDocument.create();
  pdf.setTitle(limpio(`Minuta ${f.numero || ''}`));
  pdf.setAuthor(limpio(u.despacho || u.nombre || ''));
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage(A4);
  let y = A4[1] - M;
  const ancho = A4[0] - 2 * M;

  const texto = (s, x, yy, { size = 10, font = normal, color = TINTA, derecha = false } = {}) => {
    const t = limpio(s);
    const w = font.widthOfTextAtSize(t, size);
    page.drawText(t, { x: derecha ? x - w : x, y: yy, size, font, color });
  };
  // Parte un texto en líneas que caben en `max` puntos
  const partir = (s, max, size = 10, font = normal) => {
    const out = [];
    for (const parrafo of limpio(s).split('\n')) {
      let linea = '';
      for (const palabra of parrafo.split(' ')) {
        const prueba = linea ? `${linea} ${palabra}` : palabra;
        if (font.widthOfTextAtSize(prueba, size) <= max || !linea) linea = prueba;
        else { out.push(linea); linea = palabra; }
      }
      out.push(linea);
    }
    return out;
  };
  const nuevaPagina = () => { page = pdf.addPage(A4); y = A4[1] - M; };
  const sitio = (alto) => { if (y - alto < M + 20) nuevaPagina(); };

  // Marca de agua de una factura anulada
  if (f.estado === 'Anulada') {
    page.drawText('ANULADA', { x: 120, y: 380, size: 90, font: negrita, color: rgb(0.85, 0.2, 0.2), opacity: 0.12, rotate: { type: 'degrees', angle: 30 } });
  }

  // Cabecera: emisor a la izquierda, «MINUTA» con número y fechas a la derecha
  const emisor = [
    [u.despacho || u.nombre, negrita, 12],
    u.despacho && u.nombre ? [u.nombre] : null,
    u.nif ? [`NIF: ${u.nif}`] : null,
    u.direccion ? [u.direccion] : null,
    [u.telefono, u.email].filter(Boolean).length ? [[u.telefono, u.email].filter(Boolean).join(' · ')] : null,
    u.num_colegiado ? [`Colegiado/a n.º ${u.num_colegiado}${u.colegio ? ` · ${u.colegio}` : ''}`] : null,
  ].filter(Boolean);
  let ye = y;
  // Logo del despacho (si lo tiene) encima de sus datos: como mucho 160 × 55 puntos
  const logo = u.id ? await logoDe(u.id).catch(() => null) : null;
  if (logo) {
    try {
      const img = logo.tipo === 'image/png' ? await pdf.embedPng(logo.bytes) : await pdf.embedJpg(logo.bytes);
      const k = Math.min(160 / img.width, 55 / img.height);
      page.drawImage(img, { x: M, y: ye - img.height * k + 10, width: img.width * k, height: img.height * k });
      ye -= img.height * k + 8;
    } catch { /* logo no válido: se sigue sin él */ }
  }
  for (const [s, font = normal, size = 9.5] of emisor) {
    for (const l of partir(s, ancho * 0.55, size, font)) { texto(l, M, ye, { size, font }); ye -= size + 4; }
  }
  texto('MINUTA', A4[0] - M, y - 6, { size: 22, font: negrita, color: AZUL, derecha: true });
  const datosFactura = [['Número', f.numero || '—'], ['Fecha', fechaCorta(f.fecha)], ...(f.vencimiento ? [['Vencimiento', fechaCorta(f.vencimiento)]] : [])];
  let yd = y - 30;
  for (const [k, v] of datosFactura) {
    texto(k, A4[0] - M - 130, yd, { size: 9.5, color: GRIS });
    texto(v, A4[0] - M, yd, { size: 9.5, font: negrita, derecha: true });
    yd -= 14;
  }
  y = Math.min(ye, yd) - 18;

  // Cliente
  const datosCliente = [[c?.nombre || '', negrita], [c?.nif ? `NIF: ${c.nif}` : ''], [c?.direccion || ''], [c?.email || '']].filter(([s]) => s);
  const altoCliente = 30 + datosCliente.length * 12.5;
  page.drawRectangle({ x: M, y: y - altoCliente + 8, width: ancho, height: altoCliente, color: rgb(0.97, 0.98, 0.99), borderColor: LINEA, borderWidth: 0.8 });
  texto('CLIENTE', M + 12, y - 8, { size: 8, font: negrita, color: GRIS });
  let yc = y - 24;
  for (const [s, font] of datosCliente) {
    texto(partir(s, ancho - 24, 9.5, font || normal)[0], M + 12, yc, { size: 9.5, font: font || normal });
    yc -= 12.5;
  }
  y -= altoCliente + 12;
  if (exp) {
    const l = partir(`Asunto: ${exp.numero || ''} · ${exp.titulo || ''}${exp.num_procedimiento ? ` (proc. ${exp.num_procedimiento})` : ''}`, ancho, 9.5);
    for (const s of l) { texto(s, M, y, { size: 9.5 }); y -= 13; }
    y -= 6;
  }

  // Tablas de conceptos
  const cols = [M, M + ancho - 230, M + ancho - 150, M + ancho];
  const tabla = (filas) => {
    sitio(40);
    page.drawRectangle({ x: M, y: y - 6, width: ancho, height: 20, color: rgb(0.94, 0.95, 0.97) });
    texto('Concepto', M + 6, y, { size: 9, font: negrita });
    texto('Cant.', cols[1] + 30, y, { size: 9, font: negrita, derecha: true });
    texto('Precio', cols[2] + 50, y, { size: 9, font: negrita, derecha: true });
    texto('Importe', cols[3] - 6, y, { size: 9, font: negrita, derecha: true });
    y -= 22;
    if (!filas.length) { texto('—', M + 6, y, { size: 9.5 }); y -= 16; }
    for (const l of filas) {
      const partes = partir(l.concepto || '', cols[1] - M - 40, 9.5);
      sitio(partes.length * 12 + 8);
      texto(num(l.cantidad), cols[1] + 30, y, { size: 9.5, derecha: true });
      texto(dinero(l.precio), cols[2] + 50, y, { size: 9.5, derecha: true });
      texto(dinero(redondear((Number(l.cantidad) || 0) * (Number(l.precio) || 0))), cols[3] - 6, y, { size: 9.5, derecha: true });
      for (const s of partes) { texto(s, M + 6, y, { size: 9.5 }); y -= 12; }
      y -= 4;
      page.drawLine({ start: { x: M, y: y + 6 }, end: { x: M + ancho, y: y + 6 }, thickness: 0.5, color: LINEA });
      y -= 6;
    }
  };
  tabla(lineas.filter((l) => !l.suplido));
  const suplidos = lineas.filter((l) => l.suplido);
  if (suplidos.length) {
    y -= 6;
    sitio(50);
    texto('Suplidos: gastos pagados en nombre y por cuenta del cliente (no sujetos a IVA)', M, y, { size: 9, color: GRIS });
    y -= 18;
    tabla(suplidos);
  }

  // Totales
  const totales = [
    ['Base imponible', dinero(f.base)],
    [`IVA ${num(f.iva)} %`, dinero(f.cuota_iva)],
    ...(f.cuota_irpf ? [[`Retención IRPF ${num(f.irpf)} %`, `-${dinero(f.cuota_irpf)}`]] : []),
    ...(f.suplidos ? [['Suplidos', dinero(f.suplidos)]] : []),
    ['Total minuta', dinero(f.total), true],
    ...(f.provision_aplicada ? [['Provisión de fondos recibida', `-${dinero(f.provision_aplicada)}`], ['Total a pagar', dinero(f.a_pagar), true]] : []),
  ];
  y -= 8;
  sitio(totales.length * 18 + 10);
  const xt = A4[0] - M - 240;
  for (const [k, v, fuerte] of totales) {
    if (fuerte) { page.drawLine({ start: { x: xt, y: y + 12 }, end: { x: A4[0] - M, y: y + 12 }, thickness: 0.8, color: TINTA }); }
    texto(k, xt, y, { size: fuerte ? 11 : 10, font: fuerte ? negrita : normal, color: fuerte ? TINTA : GRIS });
    texto(v, A4[0] - M, y, { size: fuerte ? 11 : 10, font: fuerte ? negrita : normal, derecha: true });
    y -= fuerte ? 20 : 16;
  }

  // Pie: forma de pago y notas
  y -= 10;
  const pie = [
    u.iban ? `Forma de pago: transferencia bancaria a la cuenta ${u.iban}${f.vencimiento ? `, antes del ${fechaCorta(f.vencimiento)}` : ''}.` : '',
    f.notas || '',
  ].filter(Boolean);
  for (const p of pie) {
    for (const s of partir(p, ancho, 9.5)) { sitio(14); texto(s, M, y, { size: 9.5 }); y -= 13; }
    y -= 6;
  }

  // Número de página si hay más de una
  const paginas = pdf.getPages();
  if (paginas.length > 1) {
    paginas.forEach((p, i) => {
      const t = `${i + 1} / ${paginas.length}`;
      p.drawText(t, { x: A4[0] - M - normal.widthOfTextAtSize(t, 8), y: 25, size: 8, font: normal, color: GRIS });
    });
  }
  return Buffer.from(await pdf.save());
}
