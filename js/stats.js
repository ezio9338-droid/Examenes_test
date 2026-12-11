// Estadísticas de un examen a partir de lo que devuelve la acción «results» (panel del profesor). Función pura.
//
// Por pregunta: cuántos la aciertan, la fallan, la dejan en blanco o sacan parte de los puntos, y qué porcentaje de
// sus puntos se ha conseguido de media. En las de test, además, cuántos eligen cada opción (el «distractor» más
// elegido dice qué error de concepto es el más frecuente). Quien tiene convalidada la parte convalidable no cuenta en
// esas preguntas (no las vio); las abiertas sin corregir tampoco cuentan hasta que se corrigen.

const round = (x, d = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
const isConvalidable = (q) => typeof q?.convalidable === "string";

/** Resultado de una pregunta para un envío: {estado: "ok"|"bad"|"partial"|"blank"|"pending", puntos, opcion?} o null si no cuenta. */
export function questionOutcome(q, row) {
  const valor = Number(q.valor) > 0 ? Number(q.valor) : 1;
  if (row.convalidada && isConvalidable(q)) return null;
  if (q.tipo === "abierta") {
    const a = row.abiertas?.[q.id] ?? { texto: "", puntos: null };
    const blank = !String(a.texto ?? "").trim();
    if (a.puntos === null || a.puntos === undefined) return blank ? { estado: "blank", puntos: 0 } : { estado: "pending", puntos: null };
    const p = Math.min(Math.max(Number(a.puntos) || 0, 0), valor);
    if (blank && p === 0) return { estado: "blank", puntos: 0 };
    return { estado: p >= valor ? "ok" : p > 0 ? "partial" : "bad", puntos: p };
  }
  if (q.tipo === "corta") {
    const a = row.cortas?.[q.id] ?? { texto: "", auto: false, manual: null };
    // En blanco, salvo que el profesor le haya dado puntos a mano (pregunta impugnada o anulada).
    const graded = a.manual === true || (typeof a.manual === "number" && a.manual > 0);
    if (!String(a.texto ?? "").trim() && !graded) return { estado: "blank", puntos: 0 };
    if (typeof a.manual === "number") {
      const p = Math.min(Math.max(a.manual, 0), valor);
      return { estado: p >= valor ? "ok" : p > 0 ? "partial" : "bad", puntos: p };
    }
    const ok = typeof a.manual === "boolean" ? a.manual : Boolean(a.auto);
    return { estado: ok ? "ok" : "bad", puntos: ok ? valor : 0 };
  }
  const given = row.test?.[q.id] ?? null;
  if (given === null || given === "") return { estado: "blank", puntos: 0, opcion: null };
  const ok = given === q.correct;
  return { estado: ok ? "ok" : "bad", puntos: ok ? valor : 0, opcion: given };
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * @param {{preguntas: object[]}} exam  `res.exam` de la acción «results»
 * @param {object[]} rows               `res.rows` (ya filtradas, por ejemplo, por grupo)
 */
export function examStats(exam, rows) {
  const notas = rows.map((r) => r.nota).filter((n) => n !== "" && n !== null && n !== undefined && Number.isFinite(Number(n))).map(Number);
  const distribucion = Array.from({ length: 10 }, () => 0); // [0,1) [1,2) … [9,10]
  for (const n of notas) distribucion[Math.min(9, Math.max(0, Math.floor(n)))]++;

  const preguntas = exam.preguntas.map((q, i) => {
    const valor = Number(q.valor) > 0 ? Number(q.valor) : 1;
    const c = { ok: 0, bad: 0, partial: 0, blank: 0, pending: 0 };
    let puntos = 0;
    let cuentan = 0; // envíos con resultado (sin convalidados ni abiertas sin corregir)
    const elegidas = {};
    for (const r of rows) {
      const o = questionOutcome(q, r);
      if (!o) continue;
      c[o.estado]++;
      if (o.estado === "pending") continue;
      cuentan++;
      puntos += o.puntos;
      if (o.opcion) elegidas[o.opcion] = (elegidas[o.opcion] ?? 0) + 1;
    }
    const pct = (k) => (cuentan ? round((c[k] / cuentan) * 100, 1) : null);
    const out = {
      id: q.id,
      n: q.n ?? i + 1,
      title: q.title ?? "",
      text: q.text,
      tipo: q.tipo,
      valor,
      cuentan,
      aciertos: c.ok,
      errores: c.bad,
      parciales: c.partial,
      blancos: c.blank,
      pendientes: c.pending,
      pctAcierto: pct("ok"),
      pctError: pct("bad"),
      pctParcial: pct("partial"),
      pctBlanco: pct("blank"),
      // Porcentaje medio de los puntos de la pregunta conseguidos (sin contar la penalización del test).
      rendimiento: cuentan ? round((puntos / (cuentan * valor)) * 100, 1) : null,
    };
    if (Array.isArray(q.options) && q.options.length) {
      out.opciones = q.options.map((o) => ({ id: o.id, text: o.text, veces: elegidas[o.id] ?? 0, correcta: o.id === q.correct }));
      const wrong = out.opciones.filter((o) => !o.correcta && o.veces > 0).sort((a, b) => b.veces - a.veces);
      out.distractor = wrong[0] ?? null;
    }
    return out;
  });

  // Destacadas: solo entre las preguntas con algún envío que cuente, y solo si de verdad hay algo que destacar.
  const withData = preguntas.filter((p) => p.cuentan > 0);
  const top = (key, min = 1) => {
    const best = withData.filter((p) => p[key] >= min).sort((a, b) => b[key] - a[key] || b.cuentan - a.cuentan || a.n - b.n)[0];
    return best ?? null;
  };
  const byRend = [...withData].sort((a, b) => a.rendimiento - b.rendimiento || a.n - b.n);
  return {
    envios: rows.length,
    conNota: notas.length,
    media: notas.length ? round(notas.reduce((s, n) => s + n, 0) / notas.length) : null,
    mediana: notas.length ? round(median(notas)) : null,
    maxima: notas.length ? Math.max(...notas) : null,
    minima: notas.length ? Math.min(...notas) : null,
    aprobados: notas.filter((n) => n >= 5).length,
    pctAprobados: notas.length ? round((notas.filter((n) => n >= 5).length / notas.length) * 100, 1) : null,
    distribucion,
    preguntas,
    destacadas: {
      masFallada: top("errores"),
      masEnBlanco: top("blancos"),
      masDificil: byRend[0] ?? null,
      masFacil: byRend.length > 1 ? byRend[byRend.length - 1] : null,
    },
  };
}
