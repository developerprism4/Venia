// Convertir documentos (Herramientas de documentos → «PDF ↔ Word»).
//   · Word → PDF: LibreOffice en el servidor (.docx, .doc, .odt, .rtf).
//   · PDF → Word: el navegador lee el texto del PDF con pdf.js y lo ordena en párrafos (con títulos, negritas,
//     cursivas y alineación); aquí se arma un .docx editable con esa estructura. Las imágenes y tablas no pasan.
// Nada se guarda: el resultado vuelve al navegador, que lo descarga o lo guarda en un cliente.
import { Router, json } from 'express';
import PizZip from 'pizzip';
import { extname } from 'node:path';
import { subida, TIPOS } from './documentos.js';
import { docxAPdf } from './pdf.js';
import { HttpError } from './util.js';

export const DE_WORD = ['.docx', '.doc', '.odt', '.rtf'];

// Texto válido dentro de XML (sin caracteres de control) y escapado
const xml = (s) => String(s ?? '')
  .replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// estructura: { paginas: [{ parrafos: [{ alinear: 'izquierda'|'centro'|'derecha'|'justificado', sangria: pt,
//   espacioAntes: pt, trozos: [{ t, negrita, cursiva, tam: pt }] }] }] }
export function docxDeTexto(estructura) {
  const paginas = Array.isArray(estructura?.paginas) ? estructura.paginas.slice(0, 2000) : [];
  const JC = { centro: 'center', derecha: 'right', justificado: 'both' };
  let total = 0;
  const cuerpo = paginas.map((pg, ip) => {
    const parrafos = (Array.isArray(pg?.parrafos) ? pg.parrafos : []).slice(0, 3000);
    const xmlParrafos = parrafos.map((p, k) => {
      const trozos = (Array.isArray(p?.trozos) ? p.trozos : []).slice(0, 500);
      const jc = JC[p?.alinear];
      const sangria = Math.max(0, Math.min(400, Number(p?.sangria) || 0));
      const antes = Math.max(0, Math.min(200, Number(p?.espacioAntes) || 0));
      // Salto de página delante del primer párrafo de cada página (salvo la primera)
      const salto = ip > 0 && k === 0 ? '<w:pageBreakBefore/>' : '';
      const pPr = `<w:pPr>${salto}<w:spacing w:before="${Math.round(antes * 20)}" w:after="0" w:line="276" w:lineRule="auto"/>${sangria ? `<w:ind w:left="${Math.round(sangria * 20)}"/>` : ''}${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr>`;
      const runs = trozos.map((r) => {
        const t = String(r?.t ?? '').slice(0, 20000);
        total += t.length;
        const tam = Math.round(Math.max(6, Math.min(72, Number(r?.tam) || 11)) * 2);
        return `<w:r><w:rPr>${r?.negrita ? '<w:b/>' : ''}${r?.cursiva ? '<w:i/>' : ''}<w:sz w:val="${tam}"/><w:szCs w:val="${tam}"/></w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
      }).join('');
      return `<w:p>${pPr}${runs}</w:p>`;
    }).join('');
    // Página sin texto: un párrafo vacío con su salto, para respetar el número de páginas
    return xmlParrafos || `<w:p><w:pPr>${ip > 0 ? '<w:pageBreakBefore/>' : ''}</w:pPr></w:p>`;
  }).join('');
  if (total > 5_000_000) throw new HttpError(413, 'El documento tiene demasiado texto para convertirlo');

  const zip = new PizZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  // Letra por defecto (Calibri 11) y márgenes de 2,5 cm en A4
  zip.file('word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

const adjunto = (nombre) => `attachment; filename="${nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, "'")}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
const nombreLimpio = (s, ext) => `${String(s || 'Documento').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim().slice(0, 150) || 'Documento'}${ext}`;

export const convertirRouter = Router();

// Word → PDF
convertirRouter.post('/convertir/a-pdf', subida(DE_WORD), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Falta el archivo');
  const ext = extname(req.file.originalname).toLowerCase();
  const pdf = await docxAPdf(req.file.buffer, ext);
  res.setHeader('Content-Type', TIPOS['.pdf']);
  res.setHeader('Content-Disposition', adjunto(nombreLimpio(req.body?.nombre || req.file.originalname, '.pdf')));
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(pdf);
});

// PDF → Word (la estructura de texto la prepara el navegador)
convertirRouter.post('/convertir/a-word', json({ limit: '15mb' }), async (req, res) => {
  const docx = docxDeTexto(req.body?.estructura);
  res.setHeader('Content-Type', TIPOS['.docx']);
  res.setHeader('Content-Disposition', adjunto(nombreLimpio(req.body?.nombre, '.docx')));
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(docx);
});
