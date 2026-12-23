// Utilidades compartidas: fecha de España, desbloqueo, progreso.

// ---------- Partida en la nube (Firebase) ----------
// El progreso de Lucía se guarda también en Firebase para que móvil y ordenador compartan partida.
// Nunca se sube nada en modo prueba (localhost o #llave=…): así las pruebas de Alberto no pisan la partida de Lucía.
(function () {
  const NUBE = "https://sorpresa-lucia-default-rtdb.europe-west1.firebasedatabase.app/partidas/pYCEThlasqx4EWxWxmbKGqvu/claves";
  const CLAVES = ["universo-lucia-v1", "universo-friendsSave", "colorear-lienzo-v1", "colorear-puente-v1", "universo-friendsSonido"];
  const META = "universo-nube-meta";   // { clave: milisegundos de la última escritura local }
  const ls = window.localStorage; if (!ls) return;
  const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
  const leerJ = (k, d) => { try { return JSON.parse(get.call(ls, k)) ?? d; } catch (e) { return d; } };
  const LOCAL = location.protocol === "file:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const prueba = () => LOCAL || /^#llave/.test(location.hash) || !!leerJ("universo-lucia-v1", {}).llave;
  if (prueba()) { window.UniversoNube = { activa: false }; return; }

  const meta = () => leerJ(META, {});
  const limpiar = (k, v) => {   // lo que nunca se sube
    if (k !== "universo-lucia-v1" || v == null) return v;
    try { const o = JSON.parse(v); delete o.llave; return JSON.stringify(o); } catch (e) { return v; }
  };
  const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
  // Mezcla dos versiones sin perder progreso de ninguna: la más reciente manda, pero lo conseguido se suma.
  function mezclar(k, vLoc, tLoc, vNube, tNube) {
    if (vLoc == null) return vNube; if (vNube == null) return vLoc;
    let a, b; try { a = JSON.parse(vLoc); b = JSON.parse(vNube); } catch (e) { return tNube > tLoc ? vNube : vLoc; }
    const [nuevo, viejo] = tNube > tLoc ? [b, a] : [a, b];
    if (k === "universo-lucia-v1" && nuevo && viejo && typeof nuevo === "object") {
      const r = { ...viejo, ...nuevo };
      r.hechos = { ...(viejo.hechos || {}), ...(nuevo.hechos || {}) };
      for (const d in r.hechos) r.hechos[d] = Math.min(viejo.hechos?.[d] ?? Infinity, nuevo.hechos?.[d] ?? Infinity);
      if (viejo.refranes && nuevo.refranes) r.refranes = viejo.refranes.fecha < nuevo.refranes.fecha ? viejo.refranes : nuevo.refranes;
      if (Array.isArray(viejo.descubiertos) || Array.isArray(nuevo.descubiertos)) r.descubiertos = union(viejo.descubiertos, nuevo.descubiertos);
      delete r.llave;
      return JSON.stringify(r);
    }
    if (k === "universo-friendsSave" && nuevo && viejo) {
      return JSON.stringify({ ...viejo, ...nuevo, done: union(viejo.done, nuevo.done), score: Math.max(viejo.score || 0, nuevo.score || 0), hintUsed: Math.max(viejo.hintUsed || 0, nuevo.hintUsed || 0) });
    }
    if (k.startsWith("colorear-") && Array.isArray(a) && Array.isArray(b))   // casilla a casilla: pintada si lo está en alguno de los dos
      return JSON.stringify(a.length === b.length ? a.map((v, i) => (v || b[i] ? 1 : 0)) : a.length > b.length ? a : b);
    return tNube > tLoc ? vNube : vLoc;
  }

  const pendientes = new Set(); let tSubir = null;
  function subir(keepalive) {
    clearTimeout(tSubir); tSubir = null;
    if (!pendientes.size) return;
    const m = meta(), cuerpo = {};
    pendientes.forEach((k) => { cuerpo[k] = { v: limpiar(k, get.call(ls, k)), t: m[k] || Date.now() }; });
    const lote = [...pendientes]; pendientes.clear();
    fetch(NUBE + ".json", { method: "PATCH", body: JSON.stringify(cuerpo), keepalive: !!keepalive })
      .then((r) => { if (!r.ok) throw 0; }).catch(() => { lote.forEach((k) => pendientes.add(k)); });
  }
  // Toda escritura de una clave de progreso se apunta para subirla.
  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (this === ls && CLAVES.includes(k) && !prueba()) {
      const m = meta(); m[k] = Date.now(); set.call(ls, META, JSON.stringify(m));
      pendientes.add(k); clearTimeout(tSubir); tSubir = setTimeout(subir, 1200);
    }
  };
  addEventListener("pagehide", () => subir(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") subir(true); });
  addEventListener("online", () => subir());

  // Al abrir: baja lo de la nube y mezcla. Si algo cambia, recarga una vez para que el juego lo vea.
  const abierta = Date.now();
  fetch(NUBE + ".json", { cache: "no-store" }).then((r) => r.ok ? r.json() : Promise.reject()).then((nube) => {
    nube = nube || {}; const m = meta(); let cambio = false;
    for (const k of CLAVES) {
      const loc = get.call(ls, k), n = nube[k];
      const tLoc = m[k] || (loc != null ? 1 : 0), tN = n ? n.t || 0 : 0;
      const final = mezclar(k, loc, tLoc, n ? n.v : null, tN);
      if (final != null && final !== loc) { set.call(ls, k, final); cambio = true; }
      if (final != null && (!n || limpiar(k, final) !== n.v)) { m[k] = Math.max(tLoc, tN, 1); pendientes.add(k); }
    }
    set.call(ls, META, JSON.stringify(m));
    if (pendientes.size) subir();
    window.UniversoNube.lista = true;
    // Recarga solo si acaba de abrir la página (no en mitad de una partida) y una sola vez por visita.
    if (cambio && Date.now() - abierta < 6000 && !sessionStorage.getItem("nube-recargada")) {
      sessionStorage.setItem("nube-recargada", "1"); setTimeout(() => location.reload(), pendientes.size ? 600 : 0);
    }
  }).catch(() => {});
  setTimeout(() => sessionStorage.removeItem("nube-recargada"), 15000);
  window.UniversoNube = { activa: true, lista: false, subir };
})();

(function () {
  const CLAVE = "universo-lucia-v1";
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } };
  const escribir = (o) => { try { localStorage.setItem(CLAVE, JSON.stringify(o)); } catch (e) {} };

  // Pide al navegador que no borre el progreso guardado (Safari borra datos de webs poco usadas).
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

  // Modo prueba LOCAL para Alberto: solo funciona en el ordenador (localhost), nunca en la web publicada.
  const LOCAL = location.protocol === "file:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (LOCAL && location.hash === "#llave-alberto") { const s = leer(); s.llave = true; escribir(s); }
  if (location.hash === "#sin-llave") { const s = leer(); delete s.llave; escribir(s); }

  // Hora del SERVIDOR (cabecera Date): así cambiar la fecha del móvil no abre días antes de tiempo.
  let OFFSET = 0;
  if (window.__offsetUniverso != null) OFFSET = window.__offsetUniverso;
  else if (!LOCAL || location.protocol !== "file:") {
    try {
      const x = new XMLHttpRequest();
      x.open("HEAD", location.pathname + "?hora=" + Date.now(), false);
      x.send();
      const d = Date.parse(x.getResponseHeader("Date") || "");
      if (d) OFFSET = d - Date.now();
    } catch (e) {}
    window.__offsetUniverso = OFFSET;
  }
  const ahora = () => new Date(Date.now() + OFFSET);

  function hoyMadrid() {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(ahora()).reduce((a, x) => (a[x.type] = x.value, a), {});
    return { y: +p.year, m: +p.month, d: +p.day };
  }
  function desbloqueado(dia, anio) {
    if (leer().llave) return true;
    const h = hoyMadrid(); anio = anio || (window.CALENDARIO && CALENDARIO.anio) || 2026;
    if (h.y > anio) return true;
    if (h.y < anio) return false;
    return h.m === 12 && h.d >= dia;
  }
  // Milisegundos hasta la medianoche (Madrid) del día indicado de diciembre
  function msHasta(dia, anio) {
    anio = anio || 2026;
    const madrid = new Date(ahora().toLocaleString("en-US", { timeZone: "Europe/Madrid" }));
    const objetivo = new Date(anio, 11, dia, 0, 0, 0);
    return objetivo - madrid;
  }
  const U = window.Universo = {
    estado: leer,
    guardar(fn) { const s = leer(); fn(s); escribir(s); },
    hoyMadrid, desbloqueado, msHasta, ahora,
    completado: (d) => !!(leer().hechos || {})[d],
    completar(d) { U.guardar((s) => { (s.hechos ||= {})[d] = Date.now(); }); },
    // Protege una página de día: si aún no toca, vuelve al universo.
    proteger(d) {
      if (!desbloqueado(d)) { location.replace("../index.html?bloqueado=" + d); return false; }
      return true;
    },
    diasJuntos() {
      const ini = new Date((window.RECUERDOS && RECUERDOS.inicio || "2024-02-09") + "T00:00:00");
      return Math.floor((ahora() - ini) / 864e5);
    }
  };
})();
