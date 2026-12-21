-- Independent copy: retire external automation without changing historical migrations.
UPDATE app_settings SET email_enabled=false,calendar_mirror_enabled=false,version=version+1;
ALTER TABLE app_settings ADD CONSTRAINT external_email_disabled CHECK (NOT email_enabled);
ALTER TABLE app_settings ADD CONSTRAINT external_calendar_disabled CHECK (NOT calendar_mirror_enabled);
DROP TRIGGER appointments_calendar_mirror ON appointments;
DROP FUNCTION appointment_calendar_enqueue();
DROP FUNCTION enqueue_calendar_mirror(uuid);
UPDATE notifications SET status='cancelled',terminal_at=clock_timestamp(),
 terminal_reason='external_automation_removed',updated_at=clock_timestamp()
 WHERE (channel IN ('email','calendar') OR kind IN ('daily_digest','system_alert'))
 AND status IN ('pending','failed') AND terminal_at IS NULL;
UPDATE conversation_sync_requests SET status='unknown',last_error_code='external_automation_removed'
 WHERE status IN ('pending','dispatching');
