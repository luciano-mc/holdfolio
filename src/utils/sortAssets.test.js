import { describe, it, expect } from "vitest";
import { sortAssets, toggleSortConfig } from "./sortAssets.js";

const asset = (overrides) => ({
  symbol: "AAA",
  assetType: "stock",
  amount: 1,
  currentPrice: 10,
  averagePurchasePrice: 10,
  realizedGain: 0,
  unrealizedGain: 0,
  ...overrides,
});

const symbols = (list) => list.map((a) => a.symbol);

describe("sortAssets", () => {
  const list = [
    asset({ symbol: "MSFT", amount: 2, currentPrice: 300 }),
    asset({ symbol: "AAPL", amount: 10, currentPrice: 100 }),
    asset({ symbol: "BTC", assetType: "cryptocurrency", amount: 0.5, currentPrice: 60000 }),
  ];

  it("sin columna activa devuelve el mismo array, sin reordenar", () => {
    expect(sortAssets(list, { key: null, direction: "asc" })).toBe(list);
  });

  it("una columna desconocida tampoco reordena (no rompe)", () => {
    expect(sortAssets(list, { key: "inexistente", direction: "asc" })).toBe(list);
  });

  it("ordena texto alfabéticamente (símbolo), asc y desc", () => {
    expect(symbols(sortAssets(list, { key: "symbol", direction: "asc" }))).toEqual(["AAPL", "BTC", "MSFT"]);
    expect(symbols(sortAssets(list, { key: "symbol", direction: "desc" }))).toEqual(["MSFT", "BTC", "AAPL"]);
  });

  it("ordena por tipo de activo", () => {
    const sorted = sortAssets(list, { key: "assetType", direction: "asc" });
    expect(sorted[0].symbol).toBe("BTC"); // "cryptocurrency" < "stock"
  });

  it("ordena numéricamente (cantidad), no como texto", () => {
    // Como texto "10" < "2"; numéricamente 0.5 < 2 < 10.
    expect(symbols(sortAssets(list, { key: "amount", direction: "asc" }))).toEqual(["BTC", "MSFT", "AAPL"]);
  });

  it("'totalValue' ordena por cantidad × precio, no por precio solo", () => {
    // MSFT 600, AAPL 1000, BTC 30000
    expect(symbols(sortAssets(list, { key: "totalValue", direction: "desc" }))).toEqual(["BTC", "AAPL", "MSFT"]);
  });

  it("'roi' ordena por ganancia latente / capital invertido (no por ganancia absoluta)", () => {
    const rois = [
      asset({ symbol: "GRANDE", amount: 100, averagePurchasePrice: 100, unrealizedGain: 1000 }), // 10%
      asset({ symbol: "CHICO", amount: 1, averagePurchasePrice: 10, unrealizedGain: 5 }), // 50%
    ];
    expect(symbols(sortAssets(rois, { key: "roi", direction: "desc" }))).toEqual(["CHICO", "GRANDE"]);
  });

  it("'roi' con capital invertido 0 no genera NaN ni rompe el orden", () => {
    const rois = [
      asset({ symbol: "SINCOSTO", amount: 5, averagePurchasePrice: 0, unrealizedGain: 50 }),
      asset({ symbol: "NORMAL", amount: 1, averagePurchasePrice: 10, unrealizedGain: 5 }),
    ];
    expect(() => sortAssets(rois, { key: "roi", direction: "asc" })).not.toThrow();
    expect(symbols(sortAssets(rois, { key: "roi", direction: "asc" }))[0]).toBe("SINCOSTO");
  });

  it("no muta el array original", () => {
    const copy = [...list];
    sortAssets(list, { key: "symbol", direction: "asc" });
    expect(list).toEqual(copy);
  });
});

describe("toggleSortConfig", () => {
  it("una columna nueva arranca descendente", () => {
    expect(toggleSortConfig({ key: null, direction: "asc" }, "amount")).toEqual({
      key: "amount",
      direction: "desc",
    });
  });

  it("click en la misma columna alterna asc/desc", () => {
    const first = toggleSortConfig({ key: null, direction: "asc" }, "amount"); // desc
    const second = toggleSortConfig(first, "amount");
    const third = toggleSortConfig(second, "amount");
    expect(second.direction).toBe("asc");
    expect(third.direction).toBe("desc");
  });

  it("cambiar de columna reinicia a descendente", () => {
    const prev = { key: "amount", direction: "asc" };
    expect(toggleSortConfig(prev, "symbol")).toEqual({ key: "symbol", direction: "desc" });
  });
});
