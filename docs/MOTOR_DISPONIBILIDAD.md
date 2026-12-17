# Cita Clara — motor de disponibilidad (rama de desarrollo, 18/12/2026)

## Estado real: SOURCE_UNAVAILABLE

La versión instalada y la interfaz permanecen intactas. Esta fase añade un programador independiente, pero **no se conecta aún al portal ICP+**. No constituye una versión para descargar o instalar. No se reutiliza el código del programa comercial aportado.

La interfaz oficial de usuario y la consulta manual sin identificación digital se han comprobado visualmente con el usuario. La configuración de integraciones verificadas del monitor anterior está vacía. La prueba anterior desde GitHub Actions no obtuvo una respuesta de la entrada ICP+. No se ha identificado una interfaz de disponibilidad documentada y autorizada para consultas periódicas.

La ayuda oficial sobre cita previa explica que la disponibilidad depende de cada oficina, y ofrece un canal para incidencias técnicas:
- https://sede.administracionespublicas.gob.es/ayuda/faq/Extranjeria
- https://sede.administracionespublicas.gob.es/ayuda/consulta/extranjeria

## Implementación nueva

- `local-engine/availability-scheduler.mjs`: independiente del simulador y del panel.
- Un único trabajo activo, intervalo mínimo efectivo de diez minutos, nueva consulta después de una respuesta explícita de ausencia de citas sin identificación digital o falta de fecha compatible.
- Las respuestas positivas requieren fechas y horas concretas, criterios exactos, origen esperado y hora de observación vigente. Una señal positiva detiene las consultas y llama al canal de aviso, que aún no está conectado a la interfaz.
- STOP cancela la tarea pendiente y señala la cancelación al adaptador; una respuesta tardía se descarta. El plazo de 45 segundos, rechazo, verificación humana, error o resultado desconocido detienen la tarea. No se superponen consultas.
- Solo criterios de provincia, oficina, trámite y preferencias de fechas/horario; sin datos de identidad u otros datos personales.
- `createProductionScheduler()` no tiene fuente configurada. START devuelve SOURCE_UNAVAILABLE, ni abre el portal, ni inicia un temporizador, ni simula resultados.
- Las pruebas usan únicamente adaptadores de prueba y relojes controlados, no testimonios de disponibilidad real.

## Contrato de la futura integración

Se requiere una fuente de disponibilidad de solo lectura expresamente permitida y documentada para ese uso. Cada adaptador revisado en código deberá implementar `id`, `supports(criteria)` y `check(criteria,{signal})`; debe respetar cancelación, límites y la semántica de las respuestas. Deberá aportar los criterios exactos, origen, momento de observación, si la respuesta corresponde a la vía sin identificación digital y las fechas/horas concretas cuando existan.

No se habilitarán endpoints inferidos, descifrado de código ajeno, evasión de controles, proxies para sortear restricciones, CAPTCHA, reservas automáticas ni presentación de datos personales en GitHub. Este contrato no es una API oficial; es una interfaz interna pendiente de una fuente real.

## Validación antes de entregar una nueva versión

1. Confirmar con el operador oficial que existe una modalidad de consulta de disponibilidad automatizada sin identificación digital y los límites aplicables.
2. Verificar una combinación concreta de provincia, oficina y trámite frente a una página o respuesta oficial actual, incluyendo ausencia inequívoca y disponibilidad con fecha/hora real.
3. Probar una sola comprobación real con los límites autorizados y después una segunda comprobación con el intervalo admitido. Verificar parada, error, ausencia y señal positiva sin reservar.
4. Vincular aviso y control START/STOP al panel existente; verificar notificación real en el equipo del usuario. No publicar ni pedir que reinstale mientras falte la fuente.

Consulta técnica propuesta (no enviada):
> ¿Existe una API o mecanismo oficial documentado y autorizado para consultar periódicamente, en modo de solo lectura, la disponibilidad de citas de extranjería por provincia, oficina y trámite, sin Cl@ve ni certificado digital, sin reservar ni bloquear citas? En caso afirmativo, ¿qué requisitos, permisos y límites de frecuencia se aplican?

## Pruebas

`node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs`

14 pruebas nuevas para la lógica de programación; no se ha realizado ninguna consulta a ICP+ con esta unidad.
