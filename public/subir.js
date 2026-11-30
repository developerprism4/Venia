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

  function elegidos(lista, esFoto) {
    var files = Array.prototype.slice.call(lista);
    if (!files.length) return;
    if (files.length > quedan) {
      alert('Con este enlace puedes enviar ' + quedan + ' archivo' + (quedan === 1 ? '' : 's') + ' más.');
      files = files.slice(0, quedan);
    }
    var ul = document.getElementById('lista');
    var cadena = Promise.resolve();
    files.forEach(function (file, i) {
      var nombre = esFoto ? 'Foto ' + new Date().toLocaleString('es-ES').replace(/[/:]/g, '-') + (files.length > 1 ? ' (' + (i + 1) + ')' : '') + '.jpg' : file.name;
      var f = esFoto ? new File([file], nombre, { type: file.type || 'image/jpeg' }) : file;
      var li = document.createElement('li');
      var img = /^image\//.test(f.type) && !/hei[cf]/.test(f.type) ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : '';
      li.innerHTML = img + '<span class="nom">' + esc(nombre) + '</span><span class="est">Enviando…</span>';
      ul.prepend(li);
      cadena = cadena.then(function () { return subir(f, li); });
    });
    cadena.then(function () {
      // La nota era para estos archivos: el siguiente empieza sin ella
      document.getElementById('nota').value = '';
      document.getElementById('quedan').textContent = quedan
        ? 'Puedes enviar más si lo necesitas.'
        : 'Ya has enviado todos los archivos que permite este enlace.';
      if (!quedan) Array.prototype.forEach.call(document.querySelectorAll('[data-abrir]'), function (b) { b.disabled = true; });
    });
  }

  function pintar() {
    document.getElementById('despacho').textContent = info.despacho;
    document.getElementById('abogado').textContent = info.abogado || '';
    document.title = 'Enviar documentos · ' + info.despacho;
    var aceptar = info.tipos.join(',');
    app.innerHTML =
      '<h1>' + (info.cliente ? 'Hola, ' + esc(info.cliente) + '.' : 'Hola.') + ' Envía aquí tus documentos</h1>' +
      '<p>Lo que subas llega directamente a ' + esc(info.despacho) + '. No hace falta crear ninguna cuenta.</p>' +
      (info.mensaje ? '<div class="mensaje"><small>Lo que te piden:</small>' + esc(info.mensaje) + '</div>' : '') +
      '<label class="nota" for="nota">¿Qué documento es? <span class="pista">(opcional, por ejemplo «DNI por las dos caras»)</span><input id="nota" maxlength="200" autocomplete="off"></label>' +
      '<div class="botones">' +
        '<button type="button" class="btn primary" data-abrir="foto">' + ICO_CAMARA + 'Hacer foto</button>' +
        '<button type="button" class="btn" data-abrir="archivo">' + ICO_ARCHIVO + 'Elegir archivos</button>' +
      '</div>' +
      '<input type="file" accept="image/*" capture="environment" hidden data-archivo="foto">' +
      '<input type="file" accept="' + esc(aceptar) + '" multiple hidden data-archivo="archivo">' +
      '<p class="pista">Fotos, PDF, Word… hasta ' + info.maxMb + ' MB cada uno. Este enlace vale hasta el ' + esc(info.caduca) + '.</p>' +
      '<ul class="lista" id="lista" aria-live="polite"></ul>' +
      '<p class="pista" id="quedan"></p>' +
      '<p class="privacidad">Tus archivos se guardan de forma privada en la documentación del despacho. Solo tu abogado puede verlos.</p>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-abrir]'), function (b) {
      b.onclick = function () { document.querySelector('[data-archivo="' + b.getAttribute('data-abrir') + '"]').click(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-archivo]'), function (inp) {
      inp.onchange = function () { elegidos(inp.files, inp.getAttribute('data-archivo') === 'foto'); inp.value = ''; };
    });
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
