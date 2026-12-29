-- Plantilla propia para el recordatorio por horas; 'reminder' queda para los de días antes.
ALTER TABLE message_templates DROP CONSTRAINT message_templates_kind_check;
ALTER TABLE message_templates ADD CONSTRAINT message_templates_kind_check
 CHECK(kind IN ('confirmation','reschedule','cancellation','reminder','reminder_hours'));
ALTER TABLE message_template_assignments DROP CONSTRAINT message_template_assignments_kind_check;
ALTER TABLE message_template_assignments ADD CONSTRAINT message_template_assignments_kind_check
 CHECK(kind IN ('confirmation','reschedule','cancellation','reminder','reminder_hours'));

-- Hereda cabecera, menú y botones del recordatorio actual; solo cambia el texto.
WITH nueva AS (
 INSERT INTO message_templates(name,kind,channel,subject,body,buttons,interactive,list)
 SELECT 'Recordatorio (horas antes) · WhatsApp','reminder_hours',t.channel,t.subject,
  E'Hola, {{patientName}}:\nte esperamos hoy a las {{timeLabel}} en {{clinicName}}, {{clinicAddress}}.\n\nSi necesitas cambiar la cita: {{manageUrl}}',
  t.buttons,t.interactive,t.list
 FROM message_template_assignments a JOIN message_templates t ON t.id=a.template_id AND t.channel=a.channel
 WHERE a.kind='reminder' AND a.channel='whatsapp'
 RETURNING id,channel
)
INSERT INTO message_template_assignments(kind,channel,template_id) SELECT 'reminder_hours',channel,id FROM nueva;
