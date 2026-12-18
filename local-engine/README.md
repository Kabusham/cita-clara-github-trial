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

## 0.8.0 — Cola de seguimiento sin identificación digital

Actualiza **el motor local** (toda la carpeta descargada) y sigue usando la extensión 0.7.0 ya instalada. Abre el panel real en la misma dirección y perfil de navegador, con la misma clave. No se modifica la extensión ni la clave del almacén.

1. Selecciona un intervalo de recordatorio (10, 15, 30 o 60 minutos). En el expediente real NIE, pulsa «Activar seguimiento». Si no hay observación reciente, queda pendiente de revisión inmediata.
2. En la cola, pulsa «Preparar ficha» y usa la extensión 0.7.0 como antes. Continúa por el flujo sin identificación digital. Guarda manualmente el resultado recibido.
3. Tras guardar una observación sin disponibilidad, el próximo recordatorio se calcula a partir de la fecha de esa observación. Si el portal indica disponibilidad exclusivamente con identificación digital, sigue siendo ausencia de citas sin identificación digital, no una cita concreta.
4. Si hay error técnico, rechazo, verificación humana, resultado desconocido o posible cita, la revisión queda suspendida hasta intervención manual. Puedes pausar y reactivar un expediente. No hay reintentos automáticos.
5. Activa opcionalmente «Activar sonido de revisión». Su sonido breve y diferenciado indica que toca revisar, no que haya citas. La cola se actualiza aproximadamente cada 15 segundos mientras el panel permanece abierto y desbloqueado; el navegador puede retrasar temporizadores o audio cuando está en segundo plano o suspendido. No hay avisos cuando está cerrado o bloqueado. El intervalo y la activación del seguimiento se guardan cifrados con la ficha; el sonido se reactiva tras cerrar/bloquear.

**El temporizador no abre ni consulta ICP+**, no envía datos al servidor ni a GitHub y no usa identificación digital, Cl@ve, certificados, CAPTCHA ni reservas automáticas. Es una cola de comprobaciones manuales asistidas, no un monitor de disponibilidad en segundo plano.

Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs` (66 pruebas). Se añadieron pruebas browser-style de la cola, persistencia, bloqueo y separación de datos en `tests/test_site.py`; no se pudieron ejecutar en el entorno de desarrollo por falta del binario Chromium. Queda por comprobar la interfaz y el aviso en el navegador real.

## 0.10.0 — Búsqueda automática de avisos públicos

El panel real local incluye el monitor de **nuevas detecciones publicadas por CitaEx** (un tercero, no el portal oficial). No se necesita modificar la extensión, usar Cl@ve ni contactar con soporte.

1. Ejecuta `node local-engine/server.mjs` en la carpeta actualizada (Node.js 22+). Abre http://127.0.0.1:8765/real-panel/ con el mismo navegador y la misma clave para conservar tus fichas cifradas.
2. Guarda o elige una ficha autorizada, provincia, trámite y oficina. Pulsa **Activar búsqueda / تشغيل البحث**, o guarda y activa en una sola acción con **Guardar y activar búsqueda**. Un solo trabajo puede estar activo. El primer GET registra la referencia sin sonido. 
3. El servidor lee el índice JSON público de CitaEx cada diez minutos (`https://api.citaex.com/api/availability-index`, sin enviar identidad ni criterios). Solo una marca nueva y reciente del trámite/provincia correspondiente emite un aviso. Un cambio de contador, una respuesta repetida o una fecha histórica recuperada no producen avisos. La fecha es la marca textual del proveedor, no la fecha de una cita.
4. Si el proveedor no identifica la oficina elegida, el monitor no amplía la búsqueda. El seguimiento por provincia completa con cualquier oficina tiene una mayor cobertura. Un trámite no clasificable se rechaza; las categorías del índice son agrupaciones (huellas, TIE, NIE, asilo, regreso, invitación), no necesariamente la etiqueta exacta de ICP+. Las preferencias de fecha de la cita y disponibilidad sin identificación digital no se pueden verificar con este índice.
5. Con el servidor abierto, la señal sonora local se intenta incluso si el panel está cerrado, y el panel muestra la última detección nueva. Puedes probar el sonido del navegador con **Probar sonido**. Comprueba inmediatamente el portal oficial y reserva tú; no hay reserva automática. El monitor continúa hasta que pulses Detener, el servidor se cierre o la fuente devuelva error/rechazo. Si el servidor se reinicia, reactiva la ficha; la asociación permanece cifrada pero el trabajo en memoria no se restaura.
6. CitaEx puede retrasar o no publicar detecciones; ausencia de avisos no significa ausencia de citas. No se realizan consultas automatizadas al portal ICP+, ni se utiliza identidad digital.

Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs`. Se validó el lector con el JSON público del 18/12/2026 y con escenarios de prueba controlados, incluyendo deduplicación, ámbito y cancelación. La confirmación de disponibilidad oficial y de sonido en el equipo Windows del usuario queda pendiente.
