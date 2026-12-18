# Desarrollo del lector y transporte (18/12/2026)

No se ha enviado ninguna consulta a soporte técnico, y no se modifica la versión instalada. Esta rama de desarrollo no es un instalador ni una actualización de producción.

## Lector de página

El lector de ICP+ devuelve fechas ISO y horas de opciones de cita visibles y activas cuando hay un encabezado inequívoco de selección/disponibilidad. Rechaza fechas imposibles, opciones desactivadas, ocultas, ambiguas y resultados condicionados a Cl@ve. No devuelve textos de etiquetas, valores de formularios, nombres, NIE ni tokens. La notificación local de lectura pasiva exige evidencia estructurada y muestra la primera fecha/hora observada, no una confirmación de reserva.

Se conserva el flujo de navegación manual de la extensión 0.9.0. No se pulsa Solicitar cita, no se hace recarga automática, ni se solicita identificación digital, ni se generan consultas repetitivas al portal desde el lector.

## Transporte independiente

El nuevo módulo `local-engine/public-feed.mjs` conecta el programador con una fuente JSON de disponibilidad de solo lectura que se haya documentado y revisado. Es un contrato interno, **no una API de ICP+**. El transporte prepara una solicitud GET con criterios no personales, sin cookies, identificación digital ni credenciales, no sigue redirecciones, limita el cuerpo recibido y detiene el ciclo ante rechazo, error o resultado no reconocido. El origen concreto aún no está configurado. No se admite URL proporcionada por un expediente del usuario.

Se ha probado una solicitud HTTP real con una fuente de prueba aislada en localhost; los datos que devuelve esa fuente son ficticios. El modo de producción sigue en SOURCE_UNAVAILABLE: no existe aún una conexión real de disponibilidad verificada y no se sustituye por datos ficticios. No se instala ni publica una nueva versión.

## Pruebas

`node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs` — 97 pruebas locales.
Las pruebas de navegador Playwright se intentaron, pero el ejecutable interno de Chromium no estaba disponible. No se ha verificado el comportamiento de estas nuevas funciones en el navegador Windows del usuario ni contra una página positiva real.

El proyecto conserva sus archivos de clientes cifrados. No se copia ni ejecuta código de CITA_CLIENT. No se incluyen mecanismos para eludir controles de acceso, CAPTCHAs, límites de tráfico o reservas.
