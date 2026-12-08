// Página pública para que un cliente suba documentos con el enlace de su abogado (/subir.html#<token>).
// El token va en la parte «#» de la dirección: el navegador no lo envía al cargar la página ni en el «Referer».
(function () {
  'use strict';
  var token = location.hash.slice(1);
  var app = document.getElementById('app');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICO_CAMARA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
  var ICO_ARCHIVO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>';
  var info = null;
  var quedan = 0;

  function fallo(texto) {
    app.innerHTML = '<div class="error" role="alert">' + esc(texto) + '</div>';
  }

  // Fotos grandes del móvil: se reducen antes de subirlas (más rápido y sin pasar del máximo)
  function reducir(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 1.5 * 1048576 || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
      var escala = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * escala);
      c.height = Math.round(bmp.height * escala);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.85); });
    }).then(function (blob) {
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
    }).catch(function () { return file; });
  }

  function subir(file, li) {
    var est = li.querySelector('.est');
    return reducir(file).then(function (f) {
      if (f.size > info.maxMb * 1048576) throw new Error('Pasa de ' + info.maxMb + ' MB');
      var fd = new FormData();
      fd.append('nombre_original', f.name);
      var nota = document.getElementById('nota').value.trim();
      if (nota) fd.append('nota', nota);
      fd.append('archivo', f, f.name);
      return fetch('/api/publico/subida/' + encodeURIComponent(token), { method: 'POST', body: fd });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || 'No se pudo subir');
        quedan = j.quedan;
        li.className = 'ok';
        est.textContent = 'Enviado ✓';
      });
    }).catch(function (e) {
      li.className = 'mal';
      est.textContent = e.message || 'No se pudo subir';
    });
  }

  // Lo elegido queda en la lista «Por enviar»: el cliente lo revisa (y quita lo que sobre) y pulsa «Enviar»
  var pendientes = []; // { file, url }
  var enviando = false;

  function nombreFoto(i, total) {
    return 'Foto ' + new Date().toLocaleString('es-ES').replace(/[/:]/g, '-') + (total > 1 ? ' (' + (i + 1) + ')' : '') + '.jpg';
  }

  function elegidos(lista, esFoto) {
    var files = Array.prototype.slice.call(lista);
    if (!files.length) return;
    var hueco = quedan - pendientes.length;
    if (files.length > hueco) {
      alert(hueco > 0 ? 'Con este enlace puedes enviar ' + hueco + ' archivo' + (hueco === 1 ? '' : 's') + ' más.' : 'Ya tienes en la lista todos los archivos que permite este enlace.');
      files = files.slice(0, Math.max(0, hueco));
    }
    files.forEach(function (file, i) {
      var yaNombrada = /^Foto \d/.test(file.name);
      var f = esFoto && !yaNombrada ? new File([file], nombreFoto(i, files.length), { type: file.type || 'image/jpeg' }) : file;
      pendientes.push({ file: f, url: /^image\//.test(f.type) && !/hei[cf]/.test(f.type) ? URL.createObjectURL(f) : '' });
    });
    pintarPendientes();
  }

  function pintarPendientes() {
    var ul = document.getElementById('pendientes');
    var caja = document.getElementById('porEnviar');
    caja.hidden = !pendientes.length;
    ul.innerHTML = pendientes.map(function (p, i) {
      return '<li>' + (p.url ? '<img alt="" src="' + p.url + '">' : '<span class="ico-doc">' + ICO_ARCHIVO + '</span>') +
        '<span class="nom">' + esc(p.file.name) + '</span>' +
        '<button type="button" class="quitar" data-quitar="' + i + '" aria-label="Quitar ' + esc(p.file.name) + '">✕</button></li>';
    }).join('');
    var b = document.getElementById('enviar');
    b.textContent = pendientes.length === 1 ? 'Enviar 1 archivo' : 'Enviar ' + pendientes.length + ' archivos';
    b.disabled = enviando || !pendientes.length;
  }

  function enviar() {
    if (enviando || !pendientes.length) return;
    enviando = true;
    var lote = pendientes.slice();
    pendientes = [];
    pintarPendientes();
    var ul = document.getElementById('lista');
    var cadena = Promise.resolve();
    lote.forEach(function (p) {
      var li = document.createElement('li');
      li.innerHTML = (p.url ? '<img alt="" src="' + p.url + '">' : '') + '<span class="nom">' + esc(p.file.name) + '</span><span class="est">Enviando…</span>';
      ul.prepend(li);
      cadena = cadena.then(function () { return subir(p.file, li); });
    });
    cadena.then(function () {
      enviando = false;
      // La nota era para estos archivos: el siguiente envío empieza sin ella
      document.getElementById('nota').value = '';
      document.getElementById('enviados').hidden = false;
      document.getElementById('quedan').textContent = quedan
        ? 'Puedes enviar más si lo necesitas.'
        : 'Ya has enviado todos los archivos que permite este enlace.';
      if (!quedan) Array.prototype.forEach.call(document.querySelectorAll('[data-abrir]'), function (b) { b.disabled = true; });
      pintarPendientes();
    });
  }

  function abrir(tipo) {
    var inp = document.querySelector('[data-archivo="' + tipo + '"]');
    if (tipo !== 'foto' || !window.veniaCamara || !window.veniaCamara.disponible()) return inp.click();
    window.veniaCamara.abrir().then(function (f) { if (f) elegidos([f], true); }).catch(function () { inp.click(); });
  }

  function pintar() {
    document.getElementById('despacho').textContent = info.despacho;
    document.getElementById('abogado').textContent = info.abogado || '';
    document.title = 'Enviar documentos · ' + info.despacho;
    var aceptar = info.tipos.join(',');
    app.innerHTML =
      '<h1>' + (info.cliente ? 'Hola, ' + esc(info.cliente) + '.' : 'Hola.') + ' Envía aquí tus documentos</h1>' +
      '<p>Haz las fotos o elige los archivos, revísalos y pulsa «Enviar». Llegan directamente a ' + esc(info.despacho) + '. No hace falta crear ninguna cuenta.</p>' +
      (info.mensaje ? '<div class="mensaje"><small>Lo que te piden:</small>' + esc(info.mensaje) + '</div>' : '') +
      '<div class="botones">' +
        '<button type="button" class="btn primary" data-abrir="foto">' + ICO_CAMARA + 'Hacer foto</button>' +
        '<button type="button" class="btn" data-abrir="archivo">' + ICO_ARCHIVO + 'Elegir archivos</button>' +
      '</div>' +
      '<input type="file" accept="image/*" capture="environment" hidden data-archivo="foto">' +
      '<input type="file" accept="' + esc(aceptar) + '" multiple hidden data-archivo="archivo">' +
      '<p class="pista">Fotos, PDF, Word… hasta ' + info.maxMb + ' MB cada uno. Este enlace vale hasta el ' + esc(info.caduca) + '.</p>' +
      '<section class="por-enviar" id="porEnviar" hidden aria-live="polite">' +
        '<h2>Por enviar</h2>' +
        '<ul class="lista" id="pendientes"></ul>' +
        '<label class="nota" for="nota">¿Qué documento es? <span class="pista">(opcional, por ejemplo «DNI por las dos caras»)</span><input id="nota" maxlength="200" autocomplete="off"></label>' +
        '<button type="button" class="btn primary enviar" id="enviar">Enviar</button>' +
      '</section>' +
      '<section id="enviados" hidden><h2>Enviados</h2><ul class="lista" id="lista" aria-live="polite"></ul></section>' +
      '<p class="pista" id="quedan"></p>' +
      '<p class="privacidad">Tus archivos se guardan de forma privada en la documentación del despacho. Solo tu abogado puede verlos.</p>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-abrir]'), function (b) {
      b.onclick = function () { abrir(b.getAttribute('data-abrir')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-archivo]'), function (inp) {
      inp.onchange = function () { elegidos(inp.files, inp.getAttribute('data-archivo') === 'foto'); inp.value = ''; };
    });
    document.getElementById('pendientes').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-quitar]');
      if (!b) return;
      var p = pendientes.splice(Number(b.getAttribute('data-quitar')), 1)[0];
      if (p && p.url) URL.revokeObjectURL(p.url);
      pintarPendientes();
    });
    document.getElementById('enviar').onclick = enviar;
  }

  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return fallo('Este enlace no está completo. Ábrelo otra vez desde el mensaje que te envió tu abogado.');
  fetch('/api/publico/subida/' + encodeURIComponent(token)).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) throw new Error(j.error || 'No se pudo abrir el enlace');
      info = j;
      quedan = j.quedan;
      if (!quedan) throw new Error('Con este enlace ya se han enviado todos los archivos posibles. Pide uno nuevo a tu abogado.');
      pintar();
    });
  }).catch(function (e) { fallo(e.message); });
})();
