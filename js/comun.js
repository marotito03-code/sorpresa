// Utilidades compartidas: fecha de España, desbloqueo, progreso.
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
