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
      <h2>Estado</h2>
      <dl id="status"></dl>
      <div class="row">
        <button type="button" id="refresh">Actualizar</button>
        <button type="button" id="run">Ejecutar ahora</button>
        <button type="button" id="resume">Volver a automático</button>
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
input, button { font: inherit; padding: 10px; border: 1px solid var(--line); border-radius: 8px; }
input:not([type=checkbox]) { width: 100%; }
button { cursor: pointer; }
button.primary, #login button { background: var(--accent); color: #fff; border-color: var(--accent); }
button:disabled { opacity: .5; cursor: wait; }
#login > * { margin-bottom: 10px; }
#login button { display: block; }
#map { height: 340px; border: 1px solid var(--line); border-radius: 8px; z-index: 0; }
.row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; }
dt { opacity: .7; } dd { margin: 0; }
#message:empty { display: none; }
#message { padding: 8px 12px; border-left: 4px solid var(--accent); }
[hidden] { display: none !important; }
`;
