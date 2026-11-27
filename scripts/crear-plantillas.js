// Genera las plantillas Word de serie en la carpeta plantillas/.
// Uso: npm run plantillas
// Son modelos orientativos: revísalos y adáptalos a tu práctica antes de usarlos.
import { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, TableBorders } from 'docx';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'plantillas');
mkdirSync(OUT, { recursive: true });

// Párrafo con trozos: strings normales o ['texto', 'b'] para negrita.
const p = (partes, opts = {}) => new Paragraph({
  alignment: opts.align ?? AlignmentType.JUSTIFIED,
  spacing: { after: opts.after ?? 160, line: 300 },
  children: [].concat(partes).map((x) => (Array.isArray(x) ? new TextRun({ text: x[0], bold: true }) : new TextRun(x))),
});
const titulo = (t) => new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { after: 320 },
  children: [new TextRun({ text: t, bold: true, size: 28 })],
});
const seccion = (t) => new Paragraph({ spacing: { before: 200, after: 160 }, children: [new TextRun({ text: t, bold: true })] });
const blanco = () => new Paragraph({ children: [] });

const firmas = (...columnas) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  borders: TableBorders.NONE,
  rows: [new TableRow({
    children: columnas.map(([cargo, nombre]) => new TableCell({
      width: { size: Math.floor(100 / columnas.length), type: WidthType.PERCENTAGE },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: cargo, bold: true })] }),
        blanco(), blanco(), blanco(),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun(`Fdo.: ${nombre}`)] }),
      ],
    })),
  })],
});

const documento = (hijos) => new Document({
  styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
  sections: [{ properties: { page: { margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } }, children: hijos }],
});

const plantillas = {
  'hoja-encargo.docx': documento([
    titulo('HOJA DE ENCARGO PROFESIONAL'),
    p('En __________, a {fecha}.', { align: AlignmentType.RIGHT, after: 320 }),
    seccion('REUNIDOS'),
    p(['De una parte, D./Dña. ', ['{cliente_nombre}'], ', con DNI/NIF {cliente_nif} y domicilio en {cliente_direccion}, teléfono {cliente_telefono} y email {cliente_email} (en adelante, «el Cliente»).']),
    p(['De otra parte, D./Dña. ', ['{abogado_nombre}'], ', abogado/a colegiado/a n.º {num_colegiado} del {colegio}, con NIF {abogado_nif} y domicilio profesional en {despacho_direccion} (en adelante, «el Abogado»).']),
    p('Ambas partes se reconocen capacidad suficiente para suscribir la presente hoja de encargo y'),
    seccion('ACUERDAN'),
    p([['PRIMERO. Objeto del encargo. '], 'El Cliente encarga al Abogado el asesoramiento jurídico y la dirección letrada en el siguiente asunto: {expediente_titulo} (materia: {expediente_materia}). Procedimiento: {num_procedimiento}. Órgano judicial: {juzgado}. Parte contraria: {parte_contraria}.']),
    p([['SEGUNDO. Honorarios. '], 'Los honorarios profesionales se fijan en {honorarios}, a los que se añadirá el IVA correspondiente y, en su caso, se aplicará la retención de IRPF que proceda. No se incluyen los gastos y suplidos (tasas, procurador, notaría, registros, peritos, desplazamientos…), que serán a cargo del Cliente.']),
    p([['TERCERO. Provisión de fondos. '], 'El Cliente entregará una provisión de fondos de __________ €, a cuenta de honorarios y gastos, que se descontará en la factura final. El Abogado podrá solicitar provisiones adicionales si el asunto lo requiere.']),
    p([['CUARTO. Alcance. '], 'El encargo comprende únicamente las actuaciones descritas en la cláusula primera. Los recursos, la ejecución de sentencia o cualquier otra actuación no prevista serán objeto de un nuevo encargo y presupuesto.']),
    p([['QUINTO. Obligaciones del Cliente. '], 'El Cliente se compromete a facilitar al Abogado toda la información y documentación veraz que sea necesaria y a comunicarle cualquier cambio relevante para el asunto.']),
    p([['SEXTO. Costas. '], 'Las costas procesales a cuyo pago pudiera ser condenado el Cliente serán a su cargo. Las costas que se impongan a la parte contraria corresponderán al Cliente, sin perjuicio de lo que acuerden las partes.']),
    p([['SÉPTIMO. Protección de datos. '], 'Los datos personales del Cliente serán tratados por el Abogado, como responsable, con la finalidad de prestar los servicios encargados, conforme al Reglamento (UE) 2016/679 y a la Ley Orgánica 3/2018. El Cliente puede ejercer sus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a {abogado_email}.']),
    p([['OCTAVO. Terminación. '], 'Cualquiera de las partes podrá dar por terminado este encargo en cualquier momento, comunicándolo a la otra. En ese caso, el Cliente abonará los honorarios devengados y los gastos realizados hasta la fecha.']),
    p('Y en prueba de conformidad, ambas partes firman el presente documento por duplicado en el lugar y la fecha indicados.', { after: 480 }),
    firmas(['EL CLIENTE', '{cliente_nombre}'], ['EL ABOGADO', '{abogado_nombre}']),
  ]),

  'consentimiento-rgpd.docx': documento([
    titulo('INFORMACIÓN Y CONSENTIMIENTO PARA EL TRATAMIENTO DE DATOS PERSONALES'),
    p(['D./Dña. ', ['{cliente_nombre}'], ', con DNI/NIF {cliente_nif}, declara haber sido informado/a de lo siguiente:']),
    p([['Responsable del tratamiento: '], '{abogado_nombre}, NIF {abogado_nif}, con domicilio en {despacho_direccion}, teléfono {despacho_telefono} y email {abogado_email}.']),
    p([['Finalidad: '], 'gestionar la relación profesional, prestar los servicios jurídicos encargados, emitir las facturas correspondientes y cumplir las obligaciones legales del despacho.']),
    p([['Legitimación: '], 'la ejecución del contrato de servicios profesionales, el cumplimiento de obligaciones legales y, en su caso, el consentimiento del interesado.']),
    p([['Destinatarios: '], 'los datos podrán comunicarse a juzgados y tribunales, procuradores, notarios, registros, administraciones públicas y otros profesionales cuando sea necesario para la defensa de sus intereses, y cuando exista una obligación legal. No se realizarán transferencias internacionales de datos.']),
    p([['Conservación: '], 'durante la relación profesional y, una vez finalizada, durante los plazos legalmente exigibles y de prescripción de responsabilidades.']),
    p([['Derechos: '], 'puede ejercer sus derechos de acceso, rectificación, supresión, oposición, limitación del tratamiento y portabilidad dirigiéndose al responsable en las direcciones indicadas. También puede presentar una reclamación ante la Agencia Española de Protección de Datos (www.aepd.es).']),
    p('☐  Autorizo a recibir comunicaciones sobre mi asunto por correo electrónico ({cliente_email}) y por mensajería instantánea ({cliente_telefono}).', { after: 320 }),
    p('En __________, a {fecha}.', { align: AlignmentType.RIGHT, after: 480 }),
    firmas(['EL/LA INTERESADO/A', '{cliente_nombre}']),
  ]),

  'designacion.docx': documento([
    titulo('DESIGNACIÓN DE LETRADO Y AUTORIZACIÓN'),
    p(['D./Dña. ', ['{cliente_nombre}'], ', mayor de edad, con DNI/NIF {cliente_nif} y domicilio en {cliente_direccion},']),
    seccion('DESIGNA'),
    p(['al letrado/a D./Dña. ', ['{abogado_nombre}'], ', colegiado/a n.º {num_colegiado} del {colegio}, con domicilio profesional en {despacho_direccion}, para que le asista y defienda en el asunto «{expediente_titulo}», procedimiento {num_procedimiento}, seguido ante {juzgado}.']),
    seccion('Y AUTORIZA'),
    p('al citado letrado/a para consultar el estado del procedimiento, obtener copias, recoger documentación y realizar ante cualquier organismo público o privado cuantas gestiones sean necesarias en relación con dicho asunto.', { after: 320 }),
    p('En __________, a {fecha}.', { align: AlignmentType.RIGHT, after: 480 }),
    firmas(['EL/LA CLIENTE', '{cliente_nombre}'], ['ACEPTA EL/LA LETRADO/A', '{abogado_nombre}']),
  ]),
};

for (const [nombre, doc] of Object.entries(plantillas)) {
  writeFileSync(join(OUT, nombre), await Packer.toBuffer(doc));
  console.log('Creada', join('plantillas', nombre));
}
