// Estadísticas del examen (js/stats.js) con datos del servidor (Code.gs simulado), y formato negrita/subrayado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeEnv } from "./fake-gas.js";
import { parseGift } from "../js/gift.js";
import { examStats, questionOutcome } from "../js/stats.js";
import { splitFormat, stripFormat, hasFormat } from "../js/format.js";

const plain = (x) => JSON.parse(JSON.stringify(x));

const GIFT = `::P1::Uno{=a ~b ~c ~d}

::P2::Dos{~a =b ~c ~d}

::C1::[convalidable=formulación] Fórmula del agua{=H2O}

::A1::[valor=2] Explica{}`;

function setup() {
  const env = makeEnv();
  const r = env.post({ action: "createExam", token: "secreto", titulo: "T", grupo_destino: "", tiempo_min: 0, mostrar_nota: true, preguntas: parseGift(GIFT) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const send = (envioId, grupo, respuestas, abiertas = {}, extra = {}) =>
    assert.equal(env.post({ action: "submit", examId: r.id, nombre: envioId, apellidos: "X", grupo, envioId, respuestas, abiertas, ...extra }).ok, true);
  send("e1", "A", { q1: "a", q2: "a", q3: "H2O" }, { q4: "algo" });
  send("e2", "A", { q1: "b", q2: "a" }, { q4: "" });
  send("e3", "B", { q1: "a" }, { q4: "otra" }, { convalidada: true });
  send("e4", "B", { q1: "c", q2: "b", q3: "agua" }, { q4: "más" });
  env.post({ action: "grade", token: "secreto", examId: r.id, envioId: "e1", qid: "q4", puntos: 1 });
  env.post({ action: "grade", token: "secreto", examId: r.id, envioId: "e4", qid: "q4", puntos: 2 });
  return { env, id: r.id };
}

test("results: devuelve las respuestas del test y las opciones con la correcta (solo con token)", () => {
  const { env, id } = setup();
  const res = plain(env.post({ action: "results", token: "secreto", examId: id }));
  assert.deepEqual(res.rows[0].test, { q1: "a", q2: "a" });
  assert.deepEqual(res.rows[1].test, { q1: "b", q2: "a" });
  assert.equal(res.exam.preguntas[0].correct, "a");
  assert.equal(res.exam.preguntas[1].options.length, 4);
  assert.equal(res.exam.preguntas[2].options, undefined, "las cortas no llevan opciones");
  assert.equal(env.post({ action: "results", token: "mal", examId: id }).error, "unauthorized");
});

test("examStats: aciertos, errores, blancos, opciones elegidas y destacadas", () => {
  const { env, id } = setup();
  const res = plain(env.post({ action: "results", token: "secreto", examId: id }));
  const s = examStats(res.exam, res.rows);
  assert.equal(s.envios, 4);
  const [p1, p2, c1, a1] = s.preguntas;
  assert.deepEqual([p1.aciertos, p1.errores, p1.blancos], [2, 2, 0]);
  assert.deepEqual(p1.opciones.map((o) => o.veces), [2, 1, 1, 0]);
  assert.deepEqual([p2.aciertos, p2.errores, p2.blancos], [1, 2, 1]);
  assert.equal(p2.distractor.id, "a");
  // e3 tiene la parte convalidada: no cuenta en C1
  assert.deepEqual([c1.cuentan, c1.aciertos, c1.errores, c1.blancos], [3, 1, 1, 1]);
  // abierta: e1 1 de 2 (a medias), e2 en blanco, e3 sin corregir, e4 2 de 2
  assert.deepEqual([a1.cuentan, a1.aciertos, a1.parciales, a1.blancos, a1.pendientes], [3, 1, 1, 1, 1]);
  assert.equal(a1.rendimiento, 50);
  assert.equal(s.destacadas.masFallada.id, "q1", "empate a 2 errores: gana la primera");
  assert.equal(s.destacadas.masEnBlanco.id, "q2");
  assert.equal(s.destacadas.masDificil.id, "q2");
  assert.equal(s.distribucion.reduce((a, b) => a + b, 0), s.conNota);
  // por grupo
  assert.equal(examStats(res.exam, res.rows.filter((r) => r.grupo === "B")).envios, 2);
});

test("examStats: sin envíos no hay destacadas", () => {
  const s = examStats({ preguntas: [{ id: "q1", tipo: "test", valor: 1, options: [{ id: "a" }, { id: "b" }], correct: "a" }] }, []);
  assert.equal(s.media, null);
  assert.deepEqual(s.destacadas, { masFallada: null, masEnBlanco: null, masDificil: null, masFacil: null });
});

test("questionOutcome: corta con puntos a medias o corregida a mano", () => {
  const q = { id: "q1", tipo: "corta", valor: 2 };
  assert.deepEqual(questionOutcome(q, { cortas: { q1: { texto: "x", auto: false, manual: 1 } } }), { estado: "partial", puntos: 1 });
  assert.deepEqual(questionOutcome(q, { cortas: { q1: { texto: "x", auto: false, manual: true } } }), { estado: "ok", puntos: 2 });
  assert.deepEqual(questionOutcome(q, { cortas: { q1: { texto: " ", auto: false, manual: null } } }), { estado: "blank", puntos: 0 });
});

test("splitFormat: negrita, subrayado y combinados", () => {
  assert.deepEqual(splitFormat("¿Cuál **NO** es un __metal__?"), [
    { text: "¿Cuál ", bold: false, underline: false },
    { text: "NO", bold: true, underline: false },
    { text: " es un ", bold: false, underline: false },
    { text: "metal", bold: false, underline: true },
    { text: "?", bold: false, underline: false },
  ]);
  assert.deepEqual(splitFormat("**__dos__**"), [{ text: "dos", bold: true, underline: true }]);
  assert.equal(stripFormat("La **masa** se mide en __kg__"), "La masa se mide en kg");
});

test("splitFormat: no confunde rayas de completar ni operaciones", () => {
  for (const t of ["Completa: ____", "__ + __ = 4", "2 ** 3", "a_b_c", "x ** y **", "______ y ______"]) {
    assert.equal(hasFormat(t), false, t);
    assert.equal(stripFormat(t), t, t);
  }
});

test("el GIFT acepta las marcas y las guarda tal cual", () => {
  const [q] = parseGift("::P1::¿Qué sustancia **NO** es un __metal__?{=Azufre ~**Hierro** ~Cobre}");
  assert.equal(q.text, "¿Qué sustancia **NO** es un __metal__?");
  assert.equal(q.options[1].text, "**Hierro**");
});
