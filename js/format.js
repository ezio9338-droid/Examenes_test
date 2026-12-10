// Negrita y subrayado en enunciados y opciones (pensado para adaptar exámenes a alumnos con necesidades
// educativas especiales): **negrita** y __subrayado__, que se pueden combinar (**__así__**). Función pura.
//
// Para no confundirse con rayas de completar (____) ni con «__ + __», la marca solo cuenta si el texto que encierra
// empieza y termina justo pegado a ella y no es solo asteriscos o guiones bajos.

const MARK = /\*\*([^\s*](?:[^\n]*?[^\s*])?)\*\*|__([^\s_](?:[^\n]*?[^\s_])?)__/u;

/**
 * Divide un texto en trozos con su estilo.
 * @returns {{text:string, bold:boolean, underline:boolean}[]}
 */
export function splitFormat(text, bold = false, underline = false) {
  const out = [];
  let rest = String(text ?? "");
  for (let m; (m = MARK.exec(rest)); ) {
    if (m.index) out.push({ text: rest.slice(0, m.index), bold, underline });
    const isBold = m[1] !== undefined;
    out.push(...splitFormat(isBold ? m[1] : m[2], bold || isBold, underline || !isBold));
    rest = rest.slice(m.index + m[0].length);
  }
  if (rest) out.push({ text: rest, bold, underline });
  return out;
}

/** El texto sin las marcas de formato (para etiquetas, títulos de pestañas, CSV…). */
export const stripFormat = (text) => splitFormat(text).map((p) => p.text).join("");

/** ¿Lleva alguna marca de negrita o subrayado? */
export const hasFormat = (text) => MARK.test(String(text ?? ""));
