-- Independent copy: email is not used; remove email templates and their assignments.
DELETE FROM message_template_assignments WHERE channel='email';
DELETE FROM message_templates WHERE channel='email';
