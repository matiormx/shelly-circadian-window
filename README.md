# shelly-circadian-window

Simula una ventana de luz solar controlando un Shelly Dimmer desde un Cloudflare Worker.

## Estructura
| Archivo | Función |
|---|---|
| `src/index.js` | Handlers `scheduled` (cron) y `fetch` |
| `src/http.js` | API protegida con token |
| `src/controller.js` | Orquestación de un ciclo |
| `src/solar.js` | Elevación solar (NOAA) |
| `src/brightness.js` | Curva de brillo y atenuación por nubes |
| `src/weather.js` | Open-Meteo con caché y fallback |
| `src/override.js` | Anulación manual |
| `src/state.js` | Estado en KV |
| `src/config.js` | Validación de variables |
| `src/shelly/` | Clientes Cloud y local (Gen1 / Gen2+, Digest SHA-256) |

## Despliegue
```bash
npm install
npx wrangler login
npx wrangler kv namespace create STATE      # copia el id en wrangler.toml

npx wrangler secret put API_TOKEN           # genera uno: openssl rand -hex 32
npx wrangler secret put LATITUDE            # p. ej. 40.4168
npx wrangler secret put LONGITUDE           # p. ej. -3.7038
```

**Modo cloud** (`SHELLY_MODE="cloud"`). Server y clave: app Shelly > Ajustes de usuario >
Authorization cloud key. El Device ID está en la información del dispositivo.
```bash
npx wrangler secret put SHELLY_SERVER
npx wrangler secret put SHELLY_AUTH_KEY
npx wrangler secret put SHELLY_DEVICE_ID
```

**Modo local/túnel** (`SHELLY_MODE="local"` y `SHELLY_GEN` en `wrangler.toml`).
Un Worker no llega a IPs de tu LAN: necesitas una URL pública, p. ej. un Cloudflare Tunnel
hacia `http://IP_DEL_SHELLY`. Protégelo con Cloudflare Access (service token) y/o la
contraseña del Shelly. No lo expongas abierto.
```bash
npx wrangler secret put SHELLY_LOCAL_URL
npx wrangler secret put SHELLY_PASSWORD          # opcional
npx wrangler secret put CF_ACCESS_CLIENT_ID      # opcional
npx wrangler secret put CF_ACCESS_CLIENT_SECRET  # opcional
```

Recomendado: primero con `DRY_RUN="true"` en `wrangler.toml`, revisa `/status`, y luego:
```bash
npm test
npx wrangler deploy
npx wrangler tail     # logs en vivo
```

## API
Todas requieren `Authorization: Bearer <API_TOKEN>`.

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
