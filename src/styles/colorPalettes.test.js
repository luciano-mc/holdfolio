import { describe, it, expect } from "vitest";
import {
  COLOR_PALETTES,
  findMatchingPaletteId,
  getPaletteColors,
  swapPaletteForTheme,
} from "./colorPalettes.js";
import { getThemeColors } from "./theme.js";

const KEYS = ["primary", "accent", "positive", "negative", "crypto", "stocks"];
const THEMES = ["light", "dark"];

// Cada verificación corre para CADA paleta en CADA tema: una paleta que
// funciona en claro pero rompe en oscuro (o al revés) es justo el bug que
// el sistema de dos variantes existe para evitar.
const eachVariant = (fn) => {
  for (const palette of COLOR_PALETTES) {
    for (const theme of THEMES) {
      fn(palette, theme, getPaletteColors(palette, theme));
    }
  }
};

const parse = (hex) => {
  const clean = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
};

const distance = (hexA, hexB) => {
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
};

// Contraste WCAG entre dos colores (1 = idénticos, 21 = blanco/negro).
const luminance = (hex) => {
  const [r, g, b] = parse(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("COLOR_PALETTES", () => {
  it("incluye Olive, Golden, Sand y Twilight", () => {
    const ids = COLOR_PALETTES.map((p) => p.id);
    ["olive", "golden", "sand", "twilight"].forEach((id) => expect(ids).toContain(id));
  });

  it("cada paleta tiene una variante clara y una oscura con las 6 claves", () => {
    for (const palette of COLOR_PALETTES) {
      THEMES.forEach((theme) => {
        KEYS.forEach((key) =>
          expect(palette.colors[theme][key]).toMatch(/^#[0-9A-Fa-f]{6}$/)
        );
      });
    }
  });

  it("ninguna variante usa un rojo fuerte/puro para 'negative'", () => {
    // Heurística simple: en un rojo "puro" el canal R domina fuertemente
    // sobre G y B (ej. #FF0000, #E53E3E).
    eachVariant((palette, theme, colors) => {
      const [r, g, b] = parse(colors.negative);
      expect(r - g, `${palette.id}/${theme}`).toBeLessThan(110);
      expect(r - b, `${palette.id}/${theme}`).toBeLessThan(140);
    });
  });

  // Bug real que encontramos antes: "stocks" quedó copiado igual a
  // "positive" en 4 de las 5 paletas viejas, y "crypto" a veces muy cerca
  // de "primary" — el cambio de paleta se sentía en solo un par de botones.
  it("dentro de cada variante, los 6 colores son todos distintos entre sí", () => {
    eachVariant((palette, theme, colors) => {
      const values = KEYS.map((key) => colors[key].toLowerCase());
      expect(new Set(values).size, `${palette.id}/${theme}`).toBe(values.length);
    });
  });

  it("ningún par de colores de una misma variante es casi el mismo tono (distancia RGB mínima)", () => {
    const MIN_DISTANCE = 30;
    eachVariant((palette, theme, colors) => {
      for (let i = 0; i < KEYS.length; i++) {
        for (let j = i + 1; j < KEYS.length; j++) {
          expect(
            distance(colors[KEYS[i]], colors[KEYS[j]]),
            `${palette.id}/${theme}: ${KEYS[i]} vs ${KEYS[j]}`
          ).toBeGreaterThan(MIN_DISTANCE);
        }
      }
    });
  });

  it("'stocks' y 'crypto' se distinguen claramente de 'primary', y 'stocks' de 'positive'", () => {
    const MIN_DISTANCE = 40;
    eachVariant((palette, theme, { primary, positive, crypto, stocks }) => {
      const tag = `${palette.id}/${theme}`;
      expect(distance(stocks, positive), tag).toBeGreaterThan(MIN_DISTANCE);
      expect(distance(crypto, primary), tag).toBeGreaterThan(MIN_DISTANCE);
      expect(distance(stocks, primary), tag).toBeGreaterThan(MIN_DISTANCE);
    });
  });

  // primary/positive/negative/crypto son el FONDO de botones con texto
  // blanco (Guardar, Compra, Venta, Dividendo). Un color demasiado claro
  // dejaría ese texto ilegible.
  it("primary/positive/negative/crypto sostienen texto blanco encima (contraste >= 2.8:1)", () => {
    eachVariant((palette, theme, colors) => {
      ["primary", "positive", "negative", "crypto"].forEach((key) => {
        expect(contrast(colors[key], "#FFFFFF"), `${palette.id}/${theme}/${key}`).toBeGreaterThan(2.8);
      });
    });
  });

  // Los 6 colores se usan también como color de texto/ícono/gráfico sobre
  // la tarjeta. Se calcula contra la tarjeta REAL que deriva la app para
  // esa paleta y tema (no un valor supuesto).
  it("los 6 colores contrastan lo suficiente contra la tarjeta real del tema (>= 2.8:1)", () => {
    eachVariant((palette, theme, colors) => {
      const { cardBg } = getThemeColors(theme, colors);
      KEYS.forEach((key) => {
        expect(contrast(colors[key], cardBg), `${palette.id}/${theme}/${key}`).toBeGreaterThan(2.8);
      });
    });
  });
});

describe("getPaletteColors", () => {
  it("devuelve la variante pedida, y la clara por defecto / ante un valor desconocido", () => {
    const olive = COLOR_PALETTES.find((p) => p.id === "olive");
    expect(getPaletteColors(olive, "dark")).toBe(olive.colors.dark);
    expect(getPaletteColors(olive, "light")).toBe(olive.colors.light);
    expect(getPaletteColors(olive)).toBe(olive.colors.light);
    expect(getPaletteColors(olive, "cualquier-cosa")).toBe(olive.colors.light);
  });
});

describe("findMatchingPaletteId", () => {
  const olive = COLOR_PALETTES.find((p) => p.id === "olive");

  it("devuelve 'default' cuando no hay colores personalizados", () => {
    expect(findMatchingPaletteId({}, KEYS, "light")).toBe("default");
    expect(findMatchingPaletteId(null, KEYS, "dark")).toBe("default");
  });

  it("detecta una paleta predefinida que coincide exactamente, en su tema", () => {
    expect(findMatchingPaletteId(olive.colors.light, KEYS, "light")).toBe("olive");
    expect(findMatchingPaletteId(olive.colors.dark, KEYS, "dark")).toBe("olive");
  });

  it("la variante de un tema NO coincide cuando se evalúa bajo el otro tema", () => {
    expect(findMatchingPaletteId(olive.colors.light, KEYS, "dark")).toBe("custom");
    expect(findMatchingPaletteId(olive.colors.dark, KEYS, "light")).toBe("custom");
  });

  it("es insensible a mayúsculas/minúsculas del hex", () => {
    const lower = Object.fromEntries(
      Object.entries(olive.colors.light).map(([k, v]) => [k, v.toLowerCase()])
    );
    expect(findMatchingPaletteId(lower, KEYS, "light")).toBe("olive");
  });

  it("devuelve 'custom' cuando los colores no coinciden con ninguna paleta", () => {
    const customColors = {
      primary: "#123456",
      accent: "#654321",
      positive: "#111111",
      negative: "#222222",
      crypto: "#333333",
      stocks: "#444444",
    };
    expect(findMatchingPaletteId(customColors, KEYS, "light")).toBe("custom");
  });
});

describe("swapPaletteForTheme", () => {
  const twilight = COLOR_PALETTES.find((p) => p.id === "twilight");

  it("pasa de la variante clara a la oscura de la MISMA paleta", () => {
    const result = swapPaletteForTheme(twilight.colors.light, KEYS, "light", "dark");
    KEYS.forEach((key) => expect(result[key]).toBe(twilight.colors.dark[key]));
  });

  it("es reversible: claro → oscuro → claro devuelve la paleta original", () => {
    const toDark = swapPaletteForTheme(twilight.colors.light, KEYS, "light", "dark");
    const backToLight = swapPaletteForTheme(toDark, KEYS, "dark", "light");
    KEYS.forEach((key) => expect(backToLight[key]).toBe(twilight.colors.light[key]));
  });

  it("deja intactos los colores personalizados a mano (no coinciden con ninguna paleta)", () => {
    const custom = { ...twilight.colors.light, primary: "#123456" };
    expect(swapPaletteForTheme(custom, KEYS, "light", "dark")).toBe(custom);
  });

  it("no hace nada si no hay colores personalizados (tema por defecto)", () => {
    expect(swapPaletteForTheme({}, KEYS, "light", "dark")).toEqual({});
    expect(swapPaletteForTheme(undefined, KEYS, "light", "dark")).toBeUndefined();
  });
});
