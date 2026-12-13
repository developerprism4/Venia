// Genera public/icons.js con los iconos de Lucide que usa la interfaz.
// Uso: npm run iconos   (requiere la dependencia de desarrollo lucide-static)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'node_modules', 'lucide-static', 'icons');

const NOMBRES = [
  'layout-dashboard', 'calendar-days', 'users', 'folder-open', 'calendar-clock', 'scale', 'hourglass',
  'paperclip', 'messages-square', 'receipt', 'piggy-bank', 'banknote', 'file-pen-line', 'settings', 'log-out',
  'menu', 'plus', 'check', 'search', 'camera', 'upload', 'printer', 'download', 'external-link', 'pencil',
  'trash-2', 'chevron-left', 'chevron-right', 'x', 'file', 'file-text', 'image', 'phone', 'mail', 'video',
  'message-circle', 'send', 'sticky-note', 'arrow-left', 'triangle-alert', 'wallet', 'circle-check', 'clock',
  'map-pin', 'user', 'building-2', 'filter', 'refresh-cw', 'maximize-2', 'party-popper', 'chevron-down', 'key-round', 'sun-moon', 'languages', 'monitor-smartphone', 'arrow-up-down', 'arrow-up', 'arrow-down', 'filter-x', 'chevron-up',
  'headset', 'history', 'log-in', 'shield-check', 'eye', 'ellipsis-vertical', 'columns-3', 'rotate-ccw', 'undo-2', 'eye-off', 'toolbox', 'images', 'image-plus', 'rotate-cw', 'grip-vertical', 'arrow-right', 'graduation-cap', 'arrow-left-right', 'bell', 'timer', 'square', 'play', 'signature', 'archive',
  'chart-column', 'sparkles', 'lock', 'user-plus', 'user-minus', 'database', 'eraser', 'briefcase', 'list-filter', 'calendar',
  'bold', 'italic', 'underline', 'text-align-start', 'text-align-center', 'text-align-end', 'text-align-justify', 'redo-2', 'save', 'braces', 'square-dashed',
];

const iconos = {};
const faltan = [];
for (const n of NOMBRES) {
  const f = join(SRC, `${n}.svg`);
  if (!existsSync(f)) { faltan.push(n); continue; }
  const svg = readFileSync(f, 'utf8');
  iconos[n] = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
}
if (faltan.length) {
  console.error('No existen en lucide-static:', faltan.join(', '));
  process.exit(1);
}

const version = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'lucide-static', 'package.json'), 'utf8')).version;
writeFileSync(join(ROOT, 'public', 'icons.js'),
  `// Iconos de Lucide ${version} (https://lucide.dev), licencia ISC. Generado por scripts/generar-iconos.js; no editar a mano.\n`
  + `export const ICONOS = ${JSON.stringify(iconos, null, 1)};\n`);
console.log(`public/icons.js: ${NOMBRES.length} iconos (Lucide ${version})`);
