-- Recordatorio por horas opcional: interruptor general (apagado) y decisión del paciente en la cita.
ALTER TABLE app_settings ADD COLUMN hour_reminder_enabled boolean NOT NULL DEFAULT false;
-- NULL: el paciente no decidió y manda el interruptor general.
ALTER TABLE appointments ADD COLUMN hour_reminder boolean;
