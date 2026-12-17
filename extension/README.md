# Cita Clara 2.0 — extensión local 0.9.0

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

- Manifest V3; permisos activeTab, scripting y storage (solo sesión temporal para fichas). Sin permisos permanentes sobre sitios, sin proxy, sin almacenamiento persistente de la extensión ni red propia. Desde 0.9.0, el service worker puede leer el DOM de una pestaña explícitamente habilitada al terminar una navegación manual y usa notifications y alarms para avisos locales y caducidad; no consulta el portal.
- Solo opera por acción explícita en HTTPS ICP+ de los dos hosts autorizados, el panel exacto y el formulario de laboratorio en loopback. No pulsa botones, no envía formularios, no consulta en bucle y no reserva.
- Los datos introducidos solo se usan para rellenar el campo o los tres campos elegidos y se borran de la interfaz tras la acción. Las fichas transferidas usan memoria de sesión de la extensión temporalmente. No se sincronizan con GitHub, Telegram ni la web existente.
- NO_SLOTS requiere una frase explícita de ausencia de citas; la pantalla «Opciones de la cita» se identifica como MANUAL_OPTIONS si no hay campos ni resultado explícito; toda página desconocida queda REVIEW_MANUALLY. No hay estado de reserva confirmada.
- Los campos dependen de etiquetas reales del portal. En la versión 0.1.1 las capturas del usuario mostraron detección de provincia, oficina, NIE, nombre, nacionalidad y NO_SLOTS; no se ha verificado el DOM de producción directamente directamente desde el entorno de desarrollo. Prueba con datos ficticios sin enviar el formulario antes de usarla con datos reales. No enviar datos de terceros sin autorización.
- No se ha implementado integración móvil ni búsqueda periódica en segundo plano. Desde 0.9.0 existe un aviso nativo local de posible disponibilidad en páginas que el usuario ha abierto manualmente (pendiente de comprobar con una cita real).

## Pruebas

`node --test extension/portal.test.cjs` desde la raíz. Pruebas sintéticas, no tráfico al portal. La captura del usuario verificó la carga conjunta de la versión 0.2.0 en ICP+. La versión 0.3.0 fue verificada en su navegador de extremo a extremo con datos ficticios en el laboratorio.

## 0.3.0 — Ficha temporal desde el panel

1. Arranca la nueva copia de `local-engine` y abre http://127.0.0.1:8765/panel/ (laboratorio, datos ficticios).
2. Abre el espacio local con una clave de prueba de 10 caracteres o más, pulsa «Completar ejemplo ficticio», confirma y guarda.
3. En el historial pulsa «Preparar ficha para extensión». En la misma pestaña abre Cita Clara y pulsa «Importar ficha del panel».
4. Abre http://127.0.0.1:8765/demo-form, inspecciona el formulario con la extensión, comprueba los datos, confirma y pulsa «Rellenar los 3 campos». El formulario no se envía.
5. La ficha preparada en el panel caduca para importación después de dos minutos. Una ficha importada es utilizable durante cinco minutos y se elimina al cargarla en el popup, descartarla, al detectar su caducidad o al cerrar el navegador. Se usa `chrome.storage.session`, no almacenamiento persistente. El panel permite cerrar o bloquear la ficha visible en cualquier momento. Cerrarla no elimina una copia ya importada en la extensión.
6. El modo de prueba local solo acepta fichas del propio panel local. No se cargan en ICP+. La integración prevista para el panel publicado en GitHub Pages se conserva en esta rama; no se ha desplegado ni se ha probado en producción. El Site privado independiente no se modifica.
7. Si la nacionalidad no coincide exactamente con una sola opción (ignorando acentos, espacios y mayúsculas), se elige manualmente. El usuario revisa y pulsa cada acción. No se rellenan automáticamente los campos al inspeccionar, no se envía ninguna solicitud.

## 0.4.0 — Historial por cliente y aviso sonoro (laboratorio)

- El panel local permite filtrar fichas por nombre, referencia, NIE, provincia o trámite. Las fichas existentes se conservan con la misma clave local.
- Importa una ficha local, abre `/demo-form` en otra pestaña, inspecciona y confirma los tres campos como antes. Se vincula el expediente mediante un identificador aleatorio, sin guardar nombre, NIE o nacionalidad en el registro temporal de observaciones. Si se cambian los datos, no se vincula el resultado a la ficha.
- En esa misma pestaña elige «Simular citas disponibles», «Simular sin citas» u otro escenario. Abre la extensión, activa opcionalmente «Aviso sonoro para citas FICTICIAS» y pulsa Inspeccionar página. Solo la página local de resultado positivo con marcador exacto puede activar el sonido; «Probar sonido» permite verificar el audio manualmente. El resultado muestra explícitamente su carácter ficticio. No hay detección positiva real del portal verificada.
- Con el resultado temporal listo, vuelve a la pestaña del panel local desbloqueado, abre la extensión y pulsa «Enviar resultado al panel». Cierra la extensión, revisa el cliente y pulsa «Guardar resultado recibido». No cierres el panel antes de guardar el resultado recibido. El panel guarda hasta 100 observaciones recientes por ficha, cifradas con la misma clave.
- Se admite un resultado temporal por intento, válido durante 15 minutos. Si hay uno pendiente, envíalo o descártalo antes de importar otra ficha. No se repite el intento automáticamente. El panel rechaza resultados caducados, duplicados, de otra ficha o de producción.
- Se mantienen intactos la rama principal, el Site privado publicado y el monitor en segundo plano. La comprobación de sonido, de guardado y de toda la versión 0.4.0 en Chrome real queda pendiente de la prueba del usuario.
- Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs` (incluye flujo de interfaz simulado; no realiza tráfico al portal).

## 0.4.1 — Aviso sonoro reforzado

El usuario confirmó que el sonido de prueba 0.4.0 se oye, pero pidió más volumen. El nuevo aviso tiene seis notas en dos grupos (aproximadamente 2,45 segundos), volumen ajustable del 10 al 100 % con valor inicial del 80 %, y botón para detenerlo. Solo se emite tras una prueba explícita o un resultado positivo ficticio inspeccionado manualmente. El volumen del sistema sigue controlando el nivel físico y no se modifica.

## 0.5.0 — Panel real local y observaciones manuales

Actualiza **la extensión y el motor local** desde la misma descarga. Cierra el servidor anterior antes de arrancar la nueva versión. El panel de laboratorio /panel/ conserva su almacén anterior; abre /real-panel/ para un almacén independiente de fichas reales, con su propia clave (no se migran las fichas ficticias). Los datos reales permanecen cifrados en el navegador; nunca se envían a GitHub ni al motor. Conserva la clave y el mismo perfil de navegador. No uses varias pestañas del mismo panel para editar a la vez.

1. Abre http://127.0.0.1:8765/real-panel/ y crea el espacio real. Guarda solo una ficha propia o autorizada, con NIE y nacionalidad para la transferencia. Ten en cuenta que el directorio no garantiza disponibilidad.
2. Prepara la ficha; importa desde la extensión en esa pestaña. Abre ICP+ en otra pestaña y selecciona personalmente la provincia, oficina y trámite correctos. Inspecciona la página de datos, revisa y pulsa Rellenar los 3 campos. Verifica los datos en el portal y continúa manualmente.
3. Pulsa Inspeccionar página en el resultado. Los estados de ausencia, error, verificación, rechazo y resultado desconocido se diferencian. Una posible disponibilidad se detecta provisionalmente solo ante un encabezado explícito y una opción visible con fecha y hora; se debe comprobar en la pantalla oficial. La estructura positiva real no ha sido observada todavía. El sonido real, desactivado inicialmente, es independiente del sonido ficticio y se activa solo con la inspección manual de una señal positiva provisional.
4. Si aparece «Vincular resultado real», revisa que corresponde al mismo solicitante, trámite, provincia y oficina. Marca la confirmación y pulsa ese botón. El intento debe estar en la misma pestaña y host, dentro de 15 minutos. Vuelve al panel real desbloqueado, envía el resultado, revisa el expediente y guárdalo. El resultado contiene solo ID aleatorios, estado, modo y hora de observación.
5. Ante CAPTCHA o rechazo, detén la prueba. No se pulsa Solicitar cita, no se envía un formulario, no se automatizan consultas ni reservas. La observación no es una cita reservada ni confirma disponibilidad actual.

Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs` (45 pruebas; escenarios positivos oficiales sintéticos, no conexión en vivo). La rama principal y el Site privado no cambian.

## 0.5.1 — Corrección de transferencia

La ficha temporal permanece disponible durante los cinco minutos originales aunque el usuario inspeccione el formulario varias veces o cierre y reabra el popup. Se consume solo tras una escritura de los tres campos verificada, o se elimina al caducar, descartarla o sustituirla por otra importación válida. Una importación fallida, por ejemplo desde ICP+, no borra una ficha anterior válida. La inspección repetida del formulario no elimina un intento recién vinculado. El botón de importación explica qué pestaña debe estar activa, y se muestran errores diferenciados. 47 pruebas Node pasan. No se requiere actualizar ni reiniciar el motor de 0.5.0; solo la extensión. Pendiente de comprobación en el navegador del usuario.

## 0.5.2 — Observación de resultados con y sin Cl@ve

Una prueba real del usuario en ICP+ mostró ausencia de citas para reserva sin Cl@ve, junto a un aviso de que hay citas mediante Cl@ve. Ahora se distinguen NO_SLOTS_WITHOUT_CLAVE y CLAVE_SLOTS_INDICATED, separados de NO_SLOTS general y POSSIBLE_SLOTS (opción concreta de fecha y hora). El aviso de Cl@ve no activa el sonido de disponibilidad concreta ni afirma que se pueda reservar una cita determinada. Se conserva el historial legado sin reinterpretar registros antiguos. Actualiza extensión **y** motor/panel juntos para que acepten los estados añadidos. 50 pruebas Node pasan; falta validar la nueva clasificación en el navegador real.

## 0.6.0 — Opciones guardadas para el portal oficial

Actualiza el motor local y la extensión desde la misma descarga. El almacén real anterior conserva sus fichas si se abre con el mismo navegador, dirección local y clave; no se migra ni se borra.

1. En el panel real prepara la ficha. Ahora incluye provincia, localidad, oficina y trámite. Importa desde esa pestaña.
2. Abre ICP+ con el botón «Abrir portal oficial». En cada selección, pulsa «Inspeccionar página». Se muestra la referencia de la ficha y, si existe una coincidencia exacta y única entre las opciones reconocidas de provincia, oficina o trámite, puede elegirse con «Aplicar opción / تعبئة الخيار». Este botón solo escribe la selección explícita; el portal puede actualizar su interfaz al recibir el cambio normal del campo. Comprueba el resultado y continúa manualmente.
3. No se asigna una oficina diferente por semejanza. La opción «Cualquier oficina» solo se propone cuando también se eligió cualquier localidad. Si no existe coincidencia única, selecciona manualmente. El directorio local puede diferir del portal.
4. La ficha real permanece disponible durante diez minutos desde la importación y se consume tras rellenar correctamente los tres datos del solicitante. El laboratorio mantiene cinco minutos y no importa los criterios reales. Se mantiene la confirmación de los tres campos y el flujo de observaciones manuales de 0.5.2.

No se automatiza la navegación ni la búsqueda, no se pulsan botones de avance ni de reserva. No se han comprobado las coincidencias en las páginas reales de selección después de este cambio. Las 54 pruebas Node locales pasan, incluidas las nuevas comprobaciones de coincidencias exactas, ámbito local, caducidad y aplicación manual.

## 0.7.0 — Menos pasos, mismo control manual

Esta actualización solo necesita sustituir la extensión. El motor local de 0.6.0 y sus almacenes cifrados se mantienen sin cambios.

- Prepara una ficha real en el panel. El botón «Importar ficha y abrir ICP+» importa la ficha válida y abre el portal oficial en una pestaña nueva, en una sola acción explícita. No abre el portal si falla la importación o la ficha es de práctica. Se conserva el botón de importación sin abrir el portal.
- Al inspeccionar, la lista de opciones coincidentes omite las que ya están seleccionadas en el selector visible. Así, por ejemplo, el trámite pasa al primer lugar cuando la oficina correcta ya está seleccionada. No se pulsa ningún botón de avance o reserva.
- En el resultado, revisa y marca la confirmación. «Vincular y volver al panel» comprueba de nuevo el resultado y, si el documento del panel original sigue abierto, desbloqueado y accesible, entrega la observación a ese panel y cambia a su pestaña. Pulsa allí «Guardar resultado recibido» para cifrar y guardar. «Solo vincular» mantiene el resultado temporal si prefieres seguir mirando ICP+. Si el panel original está ocupado, cerrado, bloqueado, recargado o sin permiso, el resultado sigue pendiente y se puede enviar desde el panel desbloqueado como antes.
- No se añaden permisos. El identificador de pestaña y documento se conserva temporalmente en la sesión para localizar el panel; no se transfiere al historial ni al sitio oficial. La entrega solo contiene los identificadores aleatorios, el estado, el modo y la hora. Los ajustes de sonido se agrupan en una sección desplegable.
- 59 pruebas Node locales pasan. El usuario verificó visualmente en 0.6.0 el circuito de provincia, oficina, trámite, datos, distinción Cl@ve y guardado cifrado. Los nuevos atajos de 0.7.0 aún no se han probado en Chrome en su equipo. No hay búsqueda periódica, envío automático de solicitudes ni reserva.


## 0.9.0 — Lectura automática de una página abierta manualmente

Solo se actualiza la extensión. Se conserva el panel y el motor 0.8.0, los expedientes y la cola de recordatorios. No se integra Cl@ve ni certificados digitales. No necesita permisos permanentes de sitios.

1. Abre ICP+ con una ficha real como antes. En el popup, marca «Leer resultado al llegar / قراءة النتيجة تلقائيًا». Es una preferencia de sesión, inicialmente desactivada.
2. Inspecciona y rellena los tres datos desde la ficha importada, confirmando su corrección y autorización. Tras rellenarlos correctamente queda armado el lector para este intento, esta pestaña y el mismo origen, durante un máximo de 15 minutos. Sigue avanzando tú en el portal.
3. Al terminar de cargar una nueva página en esa pestaña, la extensión lee su DOM, sin recargar, enviar formularios, hacer solicitudes de red ni usar temporizador de búsqueda. Un resultado negativo muestra NO en el icono. Un resultado positivo provisional muestra ! y emite una notificación nativa, cuyo sonido y visibilidad dependen de la configuración de Chrome y del sistema operativo. Los errores y verificaciones muestran ! sin aviso positivo. Un aviso condicionado a Cl@ve se mantiene como ausencia sin identificación, nunca como cita confirmada.
4. Abre la extensión para ver automáticamente el resultado detectado en el documento exacto. Revisa y confirma la asociación de solicitante, provincia, oficina y trámite; vincula y vuelve al panel, donde guardas explícitamente como antes. Si no se detecta, utiliza «Inspeccionar página». Las pantallas intermedias no disparan avisos. El lector finaliza al primer resultado reconocido, cambio de origen/permiso, caducidad, cierre o invalidación del intento. Desmarcar la preferencia lo detiene.
5. Con un nuevo resultado o error el panel conserva su lógica existente de recordatorios, no de consultas automáticas. La alarma de 15 minutos solo limpia la lectura temporal. La notificación no contiene datos del solicitante. No se registra una reserva ni se afirma disponibilidad vigente de una cita concreta.

Se han añadido pruebas sintéticas del service worker, clasificación, permisos temporales, caducidad, aviso único y apertura del resultado en el popup. Pasan 75 pruebas Node locales. Pendiente de verificar en Chrome/Windows real la API de notificación y la disponibilidad positiva del portal; no se ha consultado ni reservado ninguna cita durante las pruebas.
