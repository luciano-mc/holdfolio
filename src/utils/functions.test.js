import { describe, it, expect, vi, afterEach } from "vitest";
import {
  formatDate,
  getLocalDateTimeString,
  formatCurrency,
  getUniqueSymbols,
  formatRelativeTimeShort,
  formatDateTime,
} from "./functions.js";

describe("formatDate", () => {
  it("formatea una fecha como DD-MM-YYYY", () => {
    expect(formatDate("2026-03-05")).toBe("05-03-2026");
  });

  it("agrega ceros a la izquierda en día y mes de un dígito", () => {
    expect(formatDate("2026-01-09")).toBe("09-01-2026");
  });

  it("acepta un objeto Date además de un string", () => {
    expect(formatDate(new Date(2026, 5, 15))).toBe("15-06-2026");
  });
});

describe("getLocalDateTimeString", () => {
  it("devuelve el formato 'YYYY-MM-DDTHH:mm'", () => {
    const result = getLocalDateTimeString();
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it("representa la hora local actual (no UTC), no un momento arbitrario del pasado/futuro", () => {
    const result = getLocalDateTimeString();
    const [datePart, timePart] = result.split("T");
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute] = timePart.split(":").map(Number);
    // Reconstruido como hora LOCAL (no Date.parse, que asumiría UTC para
    // este formato) debería caer a pocos minutos de "ahora".
    const reconstructed = new Date(year, month - 1, day, hour, minute);
    const diffMinutes = Math.abs(Date.now() - reconstructed.getTime()) / 60000;
    expect(diffMinutes).toBeLessThan(2);
  });
});

describe("formatCurrency", () => {
  it("formatea un monto en USD con el símbolo correcto", () => {
    expect(formatCurrency(1234.5, "USD")).toBe("$1,234.50");
  });

  it("usa el locale correcto para EUR (formato europeo)", () => {
    // en de-DE, el símbolo € va después y se usa coma decimal
    const result = formatCurrency(1234.5, "EUR");
    expect(result).toContain("€");
  });

  it("devuelve $0.00 (equivalente) si el monto es NaN", () => {
    expect(formatCurrency(NaN, "USD")).toBe("$0.00");
  });

  it("devuelve $0.00 (equivalente) si el monto es null o undefined", () => {
    expect(formatCurrency(null, "USD")).toBe("$0.00");
    expect(formatCurrency(undefined, "USD")).toBe("$0.00");
  });

  it("usa USD como moneda por defecto si no se especifica", () => {
    expect(formatCurrency(10)).toBe("$10.00");
  });

  it("cae a en-US si la moneda no está en el mapa de locales conocidos", () => {
    // No debe tirar una excepción con una moneda no mapeada explícitamente
    expect(() => formatCurrency(10, "CHF")).not.toThrow();
  });
});

describe("getUniqueSymbols", () => {
  it("separa símbolos de stock y cripto en listas distintas", () => {
    const txs = [
      { symbol: "AAPL", assetType: "stock" },
      { symbol: "BTC", assetType: "cryptocurrency" },
    ];
    const result = getUniqueSymbols(txs);
    expect(result.stocks).toEqual(["AAPL"]);
    expect(result.cryptocurrencies).toEqual(["BTC"]);
  });

  it("no repite un símbolo con varias transacciones", () => {
    const txs = [
      { symbol: "AAPL", assetType: "stock" },
      { symbol: "AAPL", assetType: "stock" },
      { symbol: "AAPL", assetType: "stock" },
    ];
    expect(getUniqueSymbols(txs).stocks).toEqual(["AAPL"]);
  });

  it("devuelve listas vacías si no hay transacciones", () => {
    expect(getUniqueSymbols([])).toEqual({ stocks: [], cryptocurrencies: [] });
    expect(getUniqueSymbols()).toEqual({ stocks: [], cryptocurrencies: [] });
  });

  it("ignora transacciones sin símbolo, sin romper", () => {
    const txs = [{ assetType: "stock" }, { symbol: "", assetType: "stock" }];
    expect(getUniqueSymbols(txs)).toEqual({ stocks: [], cryptocurrencies: [] });
  });

  it("ignora tipos de activo desconocidos (ej. 'dividend' no tiene symbol propio de tipo)", () => {
    const txs = [{ symbol: "XYZ", assetType: "bond" }];
    expect(getUniqueSymbols(txs)).toEqual({ stocks: [], cryptocurrencies: [] });
  });
});

describe("formatRelativeTimeShort", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("devuelve 'unos segundos' para diferencias menores a 45s", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:30.000Z"));
    expect(formatRelativeTimeShort("2026-01-01T12:00:00.000Z")).toBe(
      "unos segundos"
    );
  });

  it("devuelve minutos entre 45s y 1h", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:10:00.000Z"));
    expect(formatRelativeTimeShort("2026-01-01T12:00:00.000Z")).toBe("10 min");
  });

  it("devuelve horas entre 1h y 24h", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T15:00:00.000Z"));
    expect(formatRelativeTimeShort("2026-01-01T12:00:00.000Z")).toBe("3 h");
  });

  it("devuelve días a partir de 24h", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-04T12:00:00.000Z"));
    expect(formatRelativeTimeShort("2026-01-01T12:00:00.000Z")).toBe("3 d");
  });

  it("devuelve string vacío si no se pasa fecha", () => {
    expect(formatRelativeTimeShort(null)).toBe("");
    expect(formatRelativeTimeShort(undefined)).toBe("");
  });

  it("devuelve string vacío para una fecha inválida", () => {
    expect(formatRelativeTimeShort("no-es-una-fecha")).toBe("");
  });

  it("devuelve string vacío si la fecha está en el futuro (diff negativo)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T12:00:00.000Z"));
    expect(formatRelativeTimeShort("2026-01-01T13:00:00.000Z")).toBe("");
  });
});

describe("formatDateTime", () => {
  it("devuelve un string no vacío para una fecha ISO válida", () => {
    const result = formatDateTime("2026-01-01T12:00:00.000Z");
    expect(result).not.toBe("");
    expect(typeof result).toBe("string");
  });

  it("devuelve string vacío si no se pasa fecha", () => {
    expect(formatDateTime(null)).toBe("");
    expect(formatDateTime(undefined)).toBe("");
  });

  it("devuelve string vacío para una fecha inválida", () => {
    expect(formatDateTime("no-es-una-fecha")).toBe("");
  });
});
