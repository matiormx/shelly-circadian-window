# shelly-circadian-window

Una "ventana" de luz solar para sótanos y habitaciones sin luz natural. Un Cloudflare Worker
ajusta cada 5 minutos un Shelly Dimmer según la posición del sol y las nubes de tu zona,
y se aparta si cambias la luz a mano.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/matiormx/shelly-circadian-window)

## Monta el tuyo

### 1. Antes de empezar
- Una cuenta de [Cloudflare](https://dash.cloudflare.com/sign-up) y otra de GitHub o GitLab.
- Un Shelly Dimmer instalado y funcionando en la app de Shelly.
- Los datos de tu Shelly (modo cloud):
  - **Server** y **Auth key**: app Shelly > Ajustes de usuario > *Authorization cloud key*.
  - **Device ID**: en la información del dispositivo.
- Una contraseña de 6 caracteres o más para el dashboard (evita las típicas como `123456`).

> La *Auth key* permite controlar todos tus Shelly. No la compartas ni la subas a git.

### 2. Pulsa el botón
Cloudflare copia este repo a tu cuenta, **crea el almacén KV**, te pide los datos,
despliega el Worker y activa el cron. No hay que editar ningún archivo.

| Campo | Qué poner |
|---|---|
| `API_TOKEN` | Tu contraseña |
| `SHELLY_SERVER`, `SHELLY_AUTH_KEY`, `SHELLY_DEVICE_ID` | Datos de Shelly Cloud |
| `SHELLY_LOCAL_URL`, `SHELLY_PASSWORD`, `CF_ACCESS_*` | `-` si usas modo cloud |

### 3. Elige tu ubicación en el dashboard
Abre la dirección `*.workers.dev` que te da Cloudflare, entra con tu `API_TOKEN` y:

1. Pulsa **Usar mi ubicación actual**, o marca tu casa en el mapa.
2. Pulsa **Guardar ubicación**.

Sin ubicación el Worker no toca la luz. Al guardarla, el siguiente ciclo **toma el control del
dimmer**. Para probar sin tocar la luz, pon `DRY_RUN` a `true` durante la instalación.

El dashboard muestra además la elevación solar, las nubes, el estado del dimmer y permite
ejecutar un ciclo o volver a automático tras un cambio manual.

### Si algo falla
| Síntoma | Causa probable |
|---|---|
| `503 API_TOKEN sin configurar...` | Contraseña de ejemplo o de menos de 6 caracteres |
| `429 demasiados intentos` | Más de 20 llamadas en un minuto; espera un poco |
| `401 no autorizado` | El token de la cabecera no coincide |
| `sin-ubicacion` | Guarda la ubicación en el dashboard |
| `Falta la variable ...` | Secreto sin rellenar o con `-` en un campo necesario |
| `Shelly Cloud HTTP 401` | Auth key o server incorrectos |
| `dispositivo-offline` | El Shelly no está conectado a Shelly Cloud |
| La luz no cambia | Mira «Decisión» en el dashboard: puede haber una anulación manual |

### Cambiar ajustes
- **Secretos:** panel de Cloudflare > tu Worker > Settings > Variables and Secrets.
- **Resto de opciones** (curva, nubes, anulación...): edita `wrangler.toml` en *tu* copia del repo
  y haz commit. No las cambies en el panel: el siguiente despliegue las sobrescribe.
- Tu copia es independiente: las mejoras de este repo no te llegan solas.

## Instalación manual (alternativa al botón)
```bash
git clone https://github.com/matiormx/shelly-circadian-window
cd shelly-circadian-window
npm install
npx wrangler login
npm run deploy                        # crea el KV y el cron
npx wrangler secret put API_TOKEN     # repite con los SHELLY_*
```

## Modo local / túnel
Pon `SHELLY_MODE="local"` y `SHELLY_GEN`. Un Worker no llega a las IP de tu red: necesitas
una URL pública, por ejemplo un Cloudflare Tunnel hacia `http://IP_DEL_SHELLY`, protegido con
Cloudflare Access (service token) y/o la contraseña del Shelly. **No lo expongas abierto.**
El túnel no lo crea el botón.

## API
El dashboard está en `/`. La API requiere `Authorization: Bearer <API_TOKEN>`.
`GET` y `PUT /api/location` leen y guardan `{ "latitude": …, "longitude": … }`.

```bash
curl -H "Authorization: Bearer $TOKEN" $URL/status            # diagnóstico, no toca nada
curl -X POST -H "Authorization: Bearer $TOKEN" $URL/run       # ejecuta un ciclo (respeta anulación)
curl -X POST -H "Authorization: Bearer $TOKEN" $URL/resume    # borra la anulación y aplica ya
```

## Anulación manual
El Worker compara el estado real con su última orden. Si difieren (encendido/apagado, o brillo
por encima de `BRIGHTNESS_TOLERANCE`), se aparta:

- `timer`: durante `MANUAL_GRACE_MINUTES`.
- `cycle`: hasta el siguiente cambio noche/día.
- `either` (por defecto): lo que ocurra antes.

Un nuevo ajuste durante la anulación reinicia el plazo. La detección ocurre en el siguiente
ciclo (máx. 5 min) y siempre antes de escribir.

## Cosas a tener en cuenta
- En el **primer arranque** toma el control, esté como esté el dimmer.
- Desactiva en el Shelly modo noche, horarios, auto-on/off y "restaurar último estado" raro:
  cualquier cambio que no haga el Worker cuenta como manual.
- Si encienden y devuelven el dimmer al mismo valor entre dos ciclos, no se detecta.
- Un arranque del Shelly tras un corte (`source: "init"`) no cuenta como manual.
- `TRANSITION_SECONDS` solo se aplica en modo local.
- La API Cloud admite 1 petición/segundo (el cliente lo respeta dentro de cada ejecución).
- Open-Meteo gratuito es solo para uso no comercial (datos CC BY 4.0).
- KV es de consistencia eventual: tras `/resume`, un cron muy próximo podría leer estado antiguo.

## Estructura
| Archivo | Función |
|---|---|
| `src/index.js` | Handlers `scheduled` (cron) y `fetch` |
| `src/http.js` | Dashboard y API protegida con token |
| `src/dashboard/` | Página, estilos y script del dashboard |
| `src/location.js` | Ubicación guardada en KV |
| `src/controller.js` | Orquestación de un ciclo |
| `src/solar.js` | Elevación solar (NOAA) |
| `src/brightness.js` | Curva de brillo y atenuación por nubes |
| `src/weather.js` | Open-Meteo con caché y fallback |
| `src/override.js` | Anulación manual |
| `src/state.js` | Estado en KV |
| `src/config.js` | Validación de variables |
| `src/shelly/` | Clientes Cloud y local (Gen1 / Gen2+, Digest SHA-256) |
