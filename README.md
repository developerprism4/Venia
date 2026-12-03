# Venia

**Venia**, de PRISM4, es la gestión del despacho para abogados particulares: clientes, asuntos, citas, juicios y vistas, plazos procesales, documentación de cada cliente, plantillas Word, historial de contactos, gastos, provisiones de fondos, facturas, avisos por email y calendario de Outlook o Google.

El nombre viene de «con la venia, señoría». Los logos se generan con `npm run marca` (`scripts/generar-marca.js`) en `public/marca/`. El original de PRISM4 está en `marca/prism4-original.png`.

Cada abogado tiene su propia cuenta y solo ve sus datos. Se usa desde el navegador del ordenador y del móvil, y en el móvil se puede añadir a la pantalla de inicio como una app.

## Puesta en marcha

Requiere **Node.js 22.13 o superior** (probado con Node 24).

```bash
npm install
npm start
```

Al arrancar, la consola muestra dos direcciones:

```
En este ordenador:            http://localhost:3000
Desde el móvil (misma WiFi):  http://192.168.x.x:3000
```

La primera vez, crea tu cuenta en «Crear cuenta» y rellena los datos del despacho en **Perfil y avisos**. Esos datos salen en las facturas y en las plantillas.

### Usarlo desde el móvil

1. El móvil y el ordenador tienen que estar en la **misma WiFi**.
2. Abre en el móvil la dirección `http://192.168.x.x:3000` que muestra la consola.
3. Si no carga, es el Firewall de Windows. La primera vez que arranca, Windows pregunta si permites el acceso a Node.js: acepta para **redes privadas**. Si no te lo preguntó, abre PowerShell **como administrador** y ejecuta:
   ```powershell
   New-NetFirewallRule -DisplayName "Venia" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
4. Para tenerlo como app: en Chrome (Android), menú ⋮ → «Añadir a pantalla de inicio»; en Safari (iPhone), Compartir → «Añadir a pantalla de inicio».

Mientras esté en local, Venia solo funciona con el ordenador encendido y `npm start` en marcha.

## Configuración (.env)

Copia `.env.example` como `.env` y ajústalo. Lo más importante:

| Variable | Para qué sirve |
|---|---|
| `PORT` | Puerto (3000 por defecto) |
| `REGISTRO_ABIERTO` | Ponlo en `false` cuando ya estén creadas las cuentas |
| `ZONA_HORARIA` | Zona del despacho (`Europe/Madrid` por defecto; Canarias: `Atlantic/Canary`). Se usa siempre, aunque el reloj de Windows tenga desactivado el horario de verano |
| `SMTP_*` | Servidor de correo para los avisos (ver abajo) |
| `MAX_SUBIDA_MB` | Tamaño máximo por archivo (25 MB) |

### Avisos por email

Con Gmail: activa la verificación en dos pasos, crea una **contraseña de aplicación** y ponla en `.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=tucuenta@gmail.com
SMTP_PASS=la-contraseña-de-aplicacion
```

Reinicia Venia. En **Perfil y avisos**, activa el resumen diario, elige la hora y pulsa «Enviar aviso de prueba».

## Qué incluye

- **Panel de inicio:** plazos vencidos o próximos (se marcan como hechos con un clic), juicios, citas, documentos que caducan, facturas vencidas, lo pendiente de cobro y lo facturado en el año.
- **Agenda mensual:** citas, juicios y plazos en colores. En el móvil cada día muestra puntos.
- **Calendario de Outlook o Google (solo lectura):** si no hay ninguno conectado, la agenda muestra «Conectar tu calendario»; al pulsarlo se elige Outlook / Microsoft 365 o Google Calendar y aparecen los pasos de cada uno (también en Perfil). Outlook: Configuración → Calendario → Calendarios compartidos → Publicar un calendario → vínculo ICS. Google: Configuración → tu calendario → Integrar el calendario → Dirección secreta en formato iCal. Sus citas salen en verde azulado en la agenda y en el panel, se actualizan cada 15 minutos y con el botón «Sincronizar» de la agenda; se siguen creando y editando en su calendario. Se entienden las citas periódicas, sus excepciones y las zonas horarias (también las de Windows). En cuentas de empresa, el administrador puede tener desactivada la opción de publicar o la dirección secreta.
- **Emails a clientes desde el correo del abogado:** cada abogado conecta su correo en Configuración → Correo (Gmail, IONOS, iCloud, Yahoo, Zoho u otro servidor con contraseña de aplicación; Outlook y Microsoft 365 con «Conectar con Microsoft», que necesita `MS_CLIENT_ID` y `MS_CLIENT_SECRET`). Desde la ficha del cliente se le envía un email con los documentos que se elijan; desde la factura, la factura en PDF; y las facturas vencidas se reclaman con «Reclamar pago» o con recordatorios automáticos (Configuración → Recordatorios de pago). Todo queda en el historial de contactos.
- **Pedir documentos al cliente:** desde su ficha se crea un enlace (caduca, se puede anular, como mucho 30 archivos) que se manda por email o WhatsApp. El cliente sube fotos o archivos sin cuenta en `/subir.html` y entran directamente en su documentación; el abogado recibe un aviso por email.
- **Tutorial:** recorrido de bienvenida la primera vez que se entra; se repite desde Configuración → «Ver el tutorial».
- **Calculadora de plazos procesales** (Plazos → «Calcular plazo» y en el formulario de cada plazo): días hábiles, naturales, meses o años desde la notificación, descontando fines de semana, 24 y 31 de diciembre, agosto (opcional) y los festivos del despacho; indica hasta cuándo se puede presentar (15:00 del día hábil siguiente). La lógica está en `public/plazos.js`.
- **Buscador global** (arriba, Ctrl+K o «/»): clientes, asuntos, documentos, facturas, agenda, gastos y horas a la vez, sin tildes ni mayúsculas.
- **Avisos en la app** (campana): cuando un cliente sube documentos o firma, y los recordatorios de pago enviados o fallidos.
- **Control de horas:** módulo «Horas» por asunto (a mano o con el cronómetro de la ficha del asunto, que redondea a tramos de 6 minutos), con tarifa por hora del despacho o propia; «Añadir horas pendientes» las pasa a la factura.
- **Firma electrónica simple con pruebas:** «Pedir firma» en la ficha de un PDF o Word. Quien firma lee el documento en `/firmar.html`, confirma su email con un código y firma con el dedo; el PDF firmado (sello en cada página y hoja de pruebas con huella SHA-256, email verificado, fecha, IP y navegador) se guarda en la documentación del cliente.
- **Verificación en dos pasos** (Configuración): código de una app de autenticación al entrar, con códigos de recuperación.
- **Exportar mis datos** (Configuración): un ZIP con todos los datos (JSON y CSV para Excel), los documentos y las plantillas.
- **Cierre de sesión por inactividad** (Configuración, 30 minutos por defecto): el servidor invalida la sesión sin uso (las consultas automáticas con la cabecera `X-Venia-Fondo` no cuentan como actividad) y la app avisa un minuto antes.
- **Funciones** (Configuración → Apartados visibles): cada función nueva (buscador, avisos, primeros pasos, calculadora, cronómetro, emails, pedir documentos, firma, sombrear, imágenes a PDF, PDF ↔ Word) se puede quitar; el tutorial solo enseña lo que está visible.
- **Clientes y asuntos:** la ficha del cliente tiene dos vistas. «Vista general» reúne todo lo del cliente; «Por asuntos» muestra cada asunto en un bloque desplegable con sus documentos, resumen económico, plazos, juicios, citas, contactos, facturas, gastos y provisiones, más un grupo «Sin asunto». Los asuntos se numeran solos (`EXP-2026-001`). El DNI/NIF sale en la cabecera; si falta, hay un aviso para rellenarlo al momento y se comprueba la letra de los DNI y NIE.
- **Borrar un cliente con todo:** si tiene datos, un diálogo enseña lo que se borrará (asuntos, documentos y sus archivos, citas, plazos…) y permite borrarlo todo de una vez. Si tiene facturas emitidas, pagadas o anuladas no se puede borrar, porque hay que conservarlas.
- **Documentación por cliente y por asunto:** subir archivos o **hacer una foto con el móvil** (se reduce antes de subirla), con categorías (DNI, poder, contrato…), asunto opcional, fecha de caducidad y aviso. Se pueden previsualizar imágenes y PDF. Si el documento ya está en OneDrive, Google Drive, Dropbox…, se puede **añadir su enlace** en lugar del archivo: sale como un documento más y se abre en otra pestaña.
- **Plantillas Word:** tres de serie (hoja de encargo, consentimiento RGPD, designación de letrado) y las tuyas propias con marcadores como `{cliente_nombre}`. El documento generado se guarda en la documentación del cliente.
- **Historial de contactos:** llamadas, emails, reuniones…, en una línea de tiempo dentro de la ficha del cliente.
- **Gastos y provisiones de fondos:** saldo de provisión por expediente. Los gastos se añaden a la factura como suplidos.
- **Facturas:**
  - IVA, retención de IRPF, suplidos sin IVA y provisión aplicada.
  - Numeración correlativa por año (`2026/0001`), que se asigna al emitirla.
  - Una vez emitida, la factura no se puede modificar ni borrar, solo anular.
  - Se imprime o se guarda como PDF desde el navegador.

> Las plantillas de serie son **modelos orientativos**. Revísalas y adáptalas a tu práctica antes de usarlas con clientes.

## Datos y copias de seguridad

Todo se guarda en **Supabase** (proyecto en Frankfurt, dentro de la UE):

- **Datos** (usuarios, clientes, asuntos, facturas…): base de datos Postgres, en el esquema propio `venia`. No está en `public`, así que la API REST automática de Supabase no da acceso a ellos; solo entra el servidor de Venia.
- **Archivos** (documentos, plantillas propias y documentos generados): Supabase Storage, bucket privado `venia`. Solo se descargan a través de Venia, que comprueba el propietario.
- Las claves van en el archivo **`.env`** (`SUPABASE_DB_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`; ver `.env.example`). Ese archivo es secreto: no se sube a ningún repositorio.
- Al arrancar, Venia crea las tablas y el bucket si no existen y añade las columnas nuevas sin perder datos.
- **Copias de seguridad:** el plan gratuito de Supabase no guarda copias diarias descargables; con el plan Pro sí (y restauración a un momento concreto). Para una copia manual: `pg_dump` con la cadena de conexión y descargar el bucket desde el panel.
- Sin `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` los archivos se guardan en `data/uploads` del ordenador (la base de datos siempre es Postgres).

## Publicación en internet (VPS)

Venia está publicada en **https://venia.erp.prism4.io**, en el VPS de PRISM4 (72.62.178.147, Ubuntu):

- Es el servicio **`venia`** del proyecto **`prism4-venia`** de **Easypanel** (`http://72.62.178.147:3000`): ahí se ve su estado, los registros y se puede reiniciar.
- La imagen se construye en el VPS con el `Dockerfile` del proyecto y se guarda en un almacén de imágenes privado (`registro-local`, solo accesible desde el propio VPS en `127.0.0.1:5000`), de donde la toma Easypanel.
- Escucha en el puerto 3001, pero ese puerto está **cerrado a internet** (regla de cortafuegos `venia-cortafuegos.service`): solo se entra por Nginx con HTTPS (`/etc/nginx/sites-available/venia.erp.prism4.io`, certificado de Let's Encrypt que Certbot renueva solo).
- Las claves de Supabase están en las variables del servicio en Easypanel y en `/opt/venia/.env` (solo root).
- **Publicar una versión nueva:** desde la carpeta del proyecto, en Git Bash: `bash scripts/desplegar.sh` (unos 30 s, con un corte de pocos segundos). Los datos no se tocan: están en Supabase.
- **Altas:** el primer usuario es el administrador; el resto entra con invitación (menú del usuario → Usuarios e invitaciones).
- **Acceso de soporte:** un administrador puede pedir entrar en la cuenta de un abogado (Usuarios e invitaciones → Pedir acceso, con un motivo). El abogado recibe un email y un aviso en Venia, y decide si lo aprueba y durante cuánto tiempo (30 min, 1 h, 4 h o 24 h). Mientras dura, el administrador usa «Entrar» y ve Venia como ese abogado, con una barra ámbar fija abajo y «Volver a mi cuenta». No puede cambiar la contraseña ni cerrar sesiones del abogado. Todo lo que crea, cambia o borra queda en el historial del abogado (menú del usuario → Acceso de soporte), que puede terminarlo cuando quiera. Al terminar le llega un resumen por email.
- **Contraseña olvidada:** «¿Has olvidado tu contraseña?» en la entrada envía un enlace por email (necesita SMTP configurado). Sin correo, un administrador puede generar el enlace en Usuarios e invitaciones.
- **Web de presentación:** **https://venia.prism4.io** (carpeta `web/`, página estática con capturas de la app hechas con datos inventados). La sirve el Nginx del VPS desde `/var/www/venia-web`. Para publicar cambios: `bash scripts/publicar-web.sh` (la primera vez con el DNS ya creado, activa también el HTTPS).
- El VPS caduca el **25/12/2026**: si no se renueva, Venia deja de estar disponible (los datos siguen en Supabase).

## Estructura

```
server/
  schema.js      Definición de todas las entidades y campos (punto de partida para añadir campos)
  db.js          Postgres (Supabase): consultas, transacciones y migración automática de columnas
  almacen.js     Archivos en Supabase Storage (bucket privado)
  crud.js        API genérica, validación, numeración y reglas de facturas
  auth.js        Cuentas, sesiones y perfil
  documentos.js  Subida y descarga protegida de archivos, y documentos que son un enlace
  admin.js       Usuarios e invitaciones (solo administradores)
  soporte.js     Acceso de soporte con aprobación del abogado y registro de cambios
  plantillas.js  Plantillas Word con docxtemplater
  avisos.js      Resumen diario por email
  index.js       Arranque del servidor
public/          Interfaz web (sin paso de build)
plantillas/      Plantillas Word de serie (se regeneran con `npm run plantillas`)
```

Para **añadir un campo**, añade una línea en `server/schema.js` y reinicia. La columna se crea sola y el campo aparece en formularios y fichas.

## Próximos pasos previstos

- **Publicarlo en internet** (VPS o hosting de Node con HTTPS y copias automáticas), para usarlo fuera de casa y que los avisos no dependan del PC.
- **Verifactu:** la normativa de facturación de la AEAT (huella encadenada, QR y envío) será obligatoria para autónomos en 2027. Hay que adaptarla antes de esa fecha.
