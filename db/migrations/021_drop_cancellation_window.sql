-- Ya no hay plazo de cancelación: se puede cambiar o cancelar hasta la hora de la cita.
ALTER TABLE app_settings DROP COLUMN cancellation_window_hours;
