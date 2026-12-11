// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { htmlToReadableText } from "./updateNotes.js";

describe("htmlToReadableText", () => {
  afterEach(() => {
    delete window.__pwned;
  });

  it("devuelve texto vacío si no hay contenido", () => {
    expect(htmlToReadableText("")).toBe("");
    expect(htmlToReadableText(null)).toBe("");
    expect(htmlToReadableText(undefined)).toBe("");
  });

  it("extrae el texto de párrafos, separándolos por línea", () => {
    const html = "<p>Primer cambio.</p><p>Segundo cambio.</p>";
    expect(htmlToReadableText(html)).toBe("Primer cambio.\nSegundo cambio.");
  });

  it("convierte ítems de lista en líneas con viñeta", () => {
    const html = "<ul><li>Arreglo A</li><li>Arreglo B</li></ul>";
    expect(htmlToReadableText(html)).toBe("• Arreglo A\n• Arreglo B");
  });

  it("nunca inserta HTML crudo (no hay dangerouslySetInnerHTML en juego): solo devuelve texto plano", () => {
    const html = "<img src=x onerror=\"window.__pwned = true\">Hola";
    const result = htmlToReadableText(html);
    expect(result).not.toContain("<img");
    expect(result).not.toContain("onerror");
    expect(window.__pwned).toBeUndefined();
  });
});
