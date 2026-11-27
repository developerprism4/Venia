---
version: 1
slug: "public-index-html"
primary_target: "public/index.html"
related_targets: ["public/styles.css","public/app.js"]
---

# Surface: ERP Abogacía (SPA completa: public/index.html, public/styles.css, public/app.js)

Mode: Operate. Todas las pantallas de la app: acceso, panel, agenda, listados, fichas, formularios, subida de documentos, plantillas, perfil y factura imprimible.

Audience and job: abogado que trabaja solo; ve lo urgente de hoy, abre un cliente o expediente y lo encuentra todo, factura y sube documentos (también con foto del móvil).
Constraints: sin paso de build; formularios y listados generados desde server/schema.js; la factura imprime a PDF; funciona igual en PC y móvil.
Chosen direction: el estándar del sector (canon), elegido a propósito; listón Holded y panel de Stripe.
Memorable moment: completar un plazo desde el panel con un toque.
Unresolved: nombre definitivo del producto.

## Direction contract

THESIS: La convención del software de gestión (barra lateral oscura, tarjetas blancas, acento azul) ejecutada al nivel de Holded y Stripe. Rechaza el programa de gestión antiguo: gris, denso, cajas por todas partes y tablas sin jerarquía.

OWN-WORLD: Barra lateral azul noche (#0F172A) con navegación agrupada; fondo pizarra claro (#F1F5F9); superficies blancas con borde #E2E8F0 y radio 12px; azul #2563EB solo para acción primaria, foco y selección; estados con significado: rojo vencido, ámbar hoy/pronto, verde pagado/hecho. Fuente del sistema, cifras tabulares, píldoras de estado, tablas con cabecera discreta al estilo Stripe.

STORY: Al entrar ve primero lo urgente (plazos vencidos y de hoy), las cifras del despacho y la semana; desde ahí abre cliente o expediente y lo tiene todo en una ficha; en el móvil consulta y fotografía documentos con una mano.

FIRST VIEWPORT: Escritorio: barra lateral de 248px; cabecera con saludo y fecha a la izquierda y acciones (+ Cita, + Cliente, + Expediente en azul) a la derecha; fila de cuatro cifras; rejilla 2x2: Plazos (botón ✓ por fila), Juicios y vistas (píldora «en N días»), Citas de 7 días, Documentos que caducan. Móvil: barra superior con menú, saludo, cifras 2x2, plazos primero, botón flotante para crear.

FORM: canon (standing exit), sin posición en la lista; seed:ddf3c99312af1f90. Interacción firma: marcar un plazo como hecho desde el panel, la fila sale con una transición corta y el contador se actualiza. Movimiento: 150–200 ms ease-out en hover, pulsación y apertura del menú; nada decorativo; respeta prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
