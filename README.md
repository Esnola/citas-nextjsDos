 # Citas Next.js Dos

Copia independiente de la aplicación de citas dental: Next.js, PostgreSQL y WhatsApp directo mediante Wawp.
Conserva reservas, pacientes, administración, conversaciones en vivo, plantillas y descarga de calendario.

## Configuración
Usa `.env.example` como plantilla local. Nunca publiques credenciales. Las migraciones se aplican
con una identidad distinta a `citas_app`; la aplicación solo tiene permisos DML.
No se incluyen dependencias instaladas ni archivos de entorno reales.

## Límites
Ver [funciones deshabilitadas](docs/NO_AUTOMATION.md). No hay despliegue automático.
Esta copia no modifica ni despliega la aplicación original.

**NO PROBADO**: por instrucción del propietario no se ejecutaron tests, lint, build ni E2E;
sin dependencias instaladas tampoco se ejecutó la comprobación de tipos.
