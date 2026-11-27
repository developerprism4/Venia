# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Abogados que ejercen por su cuenta en España (despacho unipersonal), sin secretaría ni equipo técnico. Cada abogado tiene su propia cuenta y solo ve sus datos; el producto puede ofrecerse a otros abogados independientes.

Situaciones de uso confirmadas, todas relevantes:
- **En el despacho, en el PC:** sesiones largas preparando expedientes, facturando y revisando documentación.
- **En el móvil, fuera:** en el juzgado, en una visita o de camino; consultar la agenda o un plazo, hacer una foto a un documento.
- **Vistazos rápidos:** abrirlo varias veces al día solo para ver qué toca hoy.
- **Delante del cliente:** enseñar en pantalla un documento, una factura o el estado del asunto.

## Product Purpose

Que un abogado que trabaja solo lleve todo su despacho en un único sitio: clientes, expedientes, agenda (citas, juicios y vistas, plazos procesales), documentación de cada cliente, plantillas Word, historial de contactos, gastos, provisiones de fondos y facturas. Éxito: no se le escapa ningún plazo ni señalamiento, encuentra cualquier documento del cliente en segundos y factura sin salir de la herramienta.

## Positioning

- **Sencillez total:** pensado para el abogado que trabaja solo y no quiere aprender un programa complejo. Cada pantalla se entiende sin formación.
- **Todo en un sitio:** la ficha del cliente reúne datos, documentación, expedientes, contactos, citas y economía; no hay que saltar entre herramientas.

## Operating Context

- Uso diario en PC y en móvil (navegador, instalable como PWA en la pantalla de inicio). En local, el móvil accede por la misma WiFi; la publicación en internet está prevista.
- Documentos reales del oficio: DNI/NIE, poderes, hojas de encargo, consentimientos RGPD, escritos, sentencias, justificantes; fotos hechas con el móvil.
- Vocabulario del sector que debe respetarse: expediente, señalamiento, juicio, vista, audiencia previa, plazo, suplido, provisión de fondos, hoja de encargo, minuta, retención IRPF, procurador, letrado contrario.
- Facturación española: IVA, retención de IRPF, suplidos sin IVA, numeración correlativa por año; factura emitida no se modifica, solo se anula. Verifactu será obligatorio para autónomos en 2027 (pendiente).

## Capabilities and Constraints

- Módulos existentes que el rediseño debe conservar: panel de inicio, agenda mensual, clientes, expedientes, citas, juicios y vistas, plazos, documentos (subida y foto con cámara, categorías, caducidad), historial de contactos, facturas (imprimible/PDF), provisiones, gastos, plantillas Word, perfil y avisos por email, registro/acceso.
- Técnica: SPA en JavaScript sin paso de build (`public/index.html`, `public/styles.css`, `public/app.js`), servidor Node + Express + SQLite. Formularios, listados y fichas se generan a partir de `server/schema.js`. Sin dependencias de frontend.
- La factura imprimible debe seguir funcionando al imprimir o guardar como PDF desde el navegador.
- Datos sensibles (datos personales de clientes, RGPD): los archivos solo se sirven autenticados.

## Brand Commitments

- Nombre: **Venia** (por «con la venia, señoría»), elegido por el usuario el 25/11/2026 entre cinco propuestas. Sustituye al provisional «ERP Abogacía».
- Logo de Venia: minimalista y moderno, como pidió el usuario. Un cuadrado azul noche con un «v» que es a la vez la marca de «hecho», y un punto azul que se repite en la «i» del nombre (Manrope 700 en minúsculas, trazada en vectores). Se genera con `scripts/generar-marca.js`.
- Empresa: **PRISM4**. Su logo (hexágono con diagonales y el texto «PRISM4», azul marino #1e2146) aparece siempre arriba a la derecha: sobre el contenido en escritorio, en la barra superior en el móvil y en las pantallas de acceso. El original está en `marca/prism4-original.png` y no se redibuja: se recorta y se le quita el fondo.
- Idioma: español de España, trato de tú al usuario.
- Estilo visual: el estándar del sector, elegido a propósito por el usuario (19/11/2026) frente a direcciones más expresivas. Convenciones de software de gestión ejecutadas con el máximo acabado, sin guiños ni rarezas.
- Listón de calidad: debe poder ponerse junto a **Holded** y el **panel de Stripe** sin desentonar (claridad, tablas, cifras y estados impecables).
- Debe evitar parecer un programa de gestión antiguo (gris, denso, burocrático).

## Evidence on Hand

No hay testimonios, clientes, cifras de uso ni prensa. No se deben inventar.

## Product Principles

1. **Lo urgente primero:** plazos vencidos, juicios y citas próximas siempre visibles antes que cualquier otra cosa.
2. **Todo el cliente en una ficha:** la documentación y el historial del cliente están a un toque, también en el móvil.
3. **Sin formación:** vocabulario del oficio, acciones obvias, nada que haya que aprender.
4. **Igual de útil en el juzgado que en el despacho:** el móvil no es una versión recortada; consultar y capturar debe ser rápido con una mano.
5. **Presentable ante el cliente:** lo que se enseña en pantalla o se imprime transmite seriedad profesional.
