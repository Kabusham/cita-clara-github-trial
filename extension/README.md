# Cita Clara 2.0 — extensión local 0.3.0

Primera fase, independiente del monitor en GitHub. No modifica la web ni el almacén cifrado existente.

## Instalación en ordenador (Chrome / Edge)

1. Descarga el ZIP de la rama `cita-clara-extension-v2` desde Code → Download ZIP y extráelo.
2. Abre `chrome://extensions` o `edge://extensions`.
3. Activa modo desarrollador y pulsa Cargar descomprimida.
4. Selecciona la carpeta `extension`, no la raíz del repositorio.
5. Abre el icono Cita Clara y pulsa Abrir portal oficial.
6. Navega normalmente. Pulsa Inspeccionar página, selecciona un campo reconocido y rellénalo explícitamente. Revisa cada valor en la página y continúa manualmente.
7. En el formulario del solicitante, si se reconocen exactamente NIE, nombre y nacionalidad en el mismo formulario, aparece una opción para rellenar los tres juntos. Revisa los datos, marca la confirmación y pulsa Rellenar los 3 campos. Comprueba el formulario oficial y continúa tú.
8. Si hay una verificación o rechazo, la extensión no rellena campos. Si el formulario no se reconoce, continúa manualmente.

## Alcance y privacidad

- Manifest V3; permisos activeTab, scripting y storage (solo sesión temporal para fichas). Sin permisos permanentes sobre sitios, sin ejecución en segundo plano, sin proxy, sin almacenamiento persistente de la extensión ni red propia.
- Solo opera por acción explícita en HTTPS ICP+ de los dos hosts autorizados, el panel exacto y el formulario de laboratorio en loopback. No pulsa botones, no envía formularios, no consulta en bucle y no reserva.
- Los datos introducidos solo se usan para rellenar el campo o los tres campos elegidos y se borran de la interfaz tras la acción. Las fichas transferidas usan memoria de sesión de la extensión temporalmente. No se sincronizan con GitHub, Telegram ni la web existente.
- NO_SLOTS requiere una frase explícita de ausencia de citas; la pantalla «Opciones de la cita» se identifica como MANUAL_OPTIONS si no hay campos ni resultado explícito; toda página desconocida queda REVIEW_MANUALLY. No hay estado de reserva confirmada.
- Los campos dependen de etiquetas reales del portal. En la versión 0.1.1 las capturas del usuario mostraron detección de provincia, oficina, NIE, nombre, nacionalidad y NO_SLOTS; no se ha verificado el DOM de producción directamente ni la nueva función de tres campos en el sitio real. Prueba con datos ficticios sin enviar el formulario antes de usarla con datos reales. No enviar datos de terceros sin autorización.
- No se ha implementado integración móvil, notificaciones ni búsqueda en segundo plano; deben quedar desactivadas hasta comprobar acceso y requisitos del servicio.

## Pruebas

`node --test extension/portal.test.cjs` desde la raíz. Pruebas sintéticas, no tráfico al portal. La comprobación de instalación y compatibilidad real de la versión 0.2.0 sigue pendiente.

## 0.3.0 — Ficha temporal desde el panel

1. Arranca la nueva copia de `local-engine` y abre http://127.0.0.1:8765/panel/ (laboratorio, datos ficticios).
2. Abre el espacio local con una clave de prueba de 10 caracteres o más, pulsa «Completar ejemplo ficticio», confirma y guarda.
3. En el historial pulsa «Preparar ficha para extensión». En la misma pestaña abre Cita Clara y pulsa «Importar ficha del panel».
4. Abre http://127.0.0.1:8765/demo-form, inspecciona el formulario con la extensión, comprueba los datos, confirma y pulsa «Rellenar los 3 campos». El formulario no se envía.
5. La ficha preparada en el panel caduca para importación después de dos minutos. Una ficha importada es utilizable durante cinco minutos y se elimina al cargarla en el popup, descartarla, al detectar su caducidad o al cerrar el navegador. Se usa `chrome.storage.session`, no almacenamiento persistente. El panel permite cerrar o bloquear la ficha visible en cualquier momento. Cerrarla no elimina una copia ya importada en la extensión.
6. El modo de prueba local solo acepta fichas del propio panel local. No se cargan en ICP+. La integración prevista para el panel publicado en GitHub Pages se conserva en esta rama; no se ha desplegado ni se ha probado en producción. El Site privado independiente no se modifica.
7. Si la nacionalidad no coincide exactamente con una sola opción (ignorando acentos, espacios y mayúsculas), se elige manualmente. El usuario revisa y pulsa cada acción. No se rellenan automáticamente los campos al inspeccionar, no se envía ninguna solicitud.
