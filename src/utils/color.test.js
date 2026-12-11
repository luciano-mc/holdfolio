import { describe, it, expect } from "vitest";
import { hexToHsl, hslToHex } from "./color.js";

// Compara dos hex con una tolerancia chica (el redondeo de ida y vuelta
// hex->hsl->hex puede desviar 1-2 unidades por canal).
const closeHex = (a, b, tolerance = 3) => {
  const parse = (hex) => {
    const clean = hex.replace("#", "");
    return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  return (
    Math.abs(r1 - r2) <= tolerance &&
    Math.abs(g1 - g2) <= tolerance &&
    Math.abs(b1 - b2) <= tolerance
  );
};

describe("hexToHsl / hslToHex", () => {
  it("hace round-trip de un color conocido (terracota)", () => {
    const { h, s, l } = hexToHsl("#B5714F");
    const back = hslToHex(h, s, l);
    expect(closeHex(back, "#B5714F")).toBe(true);
  });

  it("reconoce el negro como h=0 s=0 l=0", () => {
    const { s, l } = hexToHsl("#000000");
    expect(s).toBe(0);
    expect(l).toBe(0);
  });

  it("reconoce el blanco como l=100", () => {
    const { l } = hexToHsl("#FFFFFF");
    expect(l).toBeCloseTo(100, 0);
  });

  it("hslToHex con s=0 da un gris neutro (r=g=b)", () => {
    const hex = hslToHex(200, 0, 50);
    const clean = hex.replace("#", "");
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  it("mantiene el matiz (hue) razonablemente estable en varios colores", () => {
    const samples = ["#3E6E8E", "#7A6FA8", "#4F9C6E", "#C48B52"];
    for (const hex of samples) {
      const { h, s, l } = hexToHsl(hex);
      const back = hslToHex(h, s, l);
      expect(closeHex(back, hex)).toBe(true);
    }
  });
});
