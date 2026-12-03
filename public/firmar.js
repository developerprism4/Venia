// Página pública para firmar un documento con el enlace del despacho (/firmar.html#<token>).
// Pasos: leer el documento → recibir y escribir el código del email → nombre y aceptación → firmar con el dedo.
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168';
const token = location.hash.slice(1);
const app = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (ruta, opciones = {}) => {
  const r = await fetch(`/api/publico/firma/${encodeURIComponent(token)}${ruta}`, {
    method: opciones.method || 'GET',
    headers: opciones.body ? { 'Content-Type': 'application/json' } : {},
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo ha fallado. Vuelve a intentarlo.');
  return j;
};
const fallo = (texto) => { app.innerHTML = `<div class="error" role="alert">${esc(texto)}</div>`; };

// Dibuja todas las páginas del PDF a lo ancho de la pantalla
async function pintarPdf(contenedor, url) {
  const lib = await import(`${PDFJS}/pdf.min.mjs`);
  lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  const pdf = await lib.getDocument(url).promise;
  const ancho = contenedor.clientWidth || 700;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const vp = page.getViewport({ scale: (ancho / page.getViewport({ scale: 1 }).width) * dpr });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    c.setAttribute('aria-label', `Página ${n} de ${pdf.numPages}`);
    contenedor.append(c);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
}

// Lienzo para firmar con el dedo o el ratón (trazos suaves; nítido en pantallas de alta densidad)
function prepararLienzo(canvas, alCambiar) {
  const ctx = canvas.getContext('2d');
  let dibujado = false;
  let trazando = false;
  let puntos = [];
  const ajustar = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(ctx, { lineWidth: 2.4, lineCap: 'round', lineJoin: 'round', strokeStyle: '#0f172a' });
    dibujado = false;
    alCambiar(false);
  };
  const punto = (ev) => { const r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    trazando = true;
    puntos = [punto(ev)];
    ctx.beginPath();
    ctx.arc(puntos[0].x, puntos[0].y, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!trazando) return;
    const p = punto(ev);
    puntos.push(p);
    // Curva entre los puntos medios de los tres últimos: el trazo sale redondeado, sin picos
    const [p0, p1, p2] = puntos.length >= 3 ? puntos.slice(-3) : [puntos[0], puntos[0], p];
    ctx.beginPath();
    ctx.moveTo((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
    ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
    ctx.stroke();
    if (!dibujado && puntos.length > 4) { dibujado = true; alCambiar(true); }
  });
  const fin = () => { trazando = false; };
  canvas.addEventListener('pointerup', fin);
  canvas.addEventListener('pointercancel', fin);
  ajustar();
  return {
    borrar: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ajustar(); },
    vacio: () => !dibujado,
    png: () => canvas.toDataURL('image/png'),
  };
}

function pintarFirmado(info, recien) {
  app.innerHTML = `
    <div class="hecho" role="status">
      <h2>${recien ? '✓ Documento firmado' : 'Este documento ya está firmado'}</h2>
      <p>${recien ? `Gracias, ${esc(info.nombre)}. ${esc(info.despacho)} ya tiene el documento firmado y te hemos enviado una copia por email.` : `Lo firmó ${esc(info.nombre)}.`}</p>
      <a class="btn primary" href="/api/publico/firma/${encodeURIComponent(token)}/pdf?descargar">Descargar el documento firmado</a>
    </div>`;
}

async function iniciar() {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return fallo('Este enlace no está completo. Ábrelo otra vez desde el mensaje que te enviaron.');
  let info;
  try { info = await api(''); } catch (e) { return fallo(e.message); }
  document.getElementById('despacho').textContent = info.despacho;
  document.getElementById('abogado').textContent = info.abogado || '';
  document.title = `Firmar: ${info.documento}`;
  if (info.estado === 'firmada') return pintarFirmado(info, false);

  app.innerHTML = `
    <h1>Firma del documento «${esc(info.documento)}»</h1>
    <p>${esc(info.despacho)} te pide que leas y firmes este documento${info.paginas ? ` (${info.paginas} ${info.paginas === 1 ? 'página' : 'páginas'})` : ''}.</p>
    ${info.mensaje ? `<div class="mensaje">${esc(info.mensaje)}</div>` : ''}
    <div class="hojas" id="hojas"><div class="cargando">Cargando el documento…</div></div>
    <p><a href="/api/publico/firma/${encodeURIComponent(token)}/pdf" target="_blank" rel="noopener">Abrir el documento en otra pestaña</a></p>
    <section class="tarjeta" aria-labelledby="tFirmar">
      <h2 id="tFirmar">Firmar</h2>
      <div class="paso"><span class="num" id="n1">1</span><strong>Confirma que eres tú</strong></div>
      <div class="bloque">
        <p class="pista-txt" style="margin-top:0">Te enviaremos un código a <strong>${esc(info.email)}</strong>.</p>
        <div class="fila"><button type="button" class="btn" id="bCodigo">Enviarme el código</button></div>
        <div id="zCodigo" hidden style="margin-top:.75rem">
          <label for="codigo">Código que te ha llegado</label>
          <input type="text" id="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
          <p class="pista-txt">Si no lo ves, mira en la carpeta de spam. Caduca en 15 minutos.</p>
        </div>
      </div>
      <div class="paso"><span class="num" id="n2">2</span><strong>Tu nombre y conformidad</strong></div>
      <div class="bloque">
        <label for="nombre">Nombre y apellidos</label>
        <input type="text" id="nombre" autocomplete="name" value="${esc(info.nombre)}">
        <label class="check" style="margin-top:.85rem"><input type="checkbox" id="acepto"> He leído el documento y estoy de acuerdo en firmarlo.</label>
      </div>
      <div class="paso"><span class="num" id="n3">3</span><strong>Tu firma</strong></div>
      <div class="bloque">
        <div class="lienzo"><canvas id="lienzo" aria-label="Recuadro para firmar"></canvas><span class="raya"></span><span class="pista" id="pistaFirma">Firma aquí con el dedo o el ratón</span></div>
        <div class="fila" style="margin-top:.5rem"><button type="button" class="btn" id="bBorrar">Borrar la firma</button></div>
      </div>
      <button type="button" class="btn primary grande" id="bFirmar" disabled>Firmar el documento</button>
      <div class="error" id="err" role="alert" hidden></div>
      <p class="legal">Al firmar se guarda la fecha y hora, tu dirección IP y tu navegador, junto con una huella del documento, como prueba de la firma. ${esc(info.despacho)} recibirá el documento firmado.</p>
    </section>`;

  const hojas = document.getElementById('hojas');
  pintarPdf(hojas, `/api/publico/firma/${encodeURIComponent(token)}/pdf`)
    .then(() => hojas.querySelector('.cargando')?.remove())
    .catch(() => { hojas.innerHTML = '<p>No se pudo mostrar aquí. Usa «Abrir el documento en otra pestaña».</p>'; });

  const $ = (id) => document.getElementById(id);
  const error = (t) => { $('err').textContent = t; $('err').hidden = !t; };
  let hayFirma = false;
  const lienzo = prepararLienzo($('lienzo'), (si) => { hayFirma = si; $('pistaFirma').hidden = si; comprobar(); });
  function comprobar() {
    const codigoOk = /^\d{6}$/.test($('codigo').value.trim());
    const nombreOk = $('nombre').value.trim().length >= 3;
    $('n1').classList.toggle('ok', codigoOk);
    $('n2').classList.toggle('ok', nombreOk && $('acepto').checked);
    $('n3').classList.toggle('ok', hayFirma);
    $('bFirmar').disabled = !(codigoOk && nombreOk && $('acepto').checked && hayFirma);
  }
  for (const id of ['codigo', 'nombre', 'acepto']) $(id).addEventListener('input', comprobar);
  $('acepto').addEventListener('change', comprobar);
  $('bBorrar').onclick = () => { lienzo.borrar(); $('pistaFirma').hidden = false; hayFirma = false; comprobar(); };
  $('bCodigo').onclick = async () => {
    const b = $('bCodigo');
    b.disabled = true;
    error('');
    try {
      await api('/codigo', { method: 'POST', body: {} });
      $('zCodigo').hidden = false;
      $('codigo').focus();
      b.textContent = 'Reenviar el código';
      setTimeout(() => { b.disabled = false; }, 30_000);
    } catch (e) {
      error(e.message);
      b.disabled = false;
    }
  };
  $('bFirmar').onclick = async () => {
    const b = $('bFirmar');
    b.disabled = true;
    b.textContent = 'Firmando…';
    error('');
    try {
      await api('/firmar', { method: 'POST', body: { codigo: $('codigo').value.trim(), nombre: $('nombre').value.trim(), acepto: $('acepto').checked, firma: lienzo.png() } });
      pintarFirmado({ ...info, nombre: $('nombre').value.trim() }, true);
      window.scrollTo(0, 0);
    } catch (e) {
      error(e.message);
      b.textContent = 'Firmar el documento';
      comprobar();
    }
  };
}

iniciar();
