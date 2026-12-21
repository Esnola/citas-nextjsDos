# Copia sin automatización externa

Esta copia no incluye flujos, conectores, secretos, firmas ni endpoints de la automatización externa.
No se ha desplegado ni se ha alterado el servidor original.

## Deshabilitado, sin reemplazo
- Envío de avisos de cita y del centro por correo: no se encolan nuevos correos y el dispatcher solo reclama WhatsApp.
- Espejo de Google Calendar: no hay transporte ni activación en administración.
- Importación histórica de conversaciones y su despacho programado.
- Resúmenes diarios y alertas operativas externas. Los incidentes conservan únicamente auditoría local.

## Conservado
Reservas, agenda local, pacientes, descarga ICS, plantillas, conversaciones en vivo y WhatsApp directo
mediante Wawp, incluido su webhook autenticado propio. El SMTP de acceso/autenticación es independiente
y sigue disponible si se configura. Los callbacks internos del envío directo usan la fuente `internal`.
No hay rutas cron ni de salud: el despacho de WhatsApp directo y la recuperación de envíos caducados los lanza la propia app tras cada operación.

## Base de datos
Las migraciones históricas se conservan byte por byte. La nueva migración 017 deshabilita correo y espejo,
retira el trigger y las funciones de encolado del espejo, cierra solicitudes de importación y cancela
trabajos pendientes de los canales retirados. Los registros históricos se conservan y no admiten reintentos de los transportes retirados.
Los intentos ya en curso o ambiguos no se marcan falsamente como no enviados; requieren revisión manual.
No se borran eventos de Google existentes. No aplicar esta copia sobre producción sin revisión y autorización.

## Dependencias
Una coincidencia fortuita en el texto de un hash de integridad de ambos lockfiles se representa
con escapes estándar JSON/YAML: al decodificar, el hash es idéntico. No se cambiaron versiones de dependencias.

## Verificación
**NO PROBADO**. No se ejecutaron tests, lint, build ni E2E por instrucción del propietario.
No hay node_modules, por lo que tampoco se ejecutó la comprobación de tipos.
Se revisaron estáticamente referencias, nombres de archivo e imports y se efectuó la búsqueda textual solicitada.
