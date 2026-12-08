// Cámara dentro de la página (app y página del cliente para subir documentos).
// El atributo «capture» de <input type="file"> no abre la cámara en el ordenador ni en algunos móviles
// (abre el explorador de archivos). Aquí se abre la cámara de verdad con getUserMedia:
//   veniaCamara.abrir() → Promise<File | null>   (null si se cancela)
// Si el navegador no deja usar la cámara (sin permiso, sin cámara, sin HTTPS), la promesa falla y quien
// la llama abre el selector de archivos de siempre.
(function () {
  'use strict';
  var ESTILOS = '' +
    '.vcam{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#000;color:#fff;z-index:2147483000;display:flex;flex-direction:column;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.vcam::backdrop{background:#000}' +
    '.vcam-vista{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
    '.vcam video,.vcam img{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain;background:#000}' +
    '.vcam-msg{position:absolute;inset:auto 1rem 1rem;text-align:center;font-size:.95rem;color:#e2e8f0}' +
    '.vcam-barra{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:1rem;padding:1rem 1.25rem calc(1rem + env(safe-area-inset-bottom,0px));background:#000}' +
    '.vcam-barra>:first-child{justify-self:start}.vcam-barra>:last-child{justify-self:end}' +
    '.vcam-btn{min-height:48px;padding:.6rem 1.1rem;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff;font:600 1rem/1.2 inherit;cursor:pointer;display:inline-flex;align-items:center;gap:.45rem}' +
    '.vcam-btn.ok{background:#2563eb;border-color:#2563eb}' +
    '.vcam-btn svg{width:22px;height:22px}' +
    '.vcam-disparo{width:76px;height:76px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.25);cursor:pointer;padding:0;transition:transform 100ms ease-out}' +
    '.vcam-disparo:active{transform:scale(.92)}' +
    '.vcam-disparo:disabled{opacity:.4}' +
    '.vcam-btn:focus-visible,.vcam-disparo:focus-visible{outline:3px solid #93c5fd;outline-offset:3px}' +
    '@media (prefers-reduced-motion:reduce){.vcam-disparo{transition:none}}';
  var ICO_GIRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7h-3l-2-3H9L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M9 13a3 3 0 0 1 5.2-2"/><path d="M15 13a3 3 0 0 1-5.2 2"/><path d="M14 9v2h-2"/><path d="M10 17v-2h2"/></svg>';

  function ponerEstilos() {
    if (document.getElementById('vcam-estilos')) return;
    var s = document.createElement('style');
    s.id = 'vcam-estilos';
    s.textContent = ESTILOS;
    document.head.appendChild(s);
  }

  function disponible() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext);
  }

  function abrir(opciones) {
    var tx = Object.assign({ cancelar: 'Cancelar', repetir: 'Repetir', usar: 'Usar foto', hacer: 'Hacer foto', girar: 'Cambiar de cámara', cargando: 'Abriendo la cámara…' }, opciones || {});
    if (!disponible()) return Promise.reject(new Error('sin cámara'));
    ponerEstilos();
    var mirando = 'environment';
    var stream = null;

    function pedir() {
      return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mirando }, width: { ideal: 2560 }, height: { ideal: 1440 } }, audio: false });
    }
    function parar() { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }

    // Se pide el permiso antes de pintar nada: si falla, quien llama abre el selector de archivos
    return pedir().then(function (s) {
      stream = s;
      return new Promise(function (resolve) {
        var dlg = document.createElement('dialog');
        dlg.className = 'vcam';
        dlg.setAttribute('aria-label', tx.hacer);
        dlg.innerHTML = '<div class="vcam-vista"><video playsinline muted autoplay></video><img alt="" hidden><div class="vcam-msg">' + tx.cargando + '</div></div>' +
          '<div class="vcam-barra">' +
            '<button type="button" class="vcam-btn" data-c="cancelar">' + tx.cancelar + '</button>' +
            '<button type="button" class="vcam-disparo" data-c="disparar" aria-label="' + tx.hacer + '" disabled></button>' +
            '<button type="button" class="vcam-btn" data-c="girar" aria-label="' + tx.girar + '" title="' + tx.girar + '" hidden>' + ICO_GIRAR + '</button>' +
          '</div>';
        document.body.appendChild(dlg);
        var video = dlg.querySelector('video');
        var img = dlg.querySelector('img');
        var msg = dlg.querySelector('.vcam-msg');
        var barra = dlg.querySelector('.vcam-barra');
        var foto = null;
        var terminado = false;

        function acabar(valor) {
          if (terminado) return;
          terminado = true;
          parar();
          if (img.src) URL.revokeObjectURL(img.src);
          if (dlg.open) dlg.close();
          dlg.remove();
          resolve(valor);
        }
        function enVivo() {
          video.srcObject = stream;
          video.hidden = false;
          img.hidden = true;
          barra.innerHTML = '<button type="button" class="vcam-btn" data-c="cancelar">' + tx.cancelar + '</button>' +
            '<button type="button" class="vcam-disparo" data-c="disparar" aria-label="' + tx.hacer + '"></button>' +
            '<button type="button" class="vcam-btn" data-c="girar" aria-label="' + tx.girar + '" title="' + tx.girar + '"' + (hayVarias ? '' : ' hidden') + '>' + ICO_GIRAR + '</button>';
          barra.querySelector('[data-c="disparar"]').focus();
        }
        var hayVarias = false;
        navigator.mediaDevices.enumerateDevices().then(function (lista) {
          hayVarias = lista.filter(function (d) { return d.kind === 'videoinput'; }).length > 1;
          var g = barra.querySelector('[data-c="girar"]');
          if (g) g.hidden = !hayVarias;
        }).catch(function () {});

        video.addEventListener('loadedmetadata', function () {
          msg.hidden = true;
          var d = barra.querySelector('[data-c="disparar"]');
          if (d) { d.disabled = false; d.focus(); }
        });
        video.srcObject = stream;

        dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); acabar(null); });
        barra.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-c]');
          if (!b) return;
          var c = b.getAttribute('data-c');
          if (c === 'cancelar') return acabar(null);
          if (c === 'usar') return acabar(foto);
          if (c === 'repetir') { foto = null; return enVivo(); }
          if (c === 'girar') {
            mirando = mirando === 'environment' ? 'user' : 'environment';
            parar();
            msg.hidden = false;
            pedir().then(function (s) { stream = s; video.srcObject = s; }).catch(function () { msg.textContent = ''; });
            return;
          }
          if (c === 'disparar' && video.videoWidth) {
            var cv = document.createElement('canvas');
            cv.width = video.videoWidth;
            cv.height = video.videoHeight;
            cv.getContext('2d').drawImage(video, 0, 0);
            cv.toBlob(function (blob) {
              if (!blob) return;
              var ahora = new Date();
              var p = function (n) { return String(n).padStart(2, '0'); };
              var nombre = 'Foto ' + p(ahora.getDate()) + '-' + p(ahora.getMonth() + 1) + '-' + ahora.getFullYear() + ' ' + p(ahora.getHours()) + '-' + p(ahora.getMinutes()) + '-' + p(ahora.getSeconds()) + '.jpg';
              foto = new File([blob], nombre, { type: 'image/jpeg' });
              img.src = URL.createObjectURL(blob);
              img.hidden = false;
              video.hidden = true;
              barra.innerHTML = '<button type="button" class="vcam-btn" data-c="repetir">' + tx.repetir + '</button><span></span>' +
                '<button type="button" class="vcam-btn ok" data-c="usar">' + tx.usar + '</button>';
              barra.querySelector('[data-c="usar"]').focus();
            }, 'image/jpeg', 0.88);
          }
        });
        dlg.showModal();
      });
    }).catch(function (e) { parar(); throw e; });
  }

  window.veniaCamara = { abrir: abrir, disponible: disponible };
})();
