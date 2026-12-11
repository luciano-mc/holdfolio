import { describe, it, expect } from "vitest";
import {
  getThemeColors,
  deriveSurfaceColors,
  lightColors,
  darkColors,
} from "./theme.js";
import { hexToHsl } from "../utils/color.js";

describe("getThemeColors — sin personalización", () => {
  it("devuelve exactamente los colores base del tema claro si no hay customColors", () => {
    const result = getThemeColors("light", {});
    expect(result.background).toBe(lightColors.background);
    expect(result.cardBg).toBe(lightColors.cardBg);
    expect(result.sidebarBg).toBe(lightColors.sidebarBg);
    expect(result.border).toBe(lightColors.border);
  });

  it("devuelve exactamente los colores base del tema oscuro si no hay customColors", () => {
    const result = getThemeColors("dark", {});
    expect(result.background).toBe(darkColors.background);
    expect(result.sidebarBg).toBe(darkColors.sidebarBg);
  });

  it("un customColors sin 'primary' no altera las superficies", () => {
    // Ej. el usuario todavía no tocó nada más que abrir el selector.
    const result = getThemeColors("light", { negative: "#123456" });
    expect(result.background).toBe(lightColors.background);
    expect(result.negative).toBe("#123456");
  });
});

describe("getThemeColors — con paleta/color primario personalizado", () => {
  it("cambia el fondo, la tarjeta, la sidebar y el borde respecto al default", () => {
    const result = getThemeColors("light", { primary: "#3E6E8E" }); // azul océano
    expect(result.background).not.toBe(lightColors.background);
    expect(result.cardBg).not.toBe(lightColors.cardBg);
    expect(result.sidebarBg).not.toBe(lightColors.sidebarBg);
    expect(result.border).not.toBe(lightColors.border);
  });

  it("el fondo derivado sigue siendo claro en tema claro (no se oscurece)", () => {
    const result = getThemeColors("light", { primary: "#3B6B57" }); // verde bosque
    const { l } = hexToHsl(result.background);
    expect(l).toBeGreaterThan(85);
  });

  it("el fondo derivado sigue siendo oscuro en tema oscuro (no se aclara)", () => {
    const result = getThemeColors("dark", { primary: "#3B6B57" });
    const { l } = hexToHsl(result.background);
    expect(l).toBeLessThan(30);
  });

  it("en oscuro, la sidebar se mantiene más oscura que el fondo principal (misma relación que el default)", () => {
    const result = getThemeColors("dark", { primary: "#8577A8" }); // lavanda
    const { l: sidebarL } = hexToHsl(result.sidebarBg);
    const { l: bgL } = hexToHsl(result.background);
    expect(sidebarL).toBeLessThan(bgL);
  });

  it("cambiar de tema con la misma paleta recalcula el fondo al rango de luminosidad correcto", () => {
    const light = getThemeColors("light", { primary: "#B5714F" });
    const dark = getThemeColors("dark", { primary: "#B5714F" });
    const { l: lightL } = hexToHsl(light.background);
    const { l: darkL } = hexToHsl(dark.background);
    expect(lightL).toBeGreaterThan(darkL);
  });

  it("no pisa las claves que sí vienen explícitas en customColors (ej. 'negative')", () => {
    const result = getThemeColors("light", {
      primary: "#3E6E8E",
      negative: "#AA5533",
    });
    expect(result.negative).toBe("#AA5533");
  });
});

describe("danger — color fijo de acción destructiva, no personalizable", () => {
  it("existe en los dos temas y es distinto de 'negative'", () => {
    expect(lightColors.danger).toBeTruthy();
    expect(darkColors.danger).toBeTruthy();
    expect(lightColors.danger).not.toBe(lightColors.negative);
    expect(darkColors.danger).not.toBe(darkColors.negative);
  });

  it("no es una clave personalizable: una paleta no puede pisarlo", () => {
    // Simula justo el caso real que motivó este color: una paleta define
    // "negative" en un tono cálido/alegre (ej. Olive) que no debería
    // usarse jamás para un botón de "borrar para siempre".
    const result = getThemeColors("light", { negative: "#DDA15E" });
    expect(result.danger).toBe(lightColors.danger);
    expect(result.danger).not.toBe("#DDA15E");
  });

  it("el tono de modo oscuro es más claro que el de modo claro (contraste contra tarjeta oscura)", () => {
    const { l: lLight } = hexToHsl(lightColors.danger);
    const { l: lDark } = hexToHsl(darkColors.danger);
    expect(lDark).toBeGreaterThan(lLight);
  });
});

describe("deriveSurfaceColors", () => {
  it("dos primarios de matiz muy distinto producen fondos perceptualmente distintos", () => {
    const a = deriveSurfaceColors("light", "#B5714F"); // terracota (naranja)
    const b = deriveSurfaceColors("light", "#3E6E8E"); // océano (azul)
    expect(a.background).not.toBe(b.background);
  });

  it("devuelve las 4 claves de superficie esperadas", () => {
    const result = deriveSurfaceColors("light", "#8577A8");
    expect(Object.keys(result).sort()).toEqual(
      ["background", "border", "cardBg", "sidebarBg"].sort()
    );
  });
});
