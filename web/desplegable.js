// Desplegables con el mismo diseño que la app Venia (lista redondeada en lugar de la del sistema).
// Los <select> siguen siendo los normales (valor, formulario, evento «change»): solo cambia la lista
// que se abre. En el móvil se usa la nativa, que es más cómoda con el dedo.
(() => {
  const conRaton = matchMedia('(hover: hover) and (pointer: fine)');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  let abierta = null;

  function cerrar({ foco = true } = {}) {
    if (!abierta) return;
    const { pop, select } = abierta;
    abierta = null;
    pop.remove();
    select.classList.remove('select-abierto');
    select.setAttribute('aria-expanded', 'false');
    if (foco) select.focus({ preventScroll: true });
  }

  function abrir(select) {
    if (abierta?.select === select) return cerrar();
    cerrar({ foco: false });
    const opciones = [...select.options];
    const pop = document.createElement('div');
    pop.className = 'lista-select';
    pop.setAttribute('role', 'listbox');
    pop.innerHTML = opciones.map((o, i) => (o.hidden ? '' : `<div class="ls-opcion ${o.disabled ? 'deshabilitada' : ''} ${!o.value ? 'vacia' : ''}" role="option" data-i="${i}" aria-selected="${o.selected}">${o.selected ? CHECK : '<span class="ls-hueco"></span>'}<span>${esc(o.textContent.trim() || '—')}</span></div>`)).join('');
    document.body.append(pop);
    if (pop.showPopover) { pop.setAttribute('popover', 'manual'); pop.showPopover(); }
    select.classList.add('select-abierto');
    select.setAttribute('aria-expanded', 'true');
    abierta = { pop, select };
    const r = select.getBoundingClientRect();
    pop.style.minWidth = `${r.width}px`;
    const alto = Math.min(pop.offsetHeight, 340);
    const abajo = innerHeight - r.bottom - 8;
    const debajo = abajo >= alto || abajo >= r.top;
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
    pop.style.top = debajo ? `${r.bottom + 6}px` : `${Math.max(8, r.top - alto - 6)}px`;
    pop.style.maxHeight = `${Math.max(160, debajo ? abajo - 6 : r.top - 14)}px`;

    const items = [...pop.querySelectorAll('.ls-opcion')];
    const validas = () => items.filter((x) => !x.classList.contains('deshabilitada'));
    let activa = items.find((x) => x.getAttribute('aria-selected') === 'true') || validas()[0];
    const marcar = (x) => { activa?.classList.remove('activa'); activa = x; if (x) { x.classList.add('activa'); x.scrollIntoView({ block: 'nearest' }); } };
    marcar(activa);
    const elegir = (x) => {
      if (!x || x.classList.contains('deshabilitada')) return;
      const i = Number(x.dataset.i);
      const cambia = select.selectedIndex !== i;
      select.selectedIndex = i;
      cerrar();
      if (cambia) { select.dispatchEvent(new Event('input', { bubbles: true })); select.dispatchEvent(new Event('change', { bubbles: true })); }
    };
    pop.addEventListener('mousedown', (ev) => ev.preventDefault());
    pop.addEventListener('click', (ev) => elegir(ev.target.closest('.ls-opcion')));
    pop.addEventListener('mousemove', (ev) => { const x = ev.target.closest('.ls-opcion'); if (x && x !== activa && !x.classList.contains('deshabilitada')) marcar(x); });
    abierta.teclas = (ev) => {
      const v = validas();
      const i = v.indexOf(activa);
      if (ev.key === 'ArrowDown') { ev.preventDefault(); marcar(v[Math.min(v.length - 1, i + 1)]); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); marcar(v[Math.max(0, i - 1)]); }
      else if (ev.key === 'Home') { ev.preventDefault(); marcar(v[0]); }
      else if (ev.key === 'End') { ev.preventDefault(); marcar(v.at(-1)); }
      else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(activa); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrar(); }
      else if (ev.key === 'Tab') cerrar({ foco: false });
      else if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) {
        const letra = norm(ev.key);
        const x = v.slice(i + 1).concat(v.slice(0, i + 1)).find((o) => norm(o.textContent.trim()).startsWith(letra));
        if (x) marcar(x);
      }
    };
  }

  document.addEventListener('mousedown', (ev) => {
    const select = ev.target.closest('select');
    if (select && conRaton.matches && !select.multiple && !select.disabled && ev.button === 0) {
      ev.preventDefault();
      select.focus({ preventScroll: true });
      abrir(select);
      return;
    }
    if (abierta && !ev.target.closest('.lista-select')) cerrar({ foco: false });
  }, true);
  document.addEventListener('keydown', (ev) => {
    if (abierta) { if (ev.target === abierta.select) abierta.teclas(ev); return; }
    const select = ev.target.closest?.('select');
    if (!select || !conRaton.matches || select.multiple || select.disabled) return;
    if (ev.key === ' ' || ev.key === 'Enter' || (ev.altKey && ev.key === 'ArrowDown') || ev.key === 'F4') { ev.preventDefault(); abrir(select); }
  }, true);
  addEventListener('resize', () => cerrar({ foco: false }));
  addEventListener('scroll', (ev) => { if (abierta && !abierta.pop.contains(ev.target)) cerrar({ foco: false }); }, true);
})();
