// Pinta un enunciado con imágenes, negrita y subrayado. Nunca inserta HTML: el texto va como texto, el formato como
// <strong>/<u> y las imágenes como <img> con una dirección "data:" que se valida antes.
import { h } from "./dom.js";
import { splitRich, parseDataUrl } from "./images.js";
import { splitFormat } from "./format.js";
import { BLANK } from "./short.js";

/** Texto con **negrita** y __subrayado__ -> nodos para pasar a h(...). Sirve también para las opciones. */
export function formatNodes(text) {
  return splitFormat(text).map((p) => {
    if (!p.bold && !p.underline) return p.text;
    const inner = p.underline ? h("u", {}, p.text) : p.text;
    return p.bold ? h("strong", { class: "fmt-bold" }, inner) : inner;
  });
}

/**
 * @param {string} text enunciado, con ![descripción](archivo.png), **negrita** y __subrayado__
 * @param {Record<string,string>} images nombre de archivo -> "data:image/png;base64,..."
 * @returns {(string|Node)[]} nodos para pasar a h(...)
 */
export function richNodes(text, images = {}) {
  // Donde va un cuadro de respuesta (preguntas de respuesta corta con varios cuadros) se ve una raya.
  return splitRich(String(text ?? "").split(BLANK).join("____")).flatMap((part) => {
    if (part.type === "text") return formatNodes(part.text);
    const src = images?.[part.name];
    if (!parseDataUrl(src)) {
      return h("span", { class: "img-missing" }, `[imagen no disponible: ${part.alt || part.name}]`);
    }
    return h("img", { class: "q-img", src, alt: part.alt, draggable: "false" });
  });
}
