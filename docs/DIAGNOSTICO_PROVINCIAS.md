# Diagnóstico de provincias — 18/12/2026

El usuario pidió ampliar la búsqueda más allá de Zaragoza para localizar una respuesta real positiva y continuar la integración sin Cl@ve. Se consultó el índice público de terceros de CitaEx (https://citaex.com/disponibilidad-citas), incluido su JSON enlazado explícitamente (https://api.citaex.com/api/availability-index). El índice recuperado mediante búsqueda web estaba actualizado el 18/12/2026 y contenía 3087 detecciones agregadas de 51 provincias, no citas reservables en tiempo real.

Se ejecutó `rankHistoricalProvinces` sobre los campos de provincia/trámite/recuento/última detección del JSON recuperado, cruzados con las 52 provincias del directorio local. Para toma de huellas se encontraron registros en 29. Las primeras por última detección publicada son:

| Provincia | Detecciones acumuladas de huellas | Última detección (marca textual del índice; no hora de cita) |
| --- | ---: | --- |
| Toledo | 75 | 2026-12-18 07:30:09 |
| Madrid | 823 | 2026-12-18 07:20:28 |
| Alicante | 240 | 2026-12-17 10:00:11 |
| Murcia | 48 | 2026-12-15 06:52:19 |
| Burgos | 71 | 2026-12-14 16:13:05 |
| Valladolid | 71 | 2026-12-14 06:25:01 |

Zaragoza no tiene dato de huellas en ese índice: no significa que no haya citas. El canal público enlazado desde https://citaex.com/alertas también publicó detecciones en Majadahonda y Talavera de la Reina: https://t.me/s/extranjeria_citaex. No proporciona fechas y horas concretas de las citas, ni confirmación de disponibilidad sin Cl@ve. No se han enviado datos personales, no se ha contactado a soporte ni a terceros, no se han intentado reservas.

## Uso interno
`node local-engine/province-diagnostics.mjs huellas` consulta una vez el índice público, ordena las 52 provincias por la última detección del trámite y devuelve solo el diagnóstico. Es un módulo independiente: no se activa en el panel, no lanza alertas por supuestas citas, no abre ni envía solicitudes al portal ICP+, ni transforma un registro histórico en disponibilidad. Las marcas de tiempo se comparan como texto ISO del proveedor, sin atribuirles zona horaria no documentada.

Se probó el parser contra los datos recuperados en la búsqueda web y se añadieron pruebas de transporte con respuestas aisladas. No se ha verificado el GET directo del proceso Node contra el endpoint externo (restricción de red de este entorno); tampoco se ha obtenido una respuesta oficial con fecha/hora de cita actual. El origen real del programador continúa desactivado y no se distribuye una nueva versión.

Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs`: 105 pasan.
