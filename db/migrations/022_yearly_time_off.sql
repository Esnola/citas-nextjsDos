-- Festivos que se repiten cada año: las repeticiones comparten series_id.
ALTER TABLE time_off ADD COLUMN series_id uuid;
CREATE INDEX time_off_series ON time_off(series_id) WHERE series_id IS NOT NULL;
