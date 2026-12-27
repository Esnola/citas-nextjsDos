-- El recordatorio por horas deja de ser fijo de 2 h: lo define la configuración.
ALTER TABLE app_settings DROP CONSTRAINT app_settings_reminder_offsets_minutes_check;
