// Pantalla de estadísticas de un examen (panel del profesor): notas del grupo, preguntas destacadas
// (la más fallada, la que más dejan en blanco, la más difícil y la más fácil) y el detalle de cada pregunta.
import { apiPost, NetworkError } from "./api.js";
import { h } from "./dom.js";
import { formatNumber } from "./util.js";
import { formatNodes } from "./rich.js";
import { stripFormat } from "./format.js";
import { BLANK } from "./short.js";
import { examStats } from "./stats.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const fmt = (n) => (n === null || n === undefined ? "—" : formatNumber(n));
const pct = (n) => (n === null || n === undefined ? "—" : `${formatNumber(n)} %`);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TIPO = { test: "test", corta: "respuesta corta", abierta: "abierta" };

// Enunciado resumido en una línea: sin imágenes ni marcas de formato, con «____» en los cuadros.
export function excerpt(text, max = 140) {
  const t = stripFormat(String(text ?? "").replace(/!\[([^\]\n]*)\]\([^)\s]+\)/gu, (_, alt) => `[${alt.trim() || "imagen"}]`))
    .split(BLANK)
    .join("____")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export async function showStats(app, { token, ex, onBack, onUnauthorized }) {
  const back = () => h("button", { class: "btn secondary small", type: "button", onclick: onBack }, "← Volver al panel");
  const fail = (text) => app.replaceChildren(h("div", { class: "card" }, h("div", { class: "notice error", role: "alert" }, h("p", {}, text)), back()));
  app.replaceChildren(h("div", { class: "card" }, h("p", { class: "muted" }, "Calculando estadísticas…")));
  let res;
  try {
    res = await apiPost({ action: "results", token, examId: ex.id });
  } catch (e) {
    return fail(e instanceof NetworkError ? "No hay conexión con el servidor. Inténtalo de nuevo." : "Ha ocurrido un error inesperado.");
  }
  if (res.error === "unauthorized") return onUnauthorized();
  if (!res.ok) return fail(res.error === "bad_request" ? "El script de Google no está actualizado: actualiza Code.gs (Nueva versión)." : res.message || "No se han podido leer los resultados.");

  // Un Code.gs anterior no devuelve las respuestas del test: sin ellas no hay estadísticas de esas preguntas.
  const hasTest = res.exam.preguntas.some((q) => q.tipo === "test");
  const outdated = hasTest && (res.rows.some((r) => !r.test) || res.exam.preguntas.some((q) => q.tipo === "test" && !Array.isArray(q.options)));
  if (outdated) return fail("Para ver las estadísticas, actualiza Code.gs en Apps Script (Implementar → Gestionar implementaciones → Nueva versión).");

  const grupos = [...new Set(res.rows.map((r) => String(r.grupo ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  let grupo = "";
  const body = h("div");
  const select = grupos.length > 1
    ? h("select", { "aria-label": "Grupo", onchange: (e) => { grupo = e.target.value; render(); } }, h("option", { value: "" }, "Todos los grupos"), grupos.map((g) => h("option", { value: g }, g)))
    : null;

  function render() {
    const rows = grupo ? res.rows.filter((r) => String(r.grupo ?? "").trim() === grupo) : res.rows;
    if (!rows.length) {
      body.replaceChildren(h("div", { class: "card" }, h("p", { class: "muted" }, "Todavía no hay envíos en este examen.")));
      return;
    }
    const s = examStats(res.exam, rows);
    const pendientes = s.preguntas.reduce((n, p) => n + p.pendientes, 0);
    body.replaceChildren(
      summaryCard(s),
      pendientes ? h("div", { class: "notice warn" }, h("p", {}, `Hay ${plural(pendientes, "respuesta abierta", "respuestas abiertas")} sin corregir: no cuentan en las estadísticas de su pregunta y las notas pueden cambiar.`)) : null,
      highlightsCard(s),
      questionsCard(s)
    );
  }

  app.replaceChildren(
    h("div", { class: "top-bar" }, h("div", {}, h("p", { class: "muted small", style: "margin:0" }, "Estadísticas"), h("h1", {}, ex.titulo)), h("div", { class: "actions" }, select, back())),
    body
  );
  render();
}

function tile(label, value, note = null) {
  return h("div", { class: "stat-tile" }, h("span", { class: "stat-label" }, label), h("strong", { class: "stat-value" }, value), note ? h("span", { class: "stat-note" }, note) : null);
}

function summaryCard(s) {
  const max = Math.max(1, ...s.distribucion);
  return h(
    "div",
    { class: "card" },
    h("h2", {}, "Notas"),
    h(
      "div",
      { class: "stat-tiles" },
      tile("Envíos", String(s.envios), s.conNota < s.envios ? `${s.conNota} con nota` : null),
      tile("Nota media", fmt(s.media)),
      tile("Mediana", fmt(s.mediana)),
      tile("Aprobados", pct(s.pctAprobados), s.conNota ? `${s.aprobados} de ${s.conNota}` : null),
      tile("Nota más alta", fmt(s.maxima)),
      tile("Nota más baja", fmt(s.minima))
    ),
    s.conNota
      ? h(
          "figure",
          { class: "histogram" },
          h("figcaption", { class: "muted small" }, "Número de alumnos por nota"),
          h(
            "div",
            { class: "hist-bars", role: "img", "aria-label": s.distribucion.map((v, k) => `de ${k} a ${k + 1}: ${v}`).join("; ") },
            s.distribucion.map((v, k) =>
              h(
                "div",
                { class: "hist-col", title: `Nota ${k === 9 ? "de 9 a 10" : `de ${k} a menos de ${k + 1}`}: ${plural(v, "alumno", "alumnos")}` },
                h("span", { class: "hist-count" }, v ? String(v) : ""),
                h("div", { class: `hist-bar${k >= 5 ? " pass" : ""}`, style: `height:${(v / max) * 100}%` }),
                h("span", { class: "hist-label" }, String(k))
              )
            )
          )
        )
      : null
  );
}

function highlight(label, p, detail, cls) {
  return h(
    "div",
    { class: `stat-highlight ${cls}` },
    h("span", { class: "stat-label" }, label),
    p
      ? [h("strong", {}, `Pregunta ${p.n}`, p.title ? ` · ${p.title}` : ""), h("p", { class: "small" }, excerpt(p.text, 110)), h("p", { class: "small" }, detail(p))]
      : h("p", { class: "muted small" }, "Ninguna")
  );
}

function highlightsCard(s) {
  const d = s.destacadas;
  return h(
    "div",
    { class: "card" },
    h("h2", {}, "Preguntas destacadas"),
    h(
      "div",
      { class: "stat-highlights" },
      highlight("La más fallada", d.masFallada, (p) => `${plural(p.errores, "error", "errores")} de ${p.cuentan} (${pct(p.pctError)})${p.distractor ? ` · la respuesta equivocada más elegida es la ${LETTERS[p.opciones.indexOf(p.distractor)]}` : ""}`, "bad"),
      highlight("La que más dejan en blanco", d.masEnBlanco, (p) => `${plural(p.blancos, "alumno", "alumnos")} de ${p.cuentan} (${pct(p.pctBlanco)})`, "blank"),
      highlight("La más difícil", d.masDificil, (p) => `De media se consigue el ${pct(p.rendimiento)} de sus puntos`, "hard"),
      highlight("La más fácil", d.masFacil, (p) => `De media se consigue el ${pct(p.rendimiento)} de sus puntos`, "ok")
    ),
    h("p", { class: "muted small" }, "«Difícil» y «fácil» se miden por el porcentaje de los puntos de la pregunta que consigue el grupo de media (en el test, sin contar la penalización).")
  );
}

// Barra apilada: correctas, a medias, incorrectas y en blanco, en este orden y siempre con los mismos colores.
function stackBar(p) {
  const parts = [
    ["ok", p.aciertos, "correctas"],
    ["partial", p.parciales, "con parte de los puntos"],
    ["bad", p.errores, "incorrectas"],
    ["blank", p.blancos, "en blanco"],
  ].filter(([, v]) => v > 0);
  return h(
    "div",
    { class: "stack-bar", role: "img", "aria-label": parts.map(([, v, l]) => `${v} ${l}`).join(", ") || "sin datos" },
    parts.map(([cls, v, l]) => h("div", { class: `stack-seg ${cls}`, style: `flex-grow:${v}`, title: `${v} ${l} (${formatNumber(Math.round((v / p.cuentan) * 1000) / 10)} %)` }))
  );
}

function questionsCard(s) {
  const legend = h(
    "div",
    { class: "stack-legend small" },
    [["ok", "Correctas"], ["partial", "Con parte de los puntos"], ["bad", "Incorrectas"], ["blank", "En blanco"]].map(([cls, l]) => h("span", {}, h("span", { class: `swatch ${cls}` }), l))
  );
  return h(
    "div",
    { class: "card" },
    h("h2", {}, "Pregunta a pregunta"),
    legend,
    s.preguntas.map((p) =>
      h(
        "details",
        { class: "stat-q" },
        h(
          "summary",
          {},
          h("span", { class: "stat-q-head" }, h("strong", {}, `${p.n}.`), " ", excerpt(p.text, 90), h("span", { class: "muted small" }, ` · ${TIPO[p.tipo] ?? p.tipo} · ${fmt(p.valor)} pt`)),
          p.cuentan ? stackBar(p) : h("span", { class: "muted small" }, p.pendientes ? "Sin corregir" : "Sin datos"),
          h(
            "span",
            { class: "stat-q-nums small" },
            p.cuentan
              ? [
                  `✓ ${p.aciertos}`,
                  p.parciales ? ` · ½ ${p.parciales}` : "",
                  ` · ✗ ${p.errores}`,
                  ` · en blanco ${p.blancos}`,
                  ` · ${pct(p.rendimiento)} de los puntos`,
                ].join("")
              : ""
          )
        ),
        questionDetail(p)
      )
    )
  );
}

function questionDetail(p) {
  const lines = [
    h("p", { class: "small" }, `Cuentan ${plural(p.cuentan, "envío", "envíos")}${p.pendientes ? ` (${p.pendientes} sin corregir)` : ""}. Correctas: ${p.aciertos} (${pct(p.pctAcierto)}) · Incorrectas: ${p.errores} (${pct(p.pctError)})${p.parciales ? ` · Con parte de los puntos: ${p.parciales} (${pct(p.pctParcial)})` : ""} · En blanco: ${p.blancos} (${pct(p.pctBlanco)}).`),
  ];
  if (p.opciones) {
    const max = Math.max(1, ...p.opciones.map((o) => o.veces));
    lines.push(
      h("p", { class: "muted small" }, "Cuántos eligen cada opción:"),
      h(
        "div",
        { class: "opt-stats" },
        p.opciones.map((o, j) =>
          h(
            "div",
            { class: `opt-stat${o.correcta ? " correct" : o === p.distractor ? " distractor" : ""}` },
            h("span", { class: "letter" }, LETTERS[j]),
            h("span", { class: "opt-stat-text" }, ...formatNodes(o.text), o.correcta ? " ✓" : ""),
            h("span", { class: "opt-stat-bar" }, h("span", { style: `width:${(o.veces / max) * 100}%` })),
            h("span", { class: "opt-stat-n" }, String(o.veces))
          )
        )
      ),
      p.distractor ? h("p", { class: "muted small" }, `La respuesta equivocada más elegida es la ${LETTERS[p.opciones.indexOf(p.distractor)]}: puede indicar un error de concepto frecuente.`) : null
    );
  }
  return h("div", { class: "stat-q-body" }, lines);
}
