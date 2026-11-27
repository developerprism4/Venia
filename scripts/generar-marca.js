// Genera los recursos de marca en public/marca/:
//  · Venia: símbolo, versión enmascarable para el móvil y el nombre trazado en vectores
//    (letra Manrope convertida en formas, para que se vea igual en cualquier equipo).
//  · PRISM4: logo de la empresa con fondo transparente, en azul marino y en blanco,
//    recortado del original marca/prism4-original.png (símbolo y texto por separado).
// Uso: npm run marca   (requiere las dependencias de desarrollo pngjs, opentype.js y @fontsource/manrope)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import pngjs from 'pngjs';
import opentype from 'opentype.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'marca');
mkdirSync(OUT, { recursive: true });
const require = createRequire(import.meta.url);

// ---------------- Venia ----------------
const AZUL_NOCHE = '#0f172a';
const AZUL = '#2563eb';
const AZUL_CLARO = '#60a5fa';

// Símbolo: un «v» que es a la vez la marca de «hecho» y un punto azul, el mismo del «i» del nombre.
const trazo = 'M18 31.5 L27.5 42.5 L42.5 22';
const simbolo = (fondo, radio, escala = 1) => {
  const t = (64 - 64 * escala) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radio}" fill="${fondo}"/>
  <g transform="translate(${t} ${t}) scale(${escala})">
    <path d="${trazo}" fill="none" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="48.5" cy="15.5" r="4.25" fill="${AZUL_CLARO}"/>
  </g>
</svg>
`;
};
writeFileSync(join(OUT, 'venia-simbolo.svg'), simbolo(AZUL_NOCHE, 16));
// Sobre la barra azul noche el cuadrado va en pizarra para que no se funda con el fondo
writeFileSync(join(OUT, 'venia-simbolo-sobre-oscuro.svg'), simbolo('#1e293b', 16));
// Para el icono del móvil: fondo a sangre y dibujo dentro de la zona segura (el sistema recorta la forma)
writeFileSync(join(OUT, 'venia-icono-movil.svg'), simbolo(AZUL_NOCHE, 0, 0.78));

// Nombre «venia» en Manrope 700, con un poco de tracking negativo y el punto de la «i» en azul.
const fichero = require.resolve('@fontsource/manrope/files/manrope-latin-700-normal.woff');
const buf = readFileSync(fichero);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const TAM = 100;
const escala = TAM / font.unitsPerEm;
const tracking = -0.025 * TAM;
let x = 0;
let anterior = null;
const letras = [];
let punto = null;
for (const ch of 'venia') {
  const g = font.charToGlyph(ch);
  if (anterior) x += font.getKerningValue(anterior, g) * escala;
  // Se genera en el origen y se desplaza a mano: opentype.js deja algún NaN al desplazar ciertos glifos
  const p = g.getPath(0, 0, TAM);
  for (const c of p.commands) {
    for (const k of ['x', 'x1', 'x2']) if (typeof c[k] === 'number') c[k] += x;
    for (const k of ['x', 'y', 'x1', 'y1', 'x2', 'y2']) {
      if (k in c && !Number.isFinite(c[k])) throw new Error(`Coordenada no válida en «${ch}» (${k})`);
    }
  }
  if (ch === 'i') {
    // Separa los contornos de la «i»: el de más arriba es el punto
    const contornos = [];
    for (const c of p.commands) {
      if (c.type === 'M') contornos.push([]);
      contornos.at(-1).push(c);
    }
    const caja = (cmds) => { const q = new opentype.Path(); q.commands = cmds; return q.getBoundingBox(); };
    const indicePunto = contornos.reduce((iMin, c, i, arr) => (caja(c).y1 < caja(arr[iMin]).y1 ? i : iMin), 0);
    const cuerpo = new opentype.Path();
    cuerpo.commands = contornos.filter((_, i) => i !== indicePunto).flat();
    punto = new opentype.Path();
    punto.commands = contornos[indicePunto];
    letras.push(cuerpo);
  } else {
    letras.push(p);
  }
  x += g.advanceWidth * escala + tracking;
  anterior = g;
}
const cajaTotal = (() => {
  let x1 = Infinity; let y1 = Infinity; let x2 = -Infinity; let y2 = -Infinity;
  for (const p of [...letras, punto]) {
    const b = p.getBoundingBox();
    x1 = Math.min(x1, b.x1); y1 = Math.min(y1, b.y1); x2 = Math.max(x2, b.x2); y2 = Math.max(y2, b.y2);
  }
  return { x1, y1, x2, y2 };
})();
const vb = `${cajaTotal.x1.toFixed(2)} ${cajaTotal.y1.toFixed(2)} ${(cajaTotal.x2 - cajaTotal.x1).toFixed(2)} ${(cajaTotal.y2 - cajaTotal.y1).toFixed(2)}`;
// Conversor propio a datos de trazado SVG (toPathData de opentype.js genera algún NaN al optimizar)
const n2 = (v) => {
  if (!Number.isFinite(v)) throw new Error('Coordenada no válida al generar el nombre');
  return (Math.round(v * 100) / 100).toString();
};
const aTrazado = (p) => p.commands.map((c) => {
  switch (c.type) {
    case 'M': return `M${n2(c.x)} ${n2(c.y)}`;
    case 'L': return `L${n2(c.x)} ${n2(c.y)}`;
    case 'Q': return `Q${n2(c.x1)} ${n2(c.y1)} ${n2(c.x)} ${n2(c.y)}`;
    case 'C': return `C${n2(c.x1)} ${n2(c.y1)} ${n2(c.x2)} ${n2(c.y2)} ${n2(c.x)} ${n2(c.y)}`;
    case 'Z': return 'Z';
    default: throw new Error(`Comando de trazado desconocido: ${c.type}`);
  }
}).join('');
// Cada contorno se cierra (Z) antes de empezar el siguiente
const dLetras = letras.map((p) => aTrazado(p).replace(/(?=M)/g, 'Z').replace(/^Z/, '') + 'Z').join(' ');
// El punto de la «i» se dibuja como círculo, igual que el del símbolo
const bp = punto.getBoundingBox();
const r = Math.max(bp.x2 - bp.x1, bp.y2 - bp.y1) / 2;
const cx = ((bp.x1 + bp.x2) / 2).toFixed(2);
const cy = ((bp.y1 + bp.y2) / 2).toFixed(2);
// evenodd: los huecos de las letras («a», «e») quedan vacíos sea cual sea el sentido de los contornos
const nombre = (tinta, acento) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Venia">
  <path d="${dLetras}" fill="${tinta}" fill-rule="evenodd"/>
  <circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="${acento}"/>
</svg>
`;
writeFileSync(join(OUT, 'venia-nombre-oscuro.svg'), nombre(AZUL_NOCHE, AZUL)); // para fondos claros
writeFileSync(join(OUT, 'venia-nombre-claro.svg'), nombre('#ffffff', AZUL_CLARO)); // para la barra azul noche
console.log(`Venia: símbolo, icono del móvil y nombre (proporción ${((cajaTotal.x2 - cajaTotal.x1) / (cajaTotal.y2 - cajaTotal.y1)).toFixed(3)}:1)`);

// ---------------- PRISM4 ----------------
const { PNG } = pngjs;
const original = PNG.sync.read(readFileSync(join(ROOT, 'marca', 'prism4-original.png')));
const TINTA = [0x1e, 0x21, 0x46]; // azul marino del logo original
// Zonas medidas en el original (640×640): símbolo y texto, con 3 px de margen
const ZONAS = { simbolo: { x0: 226, y0: 131, x1: 413, y1: 357 }, texto: { x0: 119, y0: 408, x1: 518, y1: 484 } };
for (const [zona, z] of Object.entries(ZONAS)) {
  for (const [variante, color] of Object.entries({ navy: TINTA, blanco: [255, 255, 255] })) {
    const w = z.x1 - z.x0 + 1;
    const h = z.y1 - z.y0 + 1;
    const out = new PNG({ width: w, height: h });
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = ((z.y0 + y) * original.width + (z.x0 + x)) * 4;
        // La tinta es la distancia al blanco: así se conserva el suavizado de los bordes
        const lum = (original.data[i] + original.data[i + 1] + original.data[i + 2]) / 3;
        const tintaLum = (TINTA[0] + TINTA[1] + TINTA[2]) / 3;
        const a = Math.max(0, Math.min(1, (255 - lum) / (255 - tintaLum)));
        const o = (y * w + x) * 4;
        out.data[o] = color[0]; out.data[o + 1] = color[1]; out.data[o + 2] = color[2];
        out.data[o + 3] = Math.round(a * 255);
      }
    }
    writeFileSync(join(OUT, `prism4-${zona}-${variante}.png`), PNG.sync.write(out));
  }
}
console.log('PRISM4: símbolo y texto en azul marino y en blanco, con fondo transparente');
