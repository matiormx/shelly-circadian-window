/** JavaScript del navegador (se sirve tal cual en /app.js). */
export const CLIENT_JS = `
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var token = "";
  var map = null;
  var marker = null;

  function store(area, value) {
    try {
      if (value === undefined) return area().getItem("apiToken");
      if (value === null) area().removeItem("apiToken");
      else area().setItem("apiToken", value);
    } catch (e) { /* almacenamiento bloqueado */ }
    return null;
  }
  var local = function () { return window.localStorage; };
  var session = function () { return window.sessionStorage; };

  function say(text) { $("message").textContent = text; }

  async function api(method, path, body) {
    var headers = { Authorization: "Bearer " + token };
    if (body) headers["Content-Type"] = "application/json";
    var response = await fetch(path, {
      method: method, headers: headers, body: body ? JSON.stringify(body) : undefined
    });
    var data = await response.json();
    if (!response.ok) {
      var error = new Error(data.detalle || data.error || "HTTP " + response.status);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function setPoint(lat, lon, zoom) {
    var point = L.latLng(lat, lon).wrap();
    $("lat").value = point.lat.toFixed(4);
    $("lon").value = point.lng.toFixed(4);
    if (!marker) {
      marker = L.marker(point, { draggable: true }).addTo(map);
      marker.on("dragend", function () {
        var p = marker.getLatLng();
        setPoint(p.lat, p.lng);
        say("Punto movido. Pulsa Guardar ubicación.");
      });
    } else {
      marker.setLatLng(point);
    }
    if (zoom) map.setView(point, zoom);
  }

  function createMap() {
    if (map) return;
    map = L.map("map").setView([40, -3], 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.on("click", function (event) {
      setPoint(event.latlng.lat, event.latlng.lng);
      say("Punto elegido. Pulsa Guardar ubicación.");
    });
  }

  function light(state) {
    if (!state) return "-";
    return state.on ? "encendido al " + state.brightness + "%" : "apagado";
  }

  function row(term, value) {
    var dt = document.createElement("dt");
    var dd = document.createElement("dd");
    dt.textContent = term;
    dd.textContent = value;
    $("status").append(dt, dd);
  }

  async function refresh() {
    var data = await api("GET", "/status");
    var now = data.now;
    $("status").textContent = "";
    if (now.solar) row("Sol", now.solar.elevation + "\\u00b0 de elevación");
    if (now.weather) {
      row("Tiempo", now.weather.source === "sin-datos"
        ? "sin datos"
        : "nubes " + now.weather.cloudCover + "%" +
          (now.weather.condition === "seco" ? "" : ", " + now.weather.condition));
    }
    if (now.target) row("Objetivo", light(now.target));
    if (now.actual) row("Dimmer", now.actual.online ? light(now.actual) : "desconectado");
    row("Decisión", now.reason + (now.error ? ": " + now.error : ""));
    if (now.override) {
      row("Manual hasta", now.override.until
        ? new Date(now.override.until).toLocaleString("es")
        : "el próximo amanecer o anochecer");
    }
  }

  var SECRETS = ["authKey", "password", "accessClientId", "accessClientSecret"];

  function showMode() {
    var mode = $("mode").value;
    document.querySelectorAll("[data-mode]").forEach(function (block) {
      block.hidden = block.getAttribute("data-mode") !== mode;
    });
  }

  async function loadShelly() {
    var data = await api("GET", "/api/shelly");
    Object.keys(data.values).forEach(function (key) { $(key).value = data.values[key]; });
    SECRETS.forEach(function (key) {
      $(key).value = "";
      $(key).placeholder = data.saved[key] ? "guardada (vacío = no cambiar)" : "";
    });
    showMode();
    return data;
  }

  var LIGHT = ["cloud", "rain", "storm"];

  function showValue(id) { $(id + "Value").textContent = $(id).value; }

  async function loadLight() {
    var data = await api("GET", "/api/light");
    LIGHT.forEach(function (id) { $(id).value = data[id]; showValue(id); });
  }

  async function open() {
    var location = (await api("GET", "/api/location")).location;
    $("login").hidden = true;
    $("panel").hidden = false;
    var shelly = await loadShelly();
    await loadLight();
    createMap();
    map.invalidateSize();
    if (location) {
      setPoint(location.latitude, location.longitude, 11);
      say("");
    } else {
      say("Aún no hay ubicación: márcala en el mapa y guárdala.");
    }
    if (!shelly.configured) {
      $("status").textContent = "";
      say(shelly.problem + ". Rellena los datos del Shelly y guarda.");
      return;
    }
    await refresh();
  }

  function logout(text) {
    token = "";
    store(local, null);
    store(session, null);
    $("token").value = "";
    $("panel").hidden = true;
    $("login").hidden = false;
    say(text || "");
  }

  async function guard(button, task) {
    if (button) button.disabled = true;
    try {
      await task();
    } catch (error) {
      if (error.status === 401) logout("Contraseña incorrecta.");
      else say(error.message);
    } finally {
      if (button) button.disabled = false;
    }
  }

  $("login").addEventListener("submit", function (event) {
    event.preventDefault();
    token = $("token").value.trim();
    guard(null, async function () {
      await open();
      store($("remember").checked ? local : session, token);
    });
  });

  $("mode").addEventListener("change", showMode);

  $("shelly").addEventListener("submit", function (event) {
    event.preventDefault();
    var body = {};
    ["mode", "server", "deviceId", "localUrl", "gen"].concat(SECRETS).forEach(function (key) {
      body[key] = $(key).value.trim();
    });
    guard(event.submitter, async function () {
      await api("PUT", "/api/shelly", body);
      await loadShelly();
      say("Shelly guardado. Puede tardar un minuto en aplicarse; pulsa Actualizar para comprobarlo.");
    });
  });

  $("locate").addEventListener("click", function () {
    if (!navigator.geolocation) return say("Este navegador no permite obtener la ubicación.");
    var button = this;
    button.disabled = true;
    say("Buscando tu ubicación...");
    navigator.geolocation.getCurrentPosition(
      function (position) {
        button.disabled = false;
        setPoint(position.coords.latitude, position.coords.longitude, 13);
        say("Ubicación encontrada (precisión " + Math.round(position.coords.accuracy) +
          " m). Pulsa Guardar ubicación.");
      },
      function (error) {
        button.disabled = false;
        say(error.code === 1
          ? "Permiso de ubicación denegado. Marca el punto en el mapa."
          : "No se pudo obtener la ubicación. Marca el punto en el mapa.");
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });

  ["lat", "lon"].forEach(function (id) {
    $(id).addEventListener("change", function () {
      var lat = parseFloat($("lat").value);
      var lon = parseFloat($("lon").value);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) setPoint(lat, lon, 11);
    });
  });

  $("save").addEventListener("click", function () {
    var lat = parseFloat($("lat").value);
    var lon = parseFloat($("lon").value);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return say("Coordenadas no válidas.");
    guard(this, async function () {
      await api("PUT", "/api/location", { latitude: lat, longitude: lon });
      say("Ubicación guardada. Se aplica en el próximo ciclo.");
      await refresh();
    });
  });

  LIGHT.concat("manual").forEach(function (id) {
    $(id).addEventListener("input", function () { showValue(id); });
  });

  $("saveLight").addEventListener("click", function () {
    var body = {};
    LIGHT.forEach(function (id) { body[id] = Number($(id).value); });
    guard(this, async function () {
      await api("PUT", "/api/light", body);
      say("Atenuación guardada. Se aplica en el próximo ciclo.");
    });
  });

  [["manualSet", true], ["manualOff", false]].forEach(function (action) {
    $(action[0]).addEventListener("click", function () {
      var body = action[1] ? { on: true, brightness: Number($("manual").value) } : { on: false };
      guard(this, async function () {
        var result = await api("POST", "/api/manual", body);
        if (result.action !== "set") {
          say("No se pudo: " + (result.error || result.reason));
          return;
        }
        var until = result.override.until
          ? "hasta " + new Date(result.override.until).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" }) +
            " o el próximo amanecer o anochecer"
          : "hasta el próximo amanecer o anochecer";
        say("Manual " + until + ".");
      });
    });
  });

  $("refresh").addEventListener("click", function () { guard(this, refresh); });
  $("logout").addEventListener("click", function () { logout(); });
  [["run", "/run", "Ciclo ejecutado."], ["resume", "/resume", "Control automático recuperado."]]
    .forEach(function (action) {
      $(action[0]).addEventListener("click", function () {
        guard(this, async function () {
          var result = await api("POST", action[1]);
          say(result.action === "error" || result.action === "skip"
            ? "No se pudo: " + result.reason
            : action[2]);
          await refresh();
        });
      });
    });

  var saved = store(session) || store(local);
  if (saved) {
    token = saved;
    guard(null, open);
  }
})();
`;
