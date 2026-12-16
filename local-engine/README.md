# Cita Clara Pro — laboratorio local (fase 2)

Motor de simulación independiente, escrito desde cero. NO realiza ninguna conexión al portal oficial, no busca citas reales, no confirma reservas y no recibe datos personales. Los tres expedientes son ficticios.

## Inicio (Windows / macOS / Linux)

Instala Node.js 22 LTS o posterior desde https://nodejs.org/ si aún no lo tienes.
Descarga y extrae el ZIP de la rama cita-clara-extension-v2.
Abre una terminal en la raíz y ejecuta:

```
node local-engine/server.mjs
```

En Windows también puedes abrir `local-engine/INICIAR_SIMULADOR.cmd` (requiere Node.js instalado).
Abre http://127.0.0.1:8765/ en el mismo ordenador. Para detenerlo, Ctrl+C o cierra la terminal. No necesita npm install.

## Qué probar

Selecciona un escenario, intervalo de fechas, hora y preferencia. Pulsa Simular en un expediente. Hay seis citas ficticias, tres días relativos a la fecha local. Comprueba los estados NO_SLOTS, NO_MATCHING_SLOTS, NEEDS_ACTION, ACCESS_REJECTED, ERROR_TECNICO y UNKNOWN_RESULT. Prueba STOP, archivo, restauración y aviso de voz opcional. No hay temporizador ni solicitudes en bucle.

## Privacidad y límites

Escucha solo en 127.0.0.1, valida Host y Origin, exige un token aleatorio en las escrituras y limita tamaño de entrada. Sin almacenamiento persistente, sin conexión con GitHub, Telegram ni la extensión. La sesión desaparece al cerrar el servidor. No abrir el puerto al exterior. No usar datos de clientes.

## Pruebas

`node --test local-engine/engine.test.mjs`

Pendiente: prueba de arranque real en Node.js y navegador; prueba manual de la extensión 0.1 en ICP+; verificación de las etiquetas y resultados oficiales; integración segura entre extensión y motor, y notificaciones. No habilitar búsquedas automáticas ni declarar una reserva confirmada. La rama principal no cambia.

## Prueba de conexión con la extensión 0.3.0

La página principal enlaza a `/panel/`, copia local del panel con almacén cifrado en el navegador (usar exclusivamente datos ficticios), y a `/demo-form`, formulario de práctica sin envío. Pulsa «Completar ejemplo ficticio» después de abrir el panel. El almacenamiento del panel de práctica es independiente del de la web publicada. Instala la nueva versión de la extensión desde la misma descarga. El motor y los escenarios de simulación no conectan al portal oficial.

## Versión 0.4.0 del laboratorio

Las seis páginas `/demo-result/*` son resultados prefijados ficticios, no datos de disponibilidad. Después de rellenar los tres campos con una ficha de prueba, elige un resultado en la misma pestaña, inspecciónalo manualmente con la extensión y envíalo al panel. Revisa y guarda en el expediente. El almacén cifrado del panel permanece en el navegador; el servidor no recibe ni persiste los datos del cliente.

## Versión 0.5.0 — Panel real independiente

El servidor aloja también http://127.0.0.1:8765/real-panel/ para gestionar fichas reales propias o autorizadas y guardar observaciones de inspecciones manuales de ICP+. No hay conexión al portal desde el servidor, ni API de datos personales. El almacén AES-GCM del panel real utiliza una clave/espacio local independiente de /panel/; no se copian los datos ficticios. El laboratorio y sus escenarios siguen siendo únicamente ficticios. Para probar el nuevo panel, actualiza ambos componentes desde el ZIP completo y reinicia el motor. Sigue extension/README.md.
