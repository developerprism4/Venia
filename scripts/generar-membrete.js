// Crea las plantillas de serie con membrete (plantillas/minuta.docx, provision-fondos.docx, nota-honorarios.docx).
// Formato de las cartas del despacho: arriba, un hueco para el logo (lo pone el abogado en «Imágenes de cabecera
// y pie»; queda a 2 cm del borde), texto en
// Times New Roman justificado y, al pie, centradas, las direcciones, el teléfono y el email.
// Los marcadores {asi} los rellena server/plantillas.js. Uso: node scripts/generar-membrete.js
import PizZip from 'pizzip';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'plantillas');
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
// Márgenes de la hoja (en twips; 567 = 1 cm): 3 cm a cada lado, como las cartas del despacho
const MARGEN_IZQ = 1701;
const MARGEN_DCH = 1701;
const ANCHO_TEXTO = 11906 - MARGEN_IZQ - MARGEN_DCH;
// El logo queda a 2 cm del borde: su hueco se mete en el margen izquierdo
const LOGO_DESDE_BORDE = 1134;
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Texto con trozos en negrita: «**Cliente:** {cliente_nombre}». Los tabuladores (\t) se respetan.
function runs(texto, { sz = 24, b = false, color, font, espaciado } = {}) {
  return String(texto).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((trozo) => {
    const negrita = b || /^\*\*/.test(trozo);
    const t = trozo.replace(/^\*\*|\*\*$/g, '');
    const rPr = `<w:rPr>${font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>` : ''}${negrita ? '<w:b/><w:bCs/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${espaciado ? `<w:spacing w:val="${espaciado}"/>` : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>`;
    return t.split('\t').map((parte, i) => `${i ? `<w:r>${rPr}<w:tab/></w:r>` : ''}${parte ? `<w:r>${rPr}<w:t xml:space="preserve">${xml(parte)}</w:t></w:r>` : ''}`).join('');
  }).join('');
}
function p(texto, { jc = 'both', antes = 0, despues = 200, sangria = 0, primera = 0, tabs = [], ...r } = {}) {
  const tabsXml = tabs.length ? `<w:tabs>${tabs.map(([pos, val = 'left', leader]) => `<w:tab w:val="${val}" w:pos="${pos}"${leader ? ` w:leader="${leader}"` : ''}/>`).join('')}</w:tabs>` : '';
  return `<w:p><w:pPr>${tabsXml}<w:spacing w:before="${antes}" w:after="${despues}" w:line="264" w:lineRule="auto"/>${sangria || primera ? `<w:ind w:left="${sangria}" w:firstLine="${primera}"/>` : ''}<w:jc w:val="${jc}"/></w:pPr>${runs(texto, r)}</w:p>`;
}
// Marcador de sección ({#x} / {/x}) solo en su párrafo: docxtemplater quita el párrafo entero
const marca = (t) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;

// ----- Membrete: la cabecera es solo un párrafo vacío, el hueco del logo (a 2 cm del borde); el pie lleva
// las líneas de contacto del abogado -----
const CABECERA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr ${NS}><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:ind w:left="${LOGO_DESDE_BORDE - MARGEN_IZQ}"/></w:pPr></w:p></w:hdr>`;
const PIE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr ${NS}>${marca('{#pie_lineas}')}${p('{.}', { jc: 'center', despues: 0, sz: 16, font: 'Calibri' })}${marca('{/pie_lineas}')}</w:ftr>`;

function docx(cuerpo) {
  const z = new PizZip();
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  z.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
  z.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="200" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`);
  z.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  z.file('word/header1.xml', CABECERA);
  z.file('word/footer1.xml', PIE);
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="2835" w:right="${MARGEN_DCH}" w:bottom="2268" w:left="${MARGEN_IZQ}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

const firma = p('{ciudad_fecha}', { jc: 'center', antes: 240 });

// Minuta con el mismo aire que la carta de provisión de fondos: Times 12 justificado, encabezado en
// mayúsculas, datos del cliente y del asunto, importes con puntos de relleno hasta el margen derecho,
// la cuenta para el ingreso y la ciudad y fecha centradas.
const MARGEN_DCHO = [[ANCHO_TEXTO, 'right', 'dot']];
const minuta = docx([
  p('MINUTA DE HONORARIOS PROFESIONALES DEL ABOGADO {abogado_nombre_mayus}{colegiado_texto}. DNI: {abogado_nif}. Nº {minuta_numero}', { antes: 240, despues: 360 }),
  p('Cliente: {cliente_nombre_mayus}', { despues: 0 }),
  p('DNI: {cliente_nif}', { despues: 0 }),
  p('Dirección: {cliente_direccion}', { despues: 240 }),
  p('ASUNTO: {asunto_texto}', { despues: 240 }),
  p('CONCEPTO: {concepto}', { despues: 360 }),
  marca('{#lineas}'), p('{concepto}	{importe}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/lineas}'),
  p('IVA {iva_pct} %	{cuota_iva}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }),
  marca('{#hay_irpf}'), p('Retención IRPF {irpf_pct} %	-{cuota_irpf}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/hay_irpf}'),
  marca('{#suplidos_lineas}'), p('{concepto} (suplido)	{importe}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/suplidos_lineas}'),
  p('**TOTAL MINUTA**	**{total}**', { tabs: MARGEN_DCHO, jc: 'left', antes: 120, despues: 120 }),
  marca('{#hay_provision}'),
  p('Provisión de fondos recibida	-{provision}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }),
  p('**A PAGAR**	**{a_pagar}**', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }),
  marca('{/hay_provision}'),
  marca('{#hay_iban}'), p('Puede hacer efectivo el ingreso en la cuenta siguiente: {cuenta}.', { antes: 360, despues: 240 }), marca('{/hay_iban}'),
  firma,
].join(''));

// La carta de provisión de fondos y la nota informativa, con el mismo formato que la minuta: encabezado en
// mayúsculas, datos del cliente, asunto, importes con puntos de relleno hasta el margen derecho (el total en
// negrita), la cuenta para el ingreso y la ciudad y fecha centradas.
const cabeceraCliente = [
  p('Cliente: {cliente_nombre_mayus}', { despues: 0 }),
  p('DNI: {cliente_nif}', { despues: 0 }),
  p('Dirección: {cliente_direccion}', { despues: 240 }),
  p('ASUNTO: {asunto_texto}', { despues: 240 }),
];
const ingreso = [marca('{#hay_iban}'), p('Puede hacer efectivo el ingreso en la cuenta siguiente: {cuenta}.', { antes: 360, despues: 240 }), marca('{/hay_iban}')];

// {motivo_mayus} ya empieza por «SOLICITUD DE PROVISIÓN DE FONDOS» (lo pone server/plantillas.js)
const provision = docx([
  p('{motivo_mayus}', { antes: 240, despues: 360 }),
  ...cabeceraCliente,
  p('Le solicito una provisión de fondos de {importe_letras} ({importe}) a cuenta de honorarios y gastos correspondientes a este asunto.', { antes: 120, despues: 240 }),
  p('**PROVISIÓN DE FONDOS**\t**{importe}**', { tabs: MARGEN_DCHO, jc: 'left', antes: 120, despues: 120 }),
  ...ingreso,
  firma,
].join(''));

const nota = docx([
  p('NOTA INFORMATIVA DE HONORARIOS DE {abogado_nombre_mayus}, ABOGADO{colegiado_texto}. DNI: {abogado_nif}.{#hay_direccion} {despacho_direccion_mayus}.{/hay_direccion}', { antes: 240, despues: 360 }),
  ...cabeceraCliente,
  marca('{#hay_resoluciones}'), p('RESOLUCIONES: {resoluciones}', { despues: 240 }), marca('{/hay_resoluciones}'),
  p('TRABAJOS REALIZADOS:', { despues: 120 }),
  marca('{#trabajos_parrafos}'), p('{.}', { despues: 240 }), marca('{/trabajos_parrafos}'),
  p('Honorarios\t{honorarios}', { tabs: MARGEN_DCHO, jc: 'left', antes: 120, despues: 120 }),
  p('IVA {iva_pct} %\t{cuota_iva}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }),
  marca('{#hay_irpf}'), p('Retención IRPF {irpf_pct} %\t-{cuota_irpf}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/hay_irpf}'),
  p('**TOTAL**\t**{total}**', { tabs: MARGEN_DCHO, jc: 'left', antes: 120, despues: 120 }),
  marca('{#a_cuenta}'), p('A cuenta {fecha}\t-{importe}', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/a_cuenta}'),
  marca('{#hay_a_cuenta}'), p('**A PAGAR**\t**{a_pagar}**', { tabs: MARGEN_DCHO, jc: 'left', despues: 120 }), marca('{/hay_a_cuenta}'),
  ...ingreso,
  firma,
].join(''));

writeFileSync(join(DIR, 'minuta.docx'), minuta);
writeFileSync(join(DIR, 'provision-fondos.docx'), provision);
writeFileSync(join(DIR, 'nota-honorarios.docx'), nota);
console.log('Plantillas con membrete creadas en', DIR);
