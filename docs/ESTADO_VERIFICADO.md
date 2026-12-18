# Estado verificado de Cita Clara

Fecha de comprobación: 22/10/2026, 01:53 (Europe/Madrid).

## Comprobación real desde GitHub Actions

Ejecución: https://github.com/Kabusham/cita-clara-github-trial/actions/runs/39696147967

| Componente | Resultado observado |
| --- | --- |
| Ubuntu 24.04 y Chromium de Playwright | Instalación completada |
| Página informativa oficial de extranjería | HTTP 200 |
| Enlace «Acceder al procedimiento» | Localizado en la página oficial |
| Entrada ICP+ | Sin respuesta inicial antes del límite de 45 segundos |
| Provincias comprobadas dentro de ICP+ | Ninguna |
| Trámites con disponibilidad comprobada | Ninguno |

No se ha demostrado que la causa del tiempo de espera sea un bloqueo de IP.
La prueba no envió datos personales, no reservó citas y no eludió verificaciones.

## Alcance actual

- Interfaz en español publicada mediante GitHub Pages.
- Datos privados cifrados con AES-GCM en el navegador, protegidos por una clave derivada con PBKDF2.
- Los datos no se sincronizan entre dispositivos ni se entregan al propietario del sitio.
- La clave local no sustituye un sistema de cuentas o autenticación de servidor.
- Los criterios enviados como GitHub Issues son públicos y excluyen datos personales.
- El monitor solo procesa solicitudes creadas por el propietario del repositorio.
- La programación solicita ejecuciones cada 10 minutos; no garantiza su puntualidad.
- El catálogo de oficinas no es evidencia de disponibilidad ni de trámites verificados en ICP+.
- El archivo config/recipes.json sigue vacío: no hay ninguna integración de búsqueda verificada.
- Telegram tiene código de integración, pero no se ha verificado aquí el envío de avisos.
- Los campos de teléfono y correo son de contacto local. No activan avisos de WhatsApp ni correo.

## Trabajo pendiente para una búsqueda real

Se necesita obtener acceso normal al formulario oficial y comprobar una combinación de provincia,
oficina y trámite de principio a fin antes de habilitarla. Si se requieren datos personales
en el servidor, debe añadirse un canal privado autenticado; nunca deben publicarse en Issues,
el repositorio, los registros de ejecución o los artefactos públicos.

## Prueba del usuario — 16/12/2026

Una captura del usuario muestra la extensión 0.2.0 con el estado «Tres campos rellenados» y el NIE, nombre y nacionalidad presentes en el formulario de ICP+. Esto verifica visualmente la carga conjunta de campos, no el envío, la aceptación de los datos por el portal, la disponibilidad ni una reserva. La rama de desarrollo añade un circuito local de prueba de transferencia de ficha. No se ha desplegado en producción.

## Prueba del usuario — 17/12/2026

Las capturas del usuario muestran el flujo local 0.3.0 completo: ficha ficticia guardada cifrada en el panel, importación temporal en la extensión, apertura del formulario de práctica, reconocimiento de los tres campos y confirmación de los tres valores rellenados. No se envió ningún formulario ni se comprobó disponibilidad real. La versión 0.4.0 incorpora búsqueda local de fichas, resultados ficticios, enlace de una observación al expediente y aviso sonoro opcional; esta versión está pendiente de verificación visual y acústica en el navegador del usuario.

### Confirmaciones de la versión 0.4.1 (17/12/2026)

El usuario confirmó que oyó el aviso y mostró capturas de la detección positiva ficticia, envío al panel y mensaje «Resultado de prueba guardado y cifrado en el expediente del cliente», con un resultado de prueba en su historial. Es una prueba visual y acústica del circuito local, no una cita real.

### Versión de desarrollo 0.5.0

Nuevo panel real local separado del almacén ficticio. Puede recibir observaciones manuales de la extensión sobre ICP+ después de vincular una ficha y de confirmar personalmente solicitante y criterios. El aviso de posible disponibilidad tiene detector conservador y pruebas sintéticas; todavía no está verificado en una pantalla positiva del portal oficial. No se activa una búsqueda automática ni una reserva. 45 pruebas Node pasan en el entorno de desarrollo, incluyendo separación real/simulación y rechazo de señales ambiguas. Pendiente de prueba de navegador del usuario.

### Confirmaciones 0.5.1 (17/12/2026)

Las capturas del usuario muestran el registro real local, la importación de ficha, carga de NIE/nombre/nacionalidad en el popup sobre ICP+, reconocimiento de ausencia de citas para reserva sin Cl@ve, vinculación del resultado y entrega al panel real desbloqueado. El usuario confirmó la carga de los tres campos. El portal también mostraba un aviso de disponibilidad mediante Cl@ve; la extensión 0.5.1 todavía clasificaba la página como NO_SLOTS genérico. No se comprobó ninguna fecha reservable con Cl@ve ni se confirmó reserva. El guardado final del resultado en el panel real es una acción explícita del usuario; pendiente de confirmación visual.

La versión 0.5.2 distingue los dos mensajes específicos de Cl@ve sin inferir una cita concreta, conserva las observaciones anteriores y pasa 50 pruebas locales.

### Versión de desarrollo 0.6.0

El panel real prepara los criterios ya guardados (provincia, localidad, oficina y trámite), junto con los datos del solicitante. La extensión muestra los criterios y propone exclusivamente coincidencias únicas en los selectores reconocidos del portal oficial. Cada selección requiere un clic explícito y verificación manual; no inicia una búsqueda ni reserva. La ficha real permanece utilizable diez minutos y la ficticia cinco. Pasan 54 pruebas Node locales, incluidas las nuevas pruebas de selección y caducidad. La compatibilidad con los selectores reales y la señal positiva oficial siguen pendientes de verificación visual en el navegador del usuario.

### Confirmación del usuario 0.6.0 — 17/12/2026

Las capturas y confirmaciones del usuario muestran coincidencia de Bizkaia, cualquier oficina y trámite de huellas, selección manual asistida, carga y envío manual de los datos del solicitante en ICP+, clasificación específica «Sin citas para reserva sin Cl@ve; el portal indica citas con Cl@ve; no se ha verificado una fecha» y resultado guardado y cifrado en el expediente real (23:00 hora local), junto con la observación anterior. Se confirma la transferencia y guardado de una observación real, no una cita concreta disponible ni una reserva. Los datos personales de las capturas no se incorporan al repositorio.

### Versión de desarrollo 0.7.0

Nuevos atajos explícitos de importar y abrir ICP+, vincular y entregar el resultado al documento del panel original, con retorno a su pestaña y guardado final manual. Si el panel no es accesible, se mantiene el resultado temporal. No se muestran como pendientes las coincidencias ya seleccionadas. No se cambian el motor, la estructura de los expedientes, los permisos de la extensión, la rama principal ni el Site privado. Pasan 59 pruebas Node locales; queda pendiente la comprobación de los atajos en Chrome real.

### Confirmación del usuario 0.7.0 — 17/12/2026

El usuario confirmó la apertura de ICP+ desde la importación combinada, el avance de las opciones coincidentes, el retorno directo al panel y el guardado final del resultado. Las capturas muestran la selección de la toma de huellas y el aviso condicionado a identificación digital. No se ha comprobado una fecha y hora real reservable.

### Versión de desarrollo 0.8.0

A petición del usuario, no se integra Cl@ve ni certificados digitales. El panel real añade una cola de recordatorios locales explícitos por cliente NIE, configurable a 10, 15, 30 o 60 minutos; el seguimiento queda cifrado con el expediente existente. El temporizador no realiza peticiones al portal. Los estados de rechazo, error, verificación, desconocido o posible disponibilidad suspenden el recordatorio hasta revisión manual. El aviso sonoro opcional es exclusivamente de revisión pendiente; no señala disponibilidad. La extensión 0.7.0 permanece sin cambios. Pasan 66 pruebas Node; las pruebas Chromium nuevas y anteriores no se ejecutaron por falta del binario Chromium. Pendiente de comprobación de la interfaz y audio en el equipo del usuario.


### Confirmación del usuario 0.8.0 — 17/12/2026

El usuario confirmó la nueva interfaz del panel, activó el seguimiento de una ficha real con intervalo de diez minutos y vio un expediente en la cola pendiente de revisión. Confirmó que oyó el sonido del recordatorio local. No fue una señal de cita ni una comprobación periódica del portal.

### Versión de desarrollo 0.9.0

Se incorpora lectura pasiva y opcional del DOM al completar la navegación manual tras rellenar una ficha real. Una sola pestaña, mismo origen, intento vinculado vigente, máximo 15 minutos; se detiene al primer resultado reconocido, pérdida de acceso o invalidación. El service worker no genera tráfico al portal ni envía formularios. Notificación nativa solo ante posibilidad provisional de cita con fecha/hora visibles, no ante aviso de Cl@ve, error o ausencia. El sonido depende del sistema. El resultado se muestra al abrir el popup únicamente tras volver a verificar el documento exacto; se conserva la confirmación y guardado explícitos. El motor y panel 0.8.0 se mantienen sin cambios. 75 pruebas Node pasan; falta comprobar service worker y notificación en Chrome real y una señal positiva real. La consulta periódica automática no está implementada: en la documentación oficial consultada no se localizó una interfaz pública documentada de disponibilidad de ICP+.
