/** HTML y CSS del dashboard. No contienen secretos: los datos se piden con el token. */
const LEAFLET = "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist";

export const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ventana solar</title>
<link rel="stylesheet" href="${LEAFLET}/leaflet.css"
  integrity="sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H" crossorigin="">
<link rel="stylesheet" href="/app.css">
</head>
<body>
<main>
  <h1>Ventana solar</h1>

  <form id="login">
    <label for="token">Contraseña (API_TOKEN)</label>
    <input id="token" type="password" autocomplete="current-password" required>
    <label class="inline"><input id="remember" type="checkbox" checked> Recordar en este dispositivo</label>
    <button type="submit">Entrar</button>
  </form>

  <p id="message" role="status"></p>

  <div id="panel" hidden>
    <section>
      <h2>Shelly</h2>
      <form id="shelly">
        <label>Conexión
          <select id="mode">
            <option value="cloud">Shelly Cloud (lo más fácil)</option>
            <option value="local">Local o túnel</option>
          </select>
        </label>
        <div data-mode="cloud">
          <label>Servidor <input id="server" placeholder="shelly-XX-eu.shelly.cloud" autocapitalize="off"></label>
          <label>Clave de autorización <input id="authKey" type="password" autocomplete="off"></label>
          <label>ID del dispositivo <input id="deviceId" autocapitalize="off"></label>
          <p class="hint">App Shelly: Ajustes de usuario &gt; Authorization cloud key (servidor y clave).
          El ID está en la información del dispositivo.</p>
        </div>
        <div data-mode="local">
          <label>URL pública del Shelly <input id="localUrl" placeholder="https://shelly.tudominio.com" autocapitalize="off"></label>
          <label>Generación
            <select id="gen">
              <option value="2">Gen2, Gen3 o Gen4</option>
              <option value="1">Gen1 (Dimmer 1/2)</option>
            </select>
          </label>
          <label>Contraseña del Shelly (si tiene) <input id="password" type="password" autocomplete="off"></label>
          <label>Cloudflare Access Client ID (opcional) <input id="accessClientId" autocomplete="off"></label>
          <label>Cloudflare Access Client Secret (opcional) <input id="accessClientSecret" type="password" autocomplete="off"></label>
        </div>
        <button type="submit" class="primary">Guardar Shelly</button>
      </form>
    </section>

    <section>
      <h2>Ubicación</h2>
      <p>Pulsa en el mapa, arrastra el marcador o usa tu posición.</p>
      <div id="map"></div>
      <div class="row">
        <label>Latitud <input id="lat" type="number" step="any" min="-90" max="90"></label>
        <label>Longitud <input id="lon" type="number" step="any" min="-180" max="180"></label>
      </div>
      <div class="row">
        <button type="button" id="locate">Usar mi ubicación actual</button>
        <button type="button" id="save" class="primary">Guardar ubicación</button>
      </div>
    </section>

    <section>
      <h2>Brillo manual</h2>
      <label>Brillo: <output id="manualValue">50</output>%
        <input id="manual" type="range" min="1" max="100" value="50"></label>
      <div class="row">
        <button type="button" id="manualSet" class="primary">Aplicar brillo</button>
        <button type="button" id="manualOff">Apagar</button>
        <button type="button" id="resume">Volver a automático</button>
      </div>
    </section>

    <section>
      <h2>Cuánto atenúa el tiempo</h2>
      <label>Cielo cubierto: <output id="cloudValue"></output>%
        <input id="cloud" type="range" min="0" max="80" step="5"></label>
      <label>Lluvia o nieve: <output id="rainValue"></output>%
        <input id="rain" type="range" min="0" max="80" step="5"></label>
      <label>Tormenta: <output id="stormValue"></output>%
        <input id="storm" type="range" min="0" max="80" step="5"></label>
      <div class="row">
        <button type="button" id="saveLight" class="primary">Guardar atenuación</button>
      </div>
    </section>

    <section>
      <h2>Estado</h2>
      <dl id="status"></dl>
      <div class="row">
        <button type="button" id="refresh">Actualizar</button>
        <button type="button" id="run">Ejecutar ahora</button>
        <button type="button" id="logout">Salir</button>
      </div>
    </section>
  </div>
</main>
<script src="${LEAFLET}/leaflet.js"
  integrity="sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH" crossorigin=""></script>
<script src="/app.js"></script>
</body>
</html>`;

export const CSS = `
:root { color-scheme: light dark; --line: #8886; --accent: #d97706; }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, sans-serif; }
main { max-width: 640px; margin: 0 auto; padding: 16px; }
h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 24px; }
label { display: block; flex: 1; }
label.inline, label.inline input { display: inline; width: auto; }
input, button, select { font: inherit; padding: 10px; border: 1px solid var(--line); border-radius: 8px; }
input:not([type=checkbox]), select { width: 100%; }
#shelly label { margin-bottom: 10px; }
.hint { opacity: .7; font-size: .9rem; margin-top: 0; }
button { cursor: pointer; }
button.primary, #login button { background: var(--accent); color: #fff; border-color: var(--accent); }
button:disabled { opacity: .5; cursor: wait; }
#login > * { margin-bottom: 10px; }
#login button { display: block; }
input[type=range] { padding: 0; border: 0; accent-color: var(--accent); }
#map { height: 340px; border: 1px solid var(--line); border-radius: 8px; z-index: 0; }
.row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; }
dt { opacity: .7; } dd { margin: 0; }
#message:empty { display: none; }
#message { padding: 8px 12px; border-left: 4px solid var(--accent); }
[hidden] { display: none !important; }
`;
