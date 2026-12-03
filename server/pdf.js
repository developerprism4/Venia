// Conversión de documentos Word (.docx) a PDF con LibreOffice (incluido en la imagen Docker del servidor).
// Cada conversión usa su propia carpeta temporal y su propio perfil de LibreOffice, así que pueden ir varias a la vez.
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HttpError } from './util.js';

const SOFFICE = process.env.SOFFICE || 'soffice';

function ejecutar(cmd, args, opciones) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, opciones, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stderr })) : resolve(stdout)));
  });
}

// `ext`: formato de entrada que LibreOffice Writer sabe abrir (.docx, .doc, .odt, .rtf)
export async function docxAPdf(buffer, ext = '.docx') {
  const dir = await mkdtemp(join(tmpdir(), 'venia-pdf-'));
  try {
    const entrada = join(dir, `documento${ext}`);
    await writeFile(entrada, buffer);
    await ejecutar(SOFFICE, [
      '--headless', '--norestore', '--nologo', '--nodefault', '--nolockcheck',
      `-env:UserInstallation=${pathToFileURL(join(dir, 'perfil')).href}`,
      '--convert-to', 'pdf', '--outdir', dir, entrada,
    ], { timeout: 120_000 });
    return await readFile(join(dir, 'documento.pdf'));
  } catch (e) {
    if (e.code === 'ENOENT') throw new HttpError(503, 'La creación de PDF no está disponible en este servidor');
    console.error('No se pudo convertir a PDF:', e.message, e.stderr || '');
    throw new HttpError(500, 'No se pudo crear el PDF. Prueba a generarlo en Word.');
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
