# Cita Clara: flujo integrado de búsqueda (desarrollo)

**No está habilitada la consulta real de ICP+.** No se ha configurado una fuente de disponibilidad real verificada. No se ha enviado ninguna consulta a soporte técnico ni se publica una versión instalable.

## Flujo integrado
El panel local muestra un buscador asociado a la ficha guardada. Si el motor confirma una fuente disponible, el botón «Buscar cita» inicia un trabajo único con sus criterios (provincia, oficina, procedimiento, intervalo de fechas). El servidor local recibe únicamente los criterios y un identificador aleatorio de trabajo; el vínculo al cliente se guarda en el expediente cifrado. No se envían nombre, NIE, correo ni teléfono al motor. No se amplía una localidad concreta a toda una provincia.

El estado del trabajo, última consulta, próxima consulta y posibles fechas se muestran en el panel. El motor controla la consulta de disponibilidad cada diez minutos después de un resultado negativo, sin solapar consultas; la consulta de estado en el navegador es exclusivamente local. Si hay fechas reales y posteriores al momento de la observación que coinciden con los criterios, el motor detiene las consultas y activa el canal de aviso sonoro. No reserva ni autentica con Cl@ve. Rechazo, CAPTCHA, error o respuesta desconocida detienen el motor; no se confunden con ausencia de citas.

El aviso de disponibilidad tiene un sonido diferente del recordatorio de revisión manual. El motor intenta un aviso fijo de Windows (PowerShell/Console.Beep); el navegador intenta audio si está habilitado en el gesto de inicio. El sonido de Windows no ha sido comprobado en el equipo del usuario. Mantener el servidor local ejecutándose es necesario; el trabajo no persiste al reiniciar el servidor. La interfaz de seguimiento manual se mantiene aparte.

## Estado actual y pruebas
Sin una fuente conectada, el panel lo indica, deshabilita START y el API devuelve SOURCE_UNAVAILABLE: no existe búsqueda, ni falsa cita, ni alerta de disponibilidad. El origen real debe verificarse antes de habilitar o distribuir esta integración. No se ofrece reserva, evasión de controles ni autenticación digital.

Pruebas: `node --test extension/*.test.cjs local-engine/*.test.mjs site/*.test.mjs` — 102 pasan. Las pruebas de consultas y avisos emplean fuentes sintéticas de test aisladas; la prueba HTTP usa solamente localhost. No se ha demostrado una consulta positiva en ICP+ ni reproducción en Windows.
