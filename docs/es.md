# DasWetter

Las previsiones meteorológicas de [DasWetter.com](https://www.daswetter.com) en Gladys: el tiempo actual, las próximas horas y los próximos 5 días. DasWetter se convierte en el proveedor meteorológico de Gladys: el widget del tiempo del panel, el asistente y las escenas meteorológicas usan sus previsiones.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **DasWetter** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Obtener una clave de API

DasWetter.com pertenece a Meteored, cuya API proporciona las previsiones.

1. Cree una cuenta gratuita en el [panel de Meteored](https://dashboard.meteored.com/de/login).
2. Active la API y copie la clave de API que aparece.

El plan gratuito permite 50 peticiones al día (20 de ellas búsquedas de lugar), 10 lugares al mes, 5 días de previsión diaria y 24 horas de previsión por horas. La integración guarda la previsión en caché y recuerda el lugar encontrado: con los ajustes por defecto, hace unas 32 peticiones al día.

## Configuración

En la pestaña **Configuración** de la integración:

- **Clave de API**: la clave del panel de Meteored.
- **Ciudad**: el lugar de la previsión, por ejemplo `Madrid`.
- **Código postal** (opcional): acota la búsqueda.
- **Región o país** (opcional): distingue lugares con el mismo nombre o el mismo código postal, por ejemplo `Andalucía` o `España`.
- **Intervalo de actualización**: minutos entre dos descargas de la previsión por horas (60 por defecto, 30 como mínimo). La previsión diaria se descarga tres veces menos a menudo.
- **Horizonte de alertas** y **umbral de probabilidad de lluvia**: ajustan el disparador «Tiempo previsto» (ver más abajo).

Guarde y haga clic en **Probar la conexión**: el mensaje muestra el lugar encontrado, el tiempo actual y el número de peticiones del día. Si el lugar no es el correcto, añada el código postal o la región.

DasWetter hace previsiones para un lugar con nombre: las coordenadas de sus casas en Gladys no se usan, todas reciben la previsión del lugar configurado.

## Escenas y paneles

- **Disparador «Tiempo previsto (DasWetter)»**: se activa cuando se prevé lluvia, nieve, tormenta o helada en las próximas horas (el horizonte de alertas, 3 horas por defecto). Filtre por el tiempo que desee. Variables: el tiempo (`rain`, `snow`, `thunderstorm`, `frost`), la hora prevista, el plazo en horas, la probabilidad de precipitación, la temperatura, la precipitación y el lugar. Se envía un solo evento cuando el tiempo entra en el horizonte, no en cada comprobación; tras un reinicio, la primera comprobación no activa nada.
- **Acción «Obtener la previsión de DasWetter»**: la previsión de un día (hoy a dentro de 4 días) para las siguientes acciones de la escena: condición, descripción, temperaturas mínima y máxima (°C), precipitación (mm), probabilidad de precipitación (%), viento y rachas (km/h), índice UV, lugar. Por ejemplo: no regar si la probabilidad de lluvia de hoy supera el 60 %.
- **Acción «Actualizar la previsión de DasWetter»**: descarga la previsión ahora mismo (como máximo cada 5 minutos).
- **Widget «Previsión de DasWetter»**: la temperatura, la probabilidad de lluvia de hoy y el viento actuales, la curva de las próximas horas, los próximos 5 días, un botón **Actualizar** y un enlace a la página de DasWetter.com del lugar.

El widget del tiempo de Gladys y las acciones y disparadores meteorológicos de Gladys también usan DasWetter en cuanto la integración está instalada.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-daswetter/issues).
