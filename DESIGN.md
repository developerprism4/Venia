---
name: Venia
description: Gestión completa del despacho para el abogado que trabaja solo; el estándar del sector, con acabado de Holded y Stripe.
colors:
  primary: "#2563eb"
  primary-hover: "#1d4ed8"
  primary-soft: "#eff6ff"
  primary-text: "#1d4ed8"
  nav: "#0f172a"
  nav-2: "#1e293b"
  nav-text: "#cbd5e1"
  nav-muted: "#8090a8"
  bg: "#f1f5f9"
  surface: "#ffffff"
  surface-2: "#f8fafc"
  surface-3: "#f1f5f9"
  border: "#e2e8f0"
  border-strong: "#cbd5e1"
  text: "#0f172a"
  text-2: "#334155"
  muted: "#55657a"
  danger: "#dc2626"
  danger-text: "#b91c1c"
  danger-soft: "#fef2f2"
  warn: "#d97706"
  warn-text: "#b45309"
  warn-soft: "#fffbeb"
  ok: "#16a34a"
  ok-text: "#15803d"
  ok-soft: "#f0fdf4"
typography:
  headline:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  figure:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
  title:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.86rem"
    fontWeight: 600
    lineHeight: 1.4
  table-head:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.78rem"
    fontWeight: 600
    letterSpacing: "0.02em"
  nav-group:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "0.7rem"
    fontWeight: 600
    letterSpacing: "0.08em"
  code:
    fontFamily: "ui-monospace, \"Cascadia Mono\", Consolas, monospace"
    fontSize: "0.88em"
rounded:
  sm: "8px"
  md: "12px"
  fab: "16px"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  page-x: "2.25rem"
  sidebar: "248px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "0.45rem 0.9rem"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0.45rem 0.9rem"
    height: "38px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-2}"
  button-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.sm}"
    padding: "0.45rem 0.9rem"
  button-danger-hover:
    backgroundColor: "{colors.danger-soft}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "1.1rem 1.25rem"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "0.55rem 0.75rem"
    height: "40px"
  badge-ok:
    backgroundColor: "{colors.ok-soft}"
    textColor: "{colors.ok-text}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.55rem"
  badge-warn:
    backgroundColor: "{colors.warn-soft}"
    textColor: "{colors.warn-text}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.55rem"
  badge-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.55rem"
  badge-info:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-text}"
    rounded: "{rounded.pill}"
    padding: "0.1rem 0.55rem"
  nav-link:
    backgroundColor: "{colors.nav}"
    textColor: "{colors.nav-text}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.75rem"
  nav-link-active:
    backgroundColor: "{colors.nav-2}"
    textColor: "{colors.surface}"
  fab:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.fab}"
    size: "56px"
---

# Design System: Venia (PRISM4)

## Overview

**Creative North Star: "El despacho en orden"**

La convención del software de gestión (barra lateral oscura, tarjetas blancas, acento azul) ejecutada al nivel de Holded y del panel de Stripe. El usuario eligió a propósito el estándar del sector frente a direcciones más expresivas: la herramienta no debe llamar la atención sobre sí misma, sino sobre lo urgente del despacho. Su valor está en el acabado: cifras tabulares, estados con significado, tablas con cabecera discreta y un azul que solo aparece donde hay una acción, un foco o una selección.

Tema claro únicamente. Se usa en despachos y juzgados con luz de día y delante del cliente, así que todo lo que se ve en pantalla o se imprime tiene que transmitir seriedad profesional. La densidad es media: listas respiradas con filas separadas por una línea fina, nunca cajas dentro de cajas. El móvil no es una versión recortada; tiene sus propias reglas nativas (barra superior, botón flotante, tablas que pasan a tarjetas).

Rechazo confirmado: el programa de gestión antiguo, gris, denso, burocrático, con cajas por todas partes y tablas sin jerarquía.

**Key Characteristics:**
- Barra lateral azul noche con navegación agrupada; contenido sobre fondo pizarra claro.
- Superficies blancas con borde fino, radio 12px y sombra apenas perceptible.
- Un único acento azul, reservado a acción primaria, foco y selección.
- Rojo, ámbar y verde solo con significado: vencido, hoy/pronto, pagado/hecho.
- Fuente del sistema, cifras tabulares en todo número que se compara.
- Movimiento corto (100–240 ms) con salida suave; nada se mueve sin motivo.

**Marca:**
- **Venia** (el programa): símbolo cuadrado azul noche (#0f172a, radio 16/64) con un «v» blanco que es también la marca de «hecho», y un punto azul (#60a5fa) que se repite sobre la «i» del nombre. El nombre se escribe «venia» en minúsculas, Manrope 700, con tracking −0,025 em, trazado en vectores. Sobre la barra azul noche el cuadrado pasa a pizarra (#1e293b) y el nombre a blanco. Recursos en `public/marca/`, generados por `npm run marca`.
- **PRISM4** (la empresa): logo original (azul marino #1e2146) arriba a la derecha de cada pantalla, en versión transparente: en azul marino sobre fondo claro y en blanco sobre la barra del móvil. No se redibuja ni se recolorea con otros tonos.

## Colors

Una paleta fría de pizarra y azul noche con un único acento azul y tres colores de estado que nunca se usan como decoración.

### Primary
- **Azul Acción** (primary): botón primario, foco, día seleccionado y día de hoy en la agenda, casillas marcadas, botón flotante. Es el único color de marca dentro del contenido.
- **Azul Acción Profundo** (primary-hover): hover y pulsación del botón primario; también color de los enlaces y del texto de las insignias informativas (primary-text), porque el azul base no llega al contraste de texto sobre blanco con margen.
- **Azul Bruma** (primary-soft): fondo de insignias informativas, chips de cita y círculos del historial de contactos.

### Neutral
- **Azul Noche** (nav / text): fondo de la barra lateral, de la barra superior móvil y de los avisos flotantes; también el color del texto principal. Coincide con `theme-color` (#0f172a).
- **Pizarra Noche** (nav-2): elemento activo y hover de la barra lateral, separador del usuario.
- **Niebla de Navegación** (nav-text) y **Gris Navegación** (nav-muted): texto e iconos de la barra lateral; los rótulos de grupo usan el apagado.
- **Pizarra Clara** (bg): fondo de la aplicación detrás de todas las superficies.
- **Blanco** (surface): tarjetas, secciones, tablas, campos, menú de creación.
- **Pizarra Tenue** (surface-2): cabecera de tabla, hover de fila y de botón secundario.
- **Pizarra Hundida** (surface-3): pulsación, miniaturas de documento, insignia neutra, `code`.
- **Línea** (border) y **Línea Firme** (border-strong): borde de superficies y separadores de fila; el firme delimita campos y botones secundarios.
- **Tinta Secundaria** (text-2) y **Gris Apagado** (muted): etiquetas de campo y de cifra; metadatos, fechas de lista, cabeceras de tabla.

### Estados
- **Rojo Vencido** (danger, danger-text, danger-soft): plazos vencidos, facturas vencidas, juicios en la agenda, errores, acción destructiva.
- **Ámbar Pronto** (warn, warn-text, warn-soft): lo que vence hoy o pronto, plazos en la agenda, suplidos en una factura, avisos.
- **Verde Hecho** (ok, ok-text, ok-soft): pagado, completado.

Los tonos base (danger, warn, primary) colorean puntos y marcadores; el texto siempre usa la variante `-text`, más oscura, sobre la variante `-soft`.

### Named Rules
**The One Blue Rule.** El azul primario solo marca la acción primaria, el foco y la selección. En una cabecera de página hay como mucho un botón azul; el resto son secundarios blancos.

**The Meaningful State Rule.** Rojo, ámbar y verde significan vencido, hoy/pronto y hecho/pagado. Nunca se usan para decorar, para categorizar libremente ni para dar variedad a una pantalla.

**The Light Only Rule.** No hay tema oscuro. `color-scheme: light` es una decisión de uso (luz de día, delante del cliente), no una omisión.

## Typography

**Display Font:** ninguna; la jerarquía se construye con peso y tamaño.
**Body Font:** fuente del sistema (system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif)
**Label/Mono Font:** ui-monospace, "Cascadia Mono", Consolas, monospace, solo para contenido literal tipo código (ver «Code / marcadores»).

**Character:** La fuente nativa de cada plataforma, como en Stripe: neutral, legible y rápida. La personalidad está en las cifras tabulares y en los pesos intermedios (650), no en la familia.

### Hierarchy
- **Headline** (650, 1.6rem, 1.25, -0.015em, `text-wrap: balance`): título de página, acompañado de un icono de 24px en gris apagado.
- **Figure** (650, 1.6rem, 1.2, tabular): cifras del panel. Baja a 1.3rem dentro de una sección y a 1.25rem en móvil.
- **Title** (600, 1rem, 1.4): título de sección o tarjeta, con icono de 18px apagado y contador en gris.
- **Body** (400, 15px, 1.5): texto general; tablas a 0.92rem; filas de lista con texto principal en 500.
- **Label** (600, 0.86rem, text-2): etiquetas de campo. Etiqueta de cifra en 500, 0.85rem.
- **Table head** (600, 0.78rem, +0.02em, muted): cabecera de tabla en caja normal, sin mayúsculas, al estilo Stripe.
- **Nav group** (600, 0.7rem, +0.08em, mayúsculas, nav-muted): rótulos de grupo de la barra lateral (Despacho, Economía, Herramientas). Es el único uso de mayúsculas espaciadas en la aplicación.
- **Code / marcadores** (monoespaciada, 0.88em, text-2, fondo pizarra hundida, borde de línea, radio 6px, relleno 1px 6px): solo para contenido literal, sobre todo los marcadores de las plantillas Word (`{cliente_nombre}`) en Plantillas y la mención a `.env` en Perfil. No es una voz de interfaz ni de titulares.

### Named Rules
**The Tabular Figures Rule.** Todo número que se lee en columna o se compara (cifras, importes, fechas de lista, insignias, días del calendario, totales, la factura entera) usa `font-variant-numeric: tabular-nums`.

**The Short Date Rule.** Las listas usan fechas cortas y relativas: «Hoy · 17:00», «Mañana», «21 nov», «18 nov · vencido», «24 nov · en 5 días»; el año solo aparece si no es el actual. Formularios, tablas y la factura impresa conservan dd/mm/aaaa.

## Layout

Escritorio: barra lateral fija de 248px y contenido con margen de 2rem 2.25rem 4rem, limitado a 1240px de ancho útil. La cabecera de página alinea título y subtítulo a la izquierda y acciones a la derecha. El panel apila una fila de cifras (rejilla `auto-fit` de mínimo 160px) y dos columnas independientes que apilan sus secciones sin huecos; pasan a una columna por debajo de 1100px.

Ritmo de espaciado: 1rem entre tarjetas y columnas, 1.5rem bajo la cabecera de página, 0.5rem entre botones. Formularios a dos columnas (1rem 1.25rem de separación), una en móvil. Las fichas usan una rejilla `auto-fill` de 210px.

Móvil (≤900px): la barra lateral se convierte en cajón deslizante con fondo velado, aparece la barra superior azul noche con menú, y un botón flotante abre el menú de creación (o crea directamente en los listados). Las cifras pasan a 2×2 (≤640px). Las tablas pasan a tarjetas apiladas con la etiqueta de cada dato a la izquierda (≤720px). La barra de acciones del formulario se vuelve fija abajo con botones a todo el ancho de 46px.

Reglas nativas de móvil: sin resaltado de toque, `touch-action: manipulation`, sin selección accidental en controles, hover solo con `(hover: hover) and (pointer: fine)`, campos a 16px con puntero grueso, márgenes de `safe-area-inset`, `100dvh` y `overscroll-behavior` controlado.

## Elevation & Depth

Sistema plano con una sombra ambiental mínima. La profundidad la dan el contraste blanco sobre pizarra y el borde fino; la sombra solo asienta la superficie. Las sombras grandes se reservan a lo que flota sobre el contenido.

### Shadow Vocabulary
- **Asiento** (`box-shadow: 0 1px 3px rgba(15, 23, 42, .07), 0 1px 2px rgba(15, 23, 42, .04)`): tarjetas, secciones, cifras, tablas, factura en pantalla; también el hover de la tarjeta de documento.
- **Flotante** (`box-shadow: 0 10px 30px rgba(15, 23, 42, .16), 0 2px 6px rgba(15, 23, 42, .06)`): cajón de navegación móvil abierto, menú de creación, avisos flotantes.
- **Botón** (`box-shadow: 0 1px 2px rgba(15, 23, 42, .05)`; primario `0 1px 2px rgba(37, 99, 235, .25)`): relieve mínimo de los botones.
- **Botón flotante** (`box-shadow: 0 6px 18px rgba(37, 99, 235, .35), 0 2px 4px rgba(15, 23, 42, .12)`).

### Named Rules
**The No Nested Cards Rule.** Dentro de una sección no hay tarjetas: las cifras se vuelven una fila plana sin borde ni sombra y las listas se separan con líneas, no con cajas.

## Shapes

Esquinas suavemente redondeadas en dos niveles: 12px para superficies (tarjetas, secciones, tablas, menú, factura) y 8px para controles y elementos interiores (botones, campos, enlaces de navegación, filas con hover, días del calendario, avisos). Píldora completa (999px) para insignias, puntos de estado, avatar y círculos del historial. El botón flotante usa 16px. Los bordes son siempre de 1px; el doble de grosor solo aparece en la factura impresa, donde una línea de 2px en azul noche separa cabecera y total.

## Components

### Buttons
Discretos y firmes, con una respuesta física al pulsar.
- **Shape:** esquinas de 8px, alto mínimo 38px (32px pequeño, 52px grande, 34px cuadrado de icono).
- **Primary:** fondo azul acción, texto blanco, 600 a 0.9rem, icono de 16px a la izquierda. Hover y pulsación al azul profundo.
- **Secondary:** fondo blanco, borde firme, texto tinta; hover a pizarra tenue con borde #94a3b8.
- **Danger:** secundario con texto rojo; hover en rojo suave con borde #fca5a5.
- **Pulsación:** `scale(.97)` en 100ms; deshabilitado al 55% de opacidad.

### Chips
- **Insignias de estado:** píldora 0.78rem 600 tabular, fondo `-soft` y texto `-text` del estado (ok, warn, danger, info) o neutra en pizarra.
- **Chips de agenda:** radio 5px, 0.72rem 600; cita en azul, juicio en rojo, plazo en ámbar; hecho tachado al 55%. En móvil se sustituyen por puntos de 6px.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** blanco sobre pizarra clara.
- **Shadow Strategy:** sombra de asiento (ver Elevation & Depth).
- **Border:** 1px de línea (#e2e8f0).
- **Internal Padding:** 1.1rem 1.25rem; cifras 1rem 1.15rem.
- **Cabecera de sección:** título con icono apagado y contador, enlace «ver todo» a la derecha en 0.85rem.

### Inputs / Fields
- **Style:** fondo blanco, borde firme de 1px, radio 8px, alto mínimo 40px, 15px (16px con puntero grueso). Selector con chevron Lucide propio.
- **Focus:** borde azul y anillo de 3px `rgba(37, 99, 235, .35)`; el foco de teclado general es un contorno de 3px del mismo color con 2px de separación.
- **Error / Disabled:** errores en bloque rojo suave con borde #fecaca; avisos en ámbar con borde #fde68a; notas en azul bruma con borde #bfdbfe.

### Navigation
- **Barra lateral** azul noche de 248px: marca arriba, enlaces de 0.92rem 500 con icono de 18px en gris navegación, agrupados bajo rótulos en mayúsculas; usuario con avatar de iniciales al pie. Activo y hover en pizarra noche con texto blanco; el icono activo pasa a #60a5fa (hover #93c5fd).
- **Móvil:** barra superior azul noche fija con botón de menú de 40px; el cajón entra en 240ms con fondo `rgba(15, 23, 42, .45)`.

### Tablas
Cabecera discreta en pizarra tenue (0.78rem 600, caja normal), filas de 0.75rem 1rem separadas por línea, primera columna en 500, importes alineados a la derecha y tabulares, hover de fila en pizarra tenue. En móvil cada fila es una tarjeta.

### Listas del panel
Filas en rejilla de tres columnas (fecha de 7.75rem, texto con subtítulo, acción). La fecha toma el color del estado: rojo y 600 si vencido, ámbar si hoy o pronto; lo hecho se tacha.

### Signature: marcar un plazo como hecho
Desde el panel, la fila sale con un desplazamiento de 12px y fundido en 200ms mientras su altura se cierra en 220ms; el contador de vencidos se actualiza y aparece un aviso flotante. Con movimiento reducido, el cambio es inmediato.

### Botón flotante y menú de creación (móvil)
Cuadrado de 56px con radio 16px en azul acción; el icono «+» gira 45° al abrir. El menú sale desde la esquina inferior derecha con `scale(.94)` y 6px de desplazamiento en 160ms.

### Factura imprimible
Documento blanco de hasta 820px, 14px tabular, título «FACTURA» espaciado a +0.12em alineado a la derecha, bloque de cliente en pizarra tenue, líneas con cabecera subrayada en 2px azul noche y total remarcado igual. Marca de agua roja girada para facturas anuladas. Al imprimir desaparecen navegación, avisos y bordes; márgenes de 14mm.

### Iconos
Lucide en SVG en línea, 18px, trazo 2, `currentColor` (16px en botones, 24px en título de página, 28px a trazo 1.5 en miniaturas de documento). Sin emoji.

## Do's and Don'ts

### Do:
- **Do** reservar el azul #2563eb a la acción primaria, el foco y la selección.
- **Do** usar cifras tabulares en todo número que se compara o se alinea.
- **Do** mostrar fechas cortas y relativas en las listas («Hoy · 17:00», «18 nov · vencido») y dd/mm/aaaa en formularios, tablas y factura.
- **Do** mantener el movimiento entre 100 y 240 ms con `cubic-bezier(.23, 1, .32, 1)`, y anularlo con `prefers-reduced-motion`.
- **Do** limitar el hover a `(hover: hover) and (pointer: fine)` y dar a cada control una pulsación (`scale(.97)` o `.94`).
- **Do** separar las filas de una lista con una línea de 1px, no con cajas.
- **Do** convertir tablas en tarjetas apiladas por debajo de 720px.

### Don't:
- **Don't** parecer un programa de gestión antiguo: gris, denso, cajas por todas partes, tablas sin jerarquía.
- **Don't** usar rojo, ámbar o verde sin el significado de vencido, pronto u hecho.
- **Don't** anidar tarjetas dentro de secciones.
- **Don't** usar emoji ni iconos que no sean Lucide en SVG.
- **Don't** poner cabeceras de tabla en mayúsculas espaciadas; las mayúsculas espaciadas son solo para los rótulos de grupo de la navegación y la factura impresa.
- **Don't** añadir un tema oscuro.
