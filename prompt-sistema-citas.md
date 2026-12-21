# Especificación de la copia independiente de citas

- Next.js App Router y PostgreSQL; Next es el único que escribe las tablas de negocio.
- Reservas, cambios y cancelaciones con control de concurrencia y exclusión de solapamientos.
- Interfaz es-ES, hora 24 h; almacenamiento en UTC.
- Gestión de pacientes, agenda gráfica y configuración de horarios de la clínica.
- WhatsApp directo con Wawp; envío protegido por consentimiento, configuración y gates cerrados por defecto.
- Outbox con clave de deduplicación única y evidencias de intentos; una aceptación no equivale a entrega.
- Nunca reenviar automáticamente un resultado ambiguo del proveedor.
- Recordatorio de 120 minutos siempre incluido cuando sea temporalmente posible.
- Sin información clínica en mensajes. No exponer recursos o profesionales en la interfaz pública.
- Autenticación SMTP independiente de los avisos de cita.
- Migraciones SQL históricas inmutables; rol de aplicación solo DML.
- Sin ORM, Supabase ni Prisma. No incluir secretos en el repositorio.

Limitaciones y operación: `docs/NO_AUTOMATION.md`. Estado de esta entrega: **NO PROBADO**.
