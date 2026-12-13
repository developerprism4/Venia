// Definición única de las entidades del ERP.
// El servidor la usa para crear tablas y validar; el cliente la descarga
// (GET /api/schema) para pintar listados, fichas y formularios.
//
// Tipos de campo: text, textarea, email, tel, select, date, datetime,
// number, money, checkbox, ref (enlace a otra entidad) y lines (conceptos de factura).
// Opciones: required, default ('@today' / '@now' / valor), computed (lo calcula
// el servidor), readonly (no editable desde el formulario), help, placeholder.

export const ENTITIES = {
  clientes: {
    label: 'Clientes',
    singular: 'Cliente',
    icon: 'users',
    display: 'nombre',
    order: 'nombre COLLATE NOCASE',
    list: ['nombre', 'tipo', 'nif', 'telefono', 'email', 'activo'],
    related: ['documentos', 'expedientes', 'contactos', 'citas', 'notas_informativas', 'facturas', 'pagos', 'provisiones', 'gastos', 'horas'],
    fields: [
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['Particular', 'Empresa'], default: 'Particular' },
      { name: 'nombre', label: 'Nombre / Razón social', type: 'text', required: true },
      // Los inactivos no salen en la lista de clientes por defecto (se ven filtrando la columna «Activo»)
      { name: 'activo', label: 'Activo', type: 'checkbox', default: true, help: 'Si lo desmarcas, deja de salir en la lista de clientes. No se borra nada.' },
      { name: 'nif', label: 'DNI / NIE / CIF', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'telefono', label: 'Teléfono', type: 'tel' },
      { name: 'direccion', label: 'Dirección', type: 'text' },
      { name: 'sin_recordatorios', label: 'No enviarle recordatorios de pago automáticos', type: 'checkbox', help: 'Aunque tengas activados los recordatorios, a este cliente no se le mandan solos. Puedes reclamarle a mano.' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  // Internamente la tabla se llama «expedientes»; en la interfaz son «Asuntos».
  expedientes: {
    label: 'Asuntos',
    singular: 'Asunto',
    icon: 'folder-open',
    display: 'titulo',
    displayPrefix: 'numero',
    order: 'fecha_apertura DESC, id DESC',
    list: ['numero', 'titulo', 'cliente_id', 'materia', 'estado'],
    filter: 'estado',
    related: ['documentos', 'juicios', 'plazos', 'citas', 'horas', 'gastos', 'provisiones', 'notas_informativas', 'facturas', 'pagos', 'contactos'],
    fields: [
      { name: 'numero', label: 'Nº de asunto', type: 'text', placeholder: 'Se genera automáticamente' },
      { name: 'titulo', label: 'Título', type: 'text', required: true, placeholder: 'Reclamación de cantidad, divorcio…' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', help: 'Opcional: puede haber asuntos sin cliente' },
      { name: 'materia', label: 'Materia', type: 'select', options: ['Civil', 'Penal', 'Laboral', 'Familia', 'Administrativo', 'Mercantil', 'Extranjería', 'Otra'] },
      { name: 'estado', label: 'Estado', type: 'select', options: ['Abierto', 'En trámite', 'Pendiente de sentencia', 'Recurrido', 'Cerrado', 'Archivado'], default: 'Abierto' },
      { name: 'juzgado', label: 'Juzgado / Tribunal', type: 'text' },
      { name: 'num_procedimiento', label: 'Nº procedimiento', type: 'text' },
      { name: 'parte_contraria', label: 'Parte contraria', type: 'text' },
      { name: 'letrado_contrario', label: 'Letrado contrario', type: 'text' },
      { name: 'fecha_apertura', label: 'Fecha de apertura', type: 'date', default: '@today' },
      { name: 'honorarios', label: 'Honorarios pactados', type: 'money' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
    extraColumns: [
      // Pasos de la barra de estado marcados a mano (JSON: {provision, nota, minuta, cobrado})
      { name: 'pasos', type: 'text' },
      // De antes de «pasos»: la nota informativa marcada a mano
      { name: 'nota_entregada', type: 'checkbox' },
    ],
  },

  citas: {
    label: 'Citas',
    singular: 'Cita',
    icon: 'calendar-clock',
    display: 'titulo',
    order: 'fecha DESC',
    list: ['fecha', 'titulo', 'cliente_id', 'lugar'],
    fields: [
      { name: 'titulo', label: 'Motivo', type: 'text', required: true },
      { name: 'fecha', label: 'Fecha y hora', type: 'datetime', required: true },
      { name: 'duracion', label: 'Duración (min)', type: 'number', default: 60 },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'lugar', label: 'Lugar', type: 'text', placeholder: 'Despacho, videollamada…' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  juicios: {
    label: 'Juicios y vistas',
    singular: 'Señalamiento',
    icon: 'scale',
    display: 'tipo',
    displayDate: 'fecha',
    order: 'fecha DESC',
    list: ['fecha', 'tipo', 'expediente_id', 'juzgado'],
    fields: [
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['Juicio', 'Vista', 'Audiencia previa', 'Comparecencia', 'Declaración', 'Conciliación', 'Otro'], default: 'Juicio' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes', required: true },
      { name: 'fecha', label: 'Fecha y hora', type: 'datetime', required: true },
      { name: 'juzgado', label: 'Juzgado', type: 'text' },
      { name: 'sala', label: 'Sala', type: 'text' },
      { name: 'notas', label: 'Preparación / notas', type: 'textarea' },
      { name: 'resultado', label: 'Resultado', type: 'textarea' },
    ],
  },

  plazos: {
    label: 'Plazos',
    singular: 'Plazo',
    icon: 'hourglass',
    display: 'descripcion',
    order: 'completado ASC, fecha ASC',
    list: ['fecha', 'descripcion', 'expediente_id', 'completado'],
    fields: [
      { name: 'descripcion', label: 'Descripción', type: 'text', required: true, placeholder: 'Contestación a la demanda, recurso…' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'fecha', label: 'Vence el', type: 'date', required: true },
      { name: 'completado', label: 'Completado', type: 'checkbox' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  documentos: {
    label: 'Documentos',
    singular: 'Documento',
    icon: 'paperclip',
    display: 'nombre',
    order: 'created_at DESC, id DESC',
    list: ['nombre', 'categoria', 'cliente_id', 'fecha', 'caducidad'],
    filter: 'categoria',
    upload: true, // se crean con subida de archivo (POST multipart), no con el formulario genérico
    fields: [
      { name: 'nombre', label: 'Nombre', type: 'text', required: true },
      { name: 'categoria', label: 'Categoría', type: 'select', options: ['DNI/NIE', 'Pasaporte', 'Poder notarial', 'Contrato', 'Hoja de encargo', 'Consentimiento RGPD', 'Escrito', 'Sentencia / Resolución', 'Justificante', 'Correspondencia', 'Minuta', 'Provisión de fondos', 'Nota informativa', 'Otro'], default: 'Otro' },
      // El cliente es obligatorio salvo en el justificante de un gasto que no tiene cliente
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true, requiredUnless: 'gasto_id' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes', help: 'Opcional: déjalo vacío si el documento es general del cliente (DNI, poder…)' },
      // Justificante de un gasto (ticket, factura del procurador…). Se borra con el gasto («cascade»).
      { name: 'gasto_id', label: 'Gasto', type: 'ref', ref: 'gastos', cascade: true, help: 'Si es el justificante de un gasto (ticket, factura…)' },
      { name: 'fecha', label: 'Fecha del documento', type: 'date', default: '@today' },
      { name: 'caducidad', label: 'Caduca el', type: 'date', help: 'Se avisará en el panel y por email antes de que caduque' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
      // Documento guardado fuera (OneDrive, Google Drive, Dropbox…): en vez de archivo, un enlace
      { name: 'url', label: 'Enlace', type: 'text', soloEnlace: true, placeholder: 'https://…', help: 'Dirección del documento en OneDrive, Google Drive, Dropbox…' },
    ],
    // Columnas internas del archivo (no se editan desde formularios)
    extraColumns: [
      { name: 'archivo', type: 'text' },
      { name: 'nombre_original', type: 'text' },
      { name: 'mime', type: 'text' },
      { name: 'tamano', type: 'number' },
      // Sombreado reversible: archivo sin tapar y lista de fragmentos tapados (JSON)
      { name: 'archivo_original', type: 'text' },
      { name: 'tapado', type: 'text' },
    ],
  },

  contactos: {
    label: 'Historial de contactos',
    singular: 'Contacto',
    icon: 'messages-square',
    display: 'tipo',
    displayDate: 'fecha',
    order: 'fecha DESC',
    list: ['fecha', 'tipo', 'sentido', 'cliente_id', 'resumen'],
    filter: 'tipo',
    fields: [
      { name: 'fecha', label: 'Fecha y hora', type: 'datetime', required: true, default: '@now' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['Llamada', 'Email', 'Reunión', 'WhatsApp', 'Videollamada', 'Carta', 'Otro'], default: 'Llamada' },
      { name: 'sentido', label: 'Sentido', type: 'select', options: ['Saliente', 'Entrante'], default: 'Saliente' },
      { name: 'resumen', label: 'Resumen', type: 'textarea', required: true },
    ],
  },

  gastos: {
    label: 'Gastos',
    singular: 'Gasto',
    icon: 'banknote',
    display: 'concepto',
    order: 'fecha DESC, id DESC',
    list: ['fecha', 'concepto', 'tipo', 'expediente_id', 'importe', 'factura_id'],
    filter: 'tipo',
    // Justificantes (fotos y archivos): documentos con gasto_id
    related: ['documentos'],
    fields: [
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'concepto', label: 'Concepto', type: 'text', required: true },
      { name: 'tipo', label: 'Tipo', type: 'select', options: ['Tasa judicial', 'Procurador', 'Notaría', 'Registro', 'Perito', 'Desplazamiento', 'Mensajería', 'Otro'], default: 'Otro' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes' },
      { name: 'importe', label: 'Importe', type: 'money', required: true },
      { name: 'repercutible', label: 'Se repercute al cliente (suplido)', type: 'checkbox', default: 1 },
      { name: 'factura_id', label: 'Facturado en', type: 'ref', ref: 'facturas', readonly: true },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  // Control de horas por asunto (a mano o con el cronómetro); se pueden pasar a una factura
  horas: {
    label: 'Horas',
    singular: 'Registro de horas',
    icon: 'timer',
    display: 'descripcion',
    displayDate: 'fecha',
    order: 'fecha DESC, id DESC',
    list: ['fecha', 'descripcion', 'expediente_id', 'horas', 'importe', 'factura_id'],
    fields: [
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes', required: true },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes' },
      { name: 'descripcion', label: 'Trabajo realizado', type: 'text', required: true, placeholder: 'Redacción de la demanda, reunión con el cliente…' },
      { name: 'horas', label: 'Horas', type: 'number', required: true, help: 'En horas y decimales: 1,5 es una hora y media; 0,25, un cuarto de hora' },
      { name: 'tarifa', label: 'Tarifa por hora', type: 'money', help: 'Si la dejas vacía se usa la de Configuración → Datos del despacho' },
      { name: 'importe', label: 'Importe', type: 'money', computed: true },
      { name: 'facturable', label: 'Se factura al cliente', type: 'checkbox', default: 1 },
      { name: 'factura_id', label: 'Facturado en', type: 'ref', ref: 'facturas', readonly: true },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  provisiones: {
    label: 'Provisiones de fondos',
    singular: 'Provisión',
    icon: 'piggy-bank',
    display: 'importe',
    displayDate: 'fecha',
    order: 'fecha DESC, id DESC',
    list: ['fecha', 'cliente_id', 'expediente_id', 'importe', 'estado', 'forma_pago'],
    filter: 'estado',
    fields: [
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'importe', label: 'Importe', type: 'money', required: true },
      // «Solicitada»: pedida al cliente (la carta de provisión de fondos) y aún sin cobrar; solo cuentan las recibidas
      { name: 'estado', label: 'Estado', type: 'select', options: ['Recibida', 'Solicitada'], default: 'Recibida', help: 'Solicitada: se la has pedido al cliente y todavía no la ha pagado. Solo las recibidas cuentan como cobradas.' },
      { name: 'forma_pago', label: 'Forma de pago', type: 'select', options: ['Transferencia', 'Efectivo', 'Tarjeta', 'Bizum', 'Otro'], default: 'Transferencia' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  // Notas informativas de honorarios: las crea la plantilla al generarla (o se apuntan a mano)
  notas_informativas: {
    label: 'Notas informativas',
    singular: 'Nota informativa',
    icon: 'file-text',
    display: 'total',
    displayDate: 'fecha',
    order: 'fecha DESC, id DESC',
    list: ['fecha', 'cliente_id', 'expediente_id', 'honorarios', 'total'],
    fields: [
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'honorarios', label: 'Honorarios (sin IVA)', type: 'money' },
      { name: 'total', label: 'Total con IVA', type: 'money' },
      { name: 'documento_id', label: 'Documento', type: 'ref', ref: 'documentos', readonly: true },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },

  facturas: {
    label: 'Minutas',
    singular: 'Minuta',
    icon: 'receipt',
    display: 'numero',
    order: 'fecha DESC, id DESC',
    list: ['numero', 'fecha', 'cliente_id', 'total', 'estado'],
    filter: 'estado',
    related: ['pagos', 'gastos', 'horas'],
    fields: [
      { name: 'numero', label: 'Nº minuta', type: 'text', placeholder: 'Se asigna al emitirla' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'vencimiento', label: 'Vencimiento', type: 'date' },
      { name: 'estado', label: 'Estado', type: 'select', options: ['Borrador', 'Emitida', 'Pagada', 'Anulada'], default: 'Borrador' },
      { name: 'lineas', label: 'Conceptos', type: 'lines' },
      { name: 'iva', label: 'IVA %', type: 'number', default: 21 },
      { name: 'irpf', label: 'Retención IRPF %', type: 'number', default: 0, help: 'Normalmente 15% (7% los primeros años) si el cliente es empresa o profesional' },
      { name: 'provision_aplicada', label: 'Provisión de fondos aplicada', type: 'money', help: 'Se descuenta del total a pagar' },
      { name: 'base', label: 'Base imponible', type: 'money', computed: true },
      { name: 'cuota_iva', label: 'Cuota IVA', type: 'money', computed: true },
      { name: 'cuota_irpf', label: 'Retención IRPF', type: 'money', computed: true },
      { name: 'suplidos', label: 'Suplidos', type: 'money', computed: true },
      { name: 'total', label: 'Total minuta', type: 'money', computed: true },
      { name: 'a_pagar', label: 'Total a pagar', type: 'money', computed: true },
      { name: 'notas', label: 'Notas en la minuta', type: 'textarea' },
    ],
    // Envíos por email: última vez que se envió, a quién, y recordatorios de pago mandados
    extraColumns: [
      { name: 'enviada', type: 'text' },
      { name: 'enviada_a', type: 'text' },
      { name: 'recordatorios', type: 'number' },
      { name: 'recordatorio_ultimo', type: 'text' },
    ],
  },

  // Pagos que hace el cliente (en efectivo, por transferencia…), de una factura o a cuenta
  pagos: {
    label: 'Pagos',
    singular: 'Pago',
    icon: 'wallet',
    display: 'importe',
    displayDate: 'fecha',
    order: 'fecha DESC, id DESC',
    list: ['fecha', 'cliente_id', 'expediente_id', 'factura_id', 'importe', 'forma_pago'],
    filter: 'forma_pago',
    fields: [
      { name: 'fecha', label: 'Fecha', type: 'date', required: true, default: '@today' },
      { name: 'cliente_id', label: 'Cliente', type: 'ref', ref: 'clientes', required: true },
      { name: 'expediente_id', label: 'Asunto', type: 'ref', ref: 'expedientes' },
      { name: 'factura_id', label: 'Minuta', type: 'ref', ref: 'facturas', help: 'Si es el pago de una minuta. Pagada entera, la minuta pasa a «Pagada».' },
      { name: 'importe', label: 'Importe', type: 'money', required: true },
      { name: 'forma_pago', label: 'Forma de pago', type: 'select', options: ['Efectivo', 'Transferencia', 'Tarjeta', 'Bizum', 'Otro'], default: 'Efectivo' },
      { name: 'notas', label: 'Notas', type: 'textarea' },
    ],
  },
};

// Datos del despacho (cabecera de facturas y plantillas).
// Datos de registro que tienen todos los registros. No están en los formularios: se pueden añadir como columnas
// de los listados y salen al pie de cada ficha.
export const META_FIELDS = [
  { name: 'creado_por', label: 'Creado por', type: 'text', meta: true },
  { name: 'created_at', label: 'Fecha de creación', type: 'datetime', meta: true },
];

export const PROFILE_FIELDS = [
  { name: 'nombre', label: 'Nombre completo', type: 'text', required: true },
  { name: 'despacho', label: 'Nombre del despacho', type: 'text' },
  { name: 'nif', label: 'NIF', type: 'text' },
  { name: 'num_colegiado', label: 'Nº de colegiado', type: 'text' },
  { name: 'colegio', label: 'Colegio de abogados', type: 'text' },
  { name: 'direccion', label: 'Dirección', type: 'text' },
  { name: 'ciudad', label: 'Ciudad', type: 'text', placeholder: 'Valencia', help: 'Para fechar tus escritos: «Valencia, 1 de diciembre de 2026»' },
  { name: 'telefono', label: 'Teléfono', type: 'tel' },
  { name: 'iban', label: 'IBAN (para cobros)', type: 'text' },
  { name: 'banco', label: 'Banco', type: 'text', placeholder: 'Banco Santander', help: 'Sale junto al IBAN en minutas y cartas' },
  { name: 'pie', label: 'Pie de tus escritos', type: 'textarea', placeholder: 'Correos 14, 4º 7ª. 46002 Valencia\nMóvil 600 000 000\ntuemail@icav.es', help: 'Direcciones, teléfonos y email que salen al pie de las plantillas con membrete (una línea cada cosa). Si lo dejas vacío, se usan tu dirección, teléfono y email.' },
  { name: 'tarifa_hora', label: 'Tarifa por hora', type: 'money', help: 'Para el control de horas: se usa cuando un registro no tiene tarifa propia' },
];

// Preferencias de avisos por email.
export const AVISOS_FIELDS = [
  { name: 'avisos_activos', label: 'Enviarme un resumen diario por email', type: 'checkbox' },
  { name: 'avisos_email', label: 'Email para los avisos', type: 'email', help: 'Si se deja vacío se usa el email de acceso' },
  { name: 'avisos_hora', label: 'Hora del resumen', type: 'time', default: '08:00' },
  { name: 'avisos_dias', label: 'Avisar de plazos con (días de antelación)', type: 'number', default: 3 },
];

export const SQL_TYPE = {
  text: 'TEXT', textarea: 'TEXT', email: 'TEXT', tel: 'TEXT', select: 'TEXT',
  date: 'TEXT', datetime: 'TEXT', time: 'TEXT', lines: 'TEXT',
  number: 'REAL', money: 'REAL', ref: 'INTEGER', checkbox: 'INTEGER',
};

// Apartados que cada abogado puede mostrar u ocultar en Configuración.
// Se guarda la lista de claves ocultas por usuario. Un módulo oculto desaparece de todo
// el programa (menú, panel, agenda, fichas, formularios y email diario); `modulo` indica
// de qué módulo depende cada bloque o sección. Los datos nunca se borran al ocultar.
export const APARTADOS = [
  {
    id: 'modulos',
    titulo: 'Módulos',
    ayuda: 'Ocultar un módulo lo quita de todo el programa: menú, panel, agenda, fichas y email diario. Los datos no se borran.',
    fijos: ['Inicio', 'Clientes', 'Asuntos', 'Configuración'],
    items: [
      { clave: 'agenda', label: 'Agenda', icon: 'calendar-days' },
      { clave: 'citas', label: 'Citas', icon: 'calendar-clock' },
      { clave: 'juicios', label: 'Juicios y vistas', icon: 'scale' },
      { clave: 'plazos', label: 'Plazos', icon: 'hourglass' },
      { clave: 'documentos', label: 'Documentos', icon: 'paperclip' },
      { clave: 'contactos', label: 'Historial de contactos', icon: 'messages-square' },
      { clave: 'facturas', label: 'Minutas', icon: 'receipt' },
      { clave: 'pagos', label: 'Pagos', icon: 'wallet' },
      { clave: 'provisiones', label: 'Provisiones de fondos', icon: 'piggy-bank' },
      { clave: 'notas_informativas', label: 'Notas informativas', icon: 'file-text' },
      { clave: 'gastos', label: 'Gastos', icon: 'banknote' },
      { clave: 'plantillas', label: 'Plantillas', icon: 'file-pen-line', modulo: 'documentos' },
    ],
  },
  {
    id: 'funciones',
    titulo: 'Funciones',
    ayuda: 'Herramientas y ayudas que puedes quitar si no las usas. No se borra nada.',
    items: [
      { clave: 'funcion:buscador', label: 'Buscador de arriba (Ctrl+K)', icon: 'search' },
      { clave: 'funcion:avisos', label: 'Avisos (la campana)', icon: 'bell' },
      { clave: 'funcion:primeros-pasos', label: 'Tarjeta «Primeros pasos» del menú', icon: 'circle-check' },
      { clave: 'funcion:calculadora', label: 'Calculadora de plazos', icon: 'hourglass', modulo: 'plazos' },
      { clave: 'funcion:emails', label: 'Enviar emails a clientes (documentos, minutas y recordatorios)', icon: 'send' },
      { clave: 'funcion:pedir-documentos', label: 'Pedir documentos al cliente con un enlace', icon: 'upload', modulo: 'documentos' },
      { clave: 'funcion:firma', label: 'Firma electrónica', icon: 'signature', modulo: 'documentos' },
      { clave: 'funcion:sombrear', label: 'Sombrear documentos', icon: 'file-pen-line', modulo: 'documentos' },
      { clave: 'funcion:imagenes-pdf', label: 'Imágenes a PDF', icon: 'images', modulo: 'documentos' },
      { clave: 'funcion:convertir', label: 'PDF ↔ Word', icon: 'arrow-left-right', modulo: 'documentos' },
    ],
  },
  {
    id: 'panel',
    titulo: 'Panel de inicio',
    ayuda: 'Las cifras de arriba y los bloques del panel.',
    items: [
      { clave: 'cifra:vencidos', label: 'Cifra «Plazos vencidos»', modulo: 'plazos' },
      { clave: 'cifra:asuntos', label: 'Cifra «Asuntos activos»' },
      { clave: 'cifra:pendiente', label: 'Cifra «Pendiente de cobro»', modulo: 'facturas' },
      { clave: 'cifra:facturado', label: 'Cifra «Facturado en el año»', modulo: 'facturas' },
      { clave: 'panel:plazos', label: 'Bloque «Plazos»', modulo: 'plazos' },
      { clave: 'panel:citas', label: 'Bloque «Citas de la semana»', modulo: 'citas' },
      { clave: 'panel:juicios', label: 'Bloque «Juicios y vistas»', modulo: 'juicios' },
      { clave: 'panel:documentos', label: 'Bloque «Documentos que caducan»', modulo: 'documentos' },
      { clave: 'panel:facturas', label: 'Bloque «Minutas vencidas»', modulo: 'facturas' },
    ],
  },
  {
    id: 'cliente',
    titulo: 'Ficha del cliente',
    ayuda: 'Secciones de la ficha de cada cliente.',
    items: [
      { clave: 'cliente:resumen-arriba', label: 'Resumen de arriba (agenda y cobros pendientes)' },
      { clave: 'cliente:por-asuntos', label: 'Pestaña «Por asuntos»' },
      { clave: 'cliente:documentos', label: 'Documentos', modulo: 'documentos' },
      { clave: 'cliente:resumen', label: 'Resumen económico' },
      { clave: 'cliente:expedientes', label: 'Asuntos (en la vista general)' },
      { clave: 'cliente:contactos', label: 'Historial de contactos', modulo: 'contactos' },
      { clave: 'cliente:citas', label: 'Citas', modulo: 'citas' },
      { clave: 'cliente:facturas', label: 'Minutas', modulo: 'facturas' },
      { clave: 'cliente:pagos', label: 'Pagos', modulo: 'pagos' },
      { clave: 'cliente:provisiones', label: 'Provisiones de fondos', modulo: 'provisiones' },
      { clave: 'cliente:notas_informativas', label: 'Notas informativas', modulo: 'notas_informativas' },
      { clave: 'cliente:gastos', label: 'Gastos', modulo: 'gastos' },
    ],
  },
  {
    id: 'asunto',
    titulo: 'Ficha del asunto',
    ayuda: 'Secciones de cada asunto, en su ficha y en la pestaña «Por asuntos» del cliente.',
    items: [
      { clave: 'asunto:resumen-arriba', label: 'Resumen de arriba (agenda y cobros pendientes)' },
      { clave: 'asunto:documentos', label: 'Documentos', modulo: 'documentos' },
      { clave: 'asunto:resumen', label: 'Resumen económico' },
      { clave: 'asunto:juicios', label: 'Juicios y vistas', modulo: 'juicios' },
      { clave: 'asunto:plazos', label: 'Plazos', modulo: 'plazos' },
      { clave: 'asunto:citas', label: 'Citas', modulo: 'citas' },
      { clave: 'asunto:gastos', label: 'Gastos', modulo: 'gastos' },
      { clave: 'asunto:provisiones', label: 'Provisiones de fondos', modulo: 'provisiones' },
      { clave: 'asunto:notas_informativas', label: 'Notas informativas', modulo: 'notas_informativas' },
      { clave: 'asunto:facturas', label: 'Minutas', modulo: 'facturas' },
      { clave: 'asunto:pagos', label: 'Pagos', modulo: 'pagos' },
      { clave: 'asunto:contactos', label: 'Historial de contactos', modulo: 'contactos' },
    ],
  },
];
export const CLAVES_APARTADOS = new Set(APARTADOS.flatMap((g) => g.items.map((i) => i.clave)));
