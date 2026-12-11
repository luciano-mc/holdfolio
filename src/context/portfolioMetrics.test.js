import { describe, it, expect } from "vitest";
import {
  isValidTransaction,
  getHeldAmount,
  getNonLivePriceSymbols,
  calculateAverageCostFIFO,
  calculateRealizedGainFIFO,
  buildAssetsFromTransactions,
  calculatePortfolioMetrics,
  getBestPerformer,
  getWorstPerformer,
  generatePortfolioSummary,
  calculateTotalDividends,
  getTopHolding,
  calculateAnnualizedReturn,
  generateHistoricalPortfolioData,
  CONCENTRATION_WARNING_THRESHOLD,
} from "./portfolioMetrics.js";

const tx = (overrides = {}) => ({
  id: overrides.id ?? "tx-1",
  symbol: "AAPL",
  name: "Apple",
  assetType: "stock",
  type: "buy",
  amount: 10,
  price: 100,
  date: "2024-01-01",
  ...overrides,
});

describe("isValidTransaction", () => {
  it("acepta una transacción de compra bien formada", () => {
    expect(isValidTransaction(tx())).toBe(true);
  });

  it("rechaza cantidades negativas o cero", () => {
    expect(isValidTransaction(tx({ amount: 0 }))).toBe(false);
    expect(isValidTransaction(tx({ amount: -5 }))).toBe(false);
  });

  it("rechaza precios negativos o cero", () => {
    expect(isValidTransaction(tx({ price: 0 }))).toBe(false);
  });

  it("rechaza tipos de activo u operación desconocidos", () => {
    expect(isValidTransaction(tx({ assetType: "bond" }))).toBe(false);
    expect(isValidTransaction(tx({ type: "transfer" }))).toBe(false);
  });

  it("acepta 'dividend' como tipo de operación válido", () => {
    expect(isValidTransaction(tx({ type: "dividend", amount: 12.5, price: 1 }))).toBe(
      true
    );
  });

  it("rechaza fechas inválidas", () => {
    expect(isValidTransaction(tx({ date: "no-es-una-fecha" }))).toBe(false);
  });

  it("rechaza símbolos vacíos o ausentes", () => {
    expect(isValidTransaction(tx({ symbol: "" }))).toBe(false);
    expect(isValidTransaction(tx({ symbol: undefined }))).toBe(false);
  });

  it("rechaza valores nulos o indefinidos", () => {
    expect(isValidTransaction(null)).toBe(false);
    expect(isValidTransaction(undefined)).toBe(false);
  });

  it("rechaza una venta que supera lo que se tiene en cartera", () => {
    const existing = [tx({ id: "1", type: "buy", amount: 10 })];
    expect(
      isValidTransaction(tx({ id: "2", type: "sell", amount: 11 }), existing)
    ).toBe(false);
  });

  it("acepta una venta que no supera lo que se tiene en cartera", () => {
    const existing = [tx({ id: "1", type: "buy", amount: 10 })];
    expect(
      isValidTransaction(tx({ id: "2", type: "sell", amount: 10 }), existing)
    ).toBe(true);
  });

  it("rechaza vender un símbolo del que no hay historial", () => {
    expect(isValidTransaction(tx({ type: "sell", amount: 1 }), [])).toBe(false);
  });

  it("tolera un error de redondeo mínimo al vender exactamente todo", () => {
    const existing = [tx({ id: "1", type: "buy", amount: 0.1 + 0.2 })]; // 0.30000000000000004
    expect(
      isValidTransaction(tx({ id: "2", type: "sell", amount: 0.3 }), existing)
    ).toBe(true);
  });

  it("no confunde el historial de otros símbolos", () => {
    const existing = [tx({ id: "1", symbol: "MSFT", type: "buy", amount: 100 })];
    expect(
      isValidTransaction(tx({ id: "2", symbol: "AAPL", type: "sell", amount: 1 }), existing)
    ).toBe(false);
  });
});

describe("getHeldAmount", () => {
  it("devuelve 0 si no hay transacciones del símbolo", () => {
    expect(getHeldAmount([], "AAPL")).toBe(0);
  });

  it("suma compras y resta ventas", () => {
    const transactions = [
      tx({ id: "1", type: "buy", amount: 10 }),
      tx({ id: "2", type: "sell", amount: 4 }),
      tx({ id: "3", type: "buy", amount: 2 }),
    ];
    expect(getHeldAmount(transactions, "AAPL")).toBe(8);
  });

  it("ignora los dividendos", () => {
    const transactions = [
      tx({ id: "1", type: "buy", amount: 10 }),
      tx({ id: "2", type: "dividend", amount: 5, price: 1 }),
    ];
    expect(getHeldAmount(transactions, "AAPL")).toBe(10);
  });

  it("devuelve 0 con un input que no es array", () => {
    expect(getHeldAmount(null, "AAPL")).toBe(0);
    expect(getHeldAmount(undefined, "AAPL")).toBe(0);
  });
});

describe("calculateAverageCostFIFO", () => {
  it("devuelve el precio de compra cuando hay una sola compra", () => {
    const txs = [tx({ amount: 10, price: 100 })];
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(100);
  });

  it("promedia el costo entre varias compras a distinto precio", () => {
    const txs = [
      tx({ id: "1", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", amount: 10, price: 200, date: "2024-02-01" }),
    ];
    // (10*100 + 10*200) / 20 = 150
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(150);
  });

  it("consume los lotes más antiguos primero (FIFO) al vender", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "buy", amount: 10, price: 200, date: "2024-02-01" }),
      // Vende 10, que deberían salir del lote más antiguo (100), dejando
      // solo el lote de 200 vivo.
      tx({ id: "3", type: "sell", amount: 10, price: 250, date: "2024-03-01" }),
    ];
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(200);
  });

  it("devuelve 0 si no queda posición abierta", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "sell", amount: 10, price: 150, date: "2024-02-01" }),
    ];
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(0);
  });

  it("ignora transacciones de otros símbolos", () => {
    const txs = [
      tx({ id: "1", symbol: "AAPL", amount: 10, price: 100 }),
      tx({ id: "2", symbol: "MSFT", amount: 10, price: 500 }),
    ];
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(100);
  });

  it("no depende del orden de entrada del array (ordena por fecha internamente)", () => {
    const txs = [
      tx({ id: "2", amount: 10, price: 200, date: "2024-02-01" }),
      tx({ id: "1", amount: 10, price: 100, date: "2024-01-01" }),
    ];
    expect(calculateAverageCostFIFO(txs, "AAPL")).toBe(150);
  });
});

describe("calculateRealizedGainFIFO", () => {
  it("es 0 si no hubo ventas", () => {
    const txs = [tx({ amount: 10, price: 100 })];
    expect(calculateRealizedGainFIFO(txs, "AAPL")).toBe(0);
  });

  it("calcula la ganancia realizada de una venta simple", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "sell", amount: 10, price: 150, date: "2024-02-01" }),
    ];
    // 10 * (150 - 100) = 500
    expect(calculateRealizedGainFIFO(txs, "AAPL")).toBe(500);
  });

  it("calcula pérdida realizada (negativa) correctamente", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "sell", amount: 10, price: 80, date: "2024-02-01" }),
    ];
    expect(calculateRealizedGainFIFO(txs, "AAPL")).toBe(-200);
  });

  it("respeta el orden FIFO al calcular ganancias con múltiples lotes", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "buy", amount: 10, price: 200, date: "2024-02-01" }),
      // Vende 15: 10 del lote a 100 + 5 del lote a 200
      tx({ id: "3", type: "sell", amount: 15, price: 250, date: "2024-03-01" }),
    ];
    // 10*(250-100) + 5*(250-200) = 1500 + 250 = 1750
    expect(calculateRealizedGainFIFO(txs, "AAPL")).toBe(1750);
  });
});

describe("buildAssetsFromTransactions", () => {
  it("agrega compras del mismo símbolo en un solo activo", () => {
    const txs = [
      tx({ id: "1", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", amount: 5, price: 120, date: "2024-01-15" }),
    ];
    const assets = buildAssetsFromTransactions(txs, "stock", {
      stocks: {},
      cryptocurrencies: {},
    });
    expect(assets).toHaveLength(1);
    expect(assets[0].amount).toBe(15);
    expect(assets[0].totalInvested).toBe(10 * 100 + 5 * 120);
  });

  it("excluye activos cuya cantidad neta quedó en cero", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "sell", amount: 10, price: 120, date: "2024-02-01" }),
    ];
    const assets = buildAssetsFromTransactions(txs, "stock", {
      stocks: {},
      cryptocurrencies: {},
    });
    expect(assets).toHaveLength(0);
  });

  it("usa el precio de mercado actual si está disponible, y el último precio de transacción si no", () => {
    const txs = [tx({ amount: 10, price: 100, date: "2024-01-01" })];

    const withMarketPrice = buildAssetsFromTransactions(txs, "stock", {
      stocks: { AAPL: { currentPrice: 175 } },
      cryptocurrencies: {},
    });
    expect(withMarketPrice[0].currentPrice).toBe(175);

    const withoutMarketPrice = buildAssetsFromTransactions(txs, "stock", {
      stocks: {},
      cryptocurrencies: {},
    });
    expect(withoutMarketPrice[0].currentPrice).toBe(100);
  });

  describe("priceSource (live > manual > stale)", () => {
    const txs = [tx({ amount: 10, price: 100, date: "2024-01-01" })];
    const emptyMarketPrices = { stocks: {}, cryptocurrencies: {} };

    it("'live' cuando hay precio de mercado, sin importar si también hay uno manual", () => {
      const assets = buildAssetsFromTransactions(
        txs,
        "stock",
        { stocks: { AAPL: { currentPrice: 175, change24h: 2, changePercent24h: 1.1 } }, cryptocurrencies: {} },
        { AAPL: { price: 999, updatedAt: "2024-01-01T00:00:00.000Z" } }
      );
      expect(assets[0].priceSource).toBe("live");
      expect(assets[0].currentPrice).toBe(175);
      expect(assets[0].changePercent24h).toBe(1.1);
    });

    it("'manual' cuando no hay precio de mercado pero sí uno cargado a mano", () => {
      const assets = buildAssetsFromTransactions(txs, "stock", emptyMarketPrices, {
        AAPL: { price: 150, updatedAt: "2024-01-05T00:00:00.000Z" },
      });
      expect(assets[0].priceSource).toBe("manual");
      expect(assets[0].currentPrice).toBe(150);
      expect(assets[0].manualPriceUpdatedAt).toBe("2024-01-05T00:00:00.000Z");
      // Un precio manual no trae consigo un "cambio en 24hs" real.
      expect(assets[0].change24h).toBeNull();
      expect(assets[0].changePercent24h).toBeNull();
    });

    it("'stale' cuando no hay ni precio de mercado ni manual: cae al precio de la última transacción", () => {
      const assets = buildAssetsFromTransactions(txs, "stock", emptyMarketPrices, {});
      expect(assets[0].priceSource).toBe("stale");
      expect(assets[0].currentPrice).toBe(100);
      expect(assets[0].manualPriceUpdatedAt).toBeNull();
    });

    it("'stale' también cuando no se pasa manualPrices en absoluto (default)", () => {
      const assets = buildAssetsFromTransactions(txs, "stock", emptyMarketPrices);
      expect(assets[0].priceSource).toBe("stale");
    });

    it("un precio manual de OTRO símbolo no afecta a este activo", () => {
      const assets = buildAssetsFromTransactions(txs, "stock", emptyMarketPrices, {
        MSFT: { price: 300, updatedAt: "2024-01-05T00:00:00.000Z" },
      });
      expect(assets[0].priceSource).toBe("stale");
      expect(assets[0].currentPrice).toBe(100);
    });
  });

  it("filtra por tipo de activo (stock vs cryptocurrency)", () => {
    const txs = [
      tx({ id: "1", assetType: "stock", symbol: "AAPL" }),
      tx({ id: "2", assetType: "cryptocurrency", symbol: "BTC" }),
    ];
    const stocks = buildAssetsFromTransactions(txs, "stock", {
      stocks: {},
      cryptocurrencies: {},
    });
    expect(stocks).toHaveLength(1);
    expect(stocks[0].symbol).toBe("AAPL");
  });

  it("los dividendos no alteran la cantidad ni el costo, pero se acumulan en totalDividends", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "dividend", amount: 5, price: 1, date: "2024-02-01" }),
      tx({ id: "3", type: "dividend", amount: 3, price: 1, date: "2024-03-01" }),
    ];
    const assets = buildAssetsFromTransactions(txs, "stock", {
      stocks: {},
      cryptocurrencies: {},
    });
    expect(assets[0].amount).toBe(10);
    expect(assets[0].totalInvested).toBe(1000);
    expect(assets[0].totalDividends).toBe(8);
  });

  it("un dividendo posterior a la última compra no corrompe el último precio conocido", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      // El dividendo es la transacción más reciente, pero su "price" (1,
      // por convención) no debería usarse como precio de mercado.
      tx({ id: "2", type: "dividend", amount: 5, price: 1, date: "2024-06-01" }),
    ];
    const assets = buildAssetsFromTransactions(txs, "stock", {
      stocks: {}, // sin precio de mercado -> usa lastPrice como fallback
      cryptocurrencies: {},
    });
    expect(assets[0].currentPrice).toBe(100); // no 1
  });
});

describe("calculateTotalDividends", () => {
  it("suma todos los dividendos de todos los activos si no se pasa símbolo", () => {
    const txs = [
      tx({ id: "1", symbol: "AAPL", type: "dividend", amount: 5, price: 1 }),
      tx({ id: "2", symbol: "MSFT", type: "dividend", amount: 7, price: 1 }),
      tx({ id: "3", symbol: "AAPL", type: "buy", amount: 10, price: 100 }),
    ];
    expect(calculateTotalDividends(txs)).toBe(12);
  });

  it("filtra por símbolo cuando se especifica", () => {
    const txs = [
      tx({ id: "1", symbol: "AAPL", type: "dividend", amount: 5, price: 1 }),
      tx({ id: "2", symbol: "MSFT", type: "dividend", amount: 7, price: 1 }),
    ];
    expect(calculateTotalDividends(txs, "AAPL")).toBe(5);
  });

  it("devuelve 0 si no hay dividendos", () => {
    const txs = [tx({ type: "buy" })];
    expect(calculateTotalDividends(txs)).toBe(0);
  });
});

describe("getNonLivePriceSymbols", () => {
  const assetBase = (overrides = {}) => ({
    symbol: "AAPL",
    amount: 1,
    priceSource: "live",
    ...overrides,
  });

  it("devuelve [] si todos los activos tienen precio en vivo", () => {
    const assets = {
      stocks: [assetBase({ symbol: "AAPL", priceSource: "live" })],
      cryptocurrencies: [assetBase({ symbol: "BTC", priceSource: "live" })],
    };
    expect(getNonLivePriceSymbols(assets)).toEqual([]);
  });

  it("incluye símbolos con precio manual o 'stale', de ambas categorías", () => {
    const assets = {
      stocks: [assetBase({ symbol: "AAPL", priceSource: "manual" })],
      cryptocurrencies: [assetBase({ symbol: "MONEDAFICTICIA", priceSource: "stale" })],
    };
    expect(getNonLivePriceSymbols(assets)).toEqual(["AAPL", "MONEDAFICTICIA"]);
  });

  it("ignora activos sin tenencia actual (amount 0), aunque no tengan precio en vivo", () => {
    const assets = {
      stocks: [assetBase({ symbol: "AAPL", amount: 0, priceSource: "stale" })],
      cryptocurrencies: [],
    };
    expect(getNonLivePriceSymbols(assets)).toEqual([]);
  });

  it("no rompe con assets vacíos o indefinidos", () => {
    expect(getNonLivePriceSymbols({ stocks: [], cryptocurrencies: [] })).toEqual([]);
    expect(getNonLivePriceSymbols({})).toEqual([]);
    expect(getNonLivePriceSymbols(undefined)).toEqual([]);
  });
});

describe("getTopHolding", () => {
  it("identifica el activo con mayor valor en dólares, no mayor cantidad", () => {
    const manyCheapShares = {
      symbol: "PENNY",
      amount: 1000,
      currentPrice: 0.5, // $500 total
      averagePurchasePrice: 0.4,
    };
    const fewExpensiveShares = {
      symbol: "BRK",
      amount: 2,
      currentPrice: 400, // $800 total
      averagePurchasePrice: 350,
    };
    const top = getTopHolding({
      stocks: [manyCheapShares, fewExpensiveShares],
      cryptocurrencies: [],
    });
    expect(top.symbol).toBe("BRK");
    // 800 / (500+800) = 61.53...%
    expect(top.weight).toBeCloseTo(61.538, 2);
  });

  it("devuelve null si no hay activos", () => {
    expect(getTopHolding({ stocks: [], cryptocurrencies: [] })).toBe(null);
  });

  it("el umbral de advertencia de concentración está definido y es razonable", () => {
    expect(CONCENTRATION_WARNING_THRESHOLD).toBeGreaterThan(0);
    expect(CONCENTRATION_WARNING_THRESHOLD).toBeLessThanOrEqual(100);
  });
});

describe("calculateAnnualizedReturn (XIRR)", () => {
  it("devuelve null si no hay transacciones", () => {
    expect(calculateAnnualizedReturn([], 0)).toBe(null);
  });

  it("devuelve null con muy poca historia (< 30 días)", () => {
    const today = new Date("2024-06-15");
    const txs = [tx({ date: "2024-06-10", amount: 10, price: 100 })];
    expect(calculateAnnualizedReturn(txs, 1050, today)).toBe(null);
  });

  it("calcula ~10% para una única compra hace exactamente 1 año con +10% de valor", () => {
    const asOf = new Date("2024-01-01T00:00:00.000Z");
    const oneYearAgo = new Date("2023-01-01T00:00:00.000Z");
    const txs = [
      tx({
        date: oneYearAgo.toISOString(),
        amount: 10,
        price: 100, // invertí $1000
      }),
    ];
    // Vale $1100 hoy → +10% en ~1 año → XIRR ≈ 10%
    const result = calculateAnnualizedReturn(txs, 1100, asOf);
    expect(result).not.toBeNull();
    expect(result).toBeCloseTo(10, 0);
  });

  it("calcula ~0% si el valor actual es igual a lo invertido", () => {
    const asOf = new Date("2024-01-01T00:00:00.000Z");
    const oneYearAgo = new Date("2023-01-01T00:00:00.000Z");
    const txs = [tx({ date: oneYearAgo.toISOString(), amount: 10, price: 100 })];
    const result = calculateAnnualizedReturn(txs, 1000, asOf);
    expect(result).toBeCloseTo(0, 0);
  });

  it("da un resultado negativo si el valor actual es menor a lo invertido", () => {
    const asOf = new Date("2024-01-01T00:00:00.000Z");
    const oneYearAgo = new Date("2023-01-01T00:00:00.000Z");
    const txs = [tx({ date: oneYearAgo.toISOString(), amount: 10, price: 100 })];
    const result = calculateAnnualizedReturn(txs, 900, asOf);
    expect(result).toBeLessThan(0);
  });

  it("la tasa devuelta hace que el valor presente neto de todos los flujos sea ~0 (autoconsistencia)", () => {
    const asOf = new Date("2024-01-01T00:00:00.000Z");
    const txs = [
      tx({ id: "1", date: "2022-01-01T00:00:00.000Z", type: "buy", amount: 10, price: 100 }),
      tx({ id: "2", date: "2022-07-01T00:00:00.000Z", type: "buy", amount: 5, price: 120 }),
      tx({ id: "3", date: "2023-03-01T00:00:00.000Z", type: "sell", amount: 3, price: 150 }),
    ];
    const currentValue = 1800;
    const rate = calculateAnnualizedReturn(txs, currentValue, asOf);
    expect(rate).not.toBeNull();

    // Reconstruye los mismos flujos de caja que la función y verifica que,
    // a la tasa devuelta, el NPV es (casi) cero — es la propiedad que
    // define una tasa XIRR válida, independientemente del valor exacto.
    const cashflows = [
      { date: new Date("2022-01-01T00:00:00.000Z"), amount: -1000 },
      { date: new Date("2022-07-01T00:00:00.000Z"), amount: -600 },
      { date: new Date("2023-03-01T00:00:00.000Z"), amount: 450 },
      { date: asOf, amount: currentValue },
    ];
    const firstDate = cashflows[0].date;
    const DAY_MS = 1000 * 60 * 60 * 24;
    const npv = cashflows.reduce((sum, cf) => {
      const years = (cf.date - firstDate) / DAY_MS / 365;
      return sum + cf.amount / Math.pow(1 + rate / 100, years);
    }, 0);
    expect(Math.abs(npv)).toBeLessThan(1);
  });

  it("incluye los dividendos como flujo de caja positivo", () => {
    const asOf = new Date("2024-01-01T00:00:00.000Z");
    const oneYearAgo = new Date("2023-01-01T00:00:00.000Z");
    const withoutDividend = calculateAnnualizedReturn(
      [tx({ date: oneYearAgo.toISOString(), amount: 10, price: 100 })],
      1000,
      asOf
    );
    const withDividend = calculateAnnualizedReturn(
      [
        tx({ id: "1", date: oneYearAgo.toISOString(), amount: 10, price: 100 }),
        tx({ id: "2", type: "dividend", date: "2023-06-01T00:00:00.000Z", amount: 20, price: 1 }),
      ],
      1000,
      asOf
    );
    // Con un dividendo de más, el retorno anualizado debería ser mayor
    // (recibiste $20 extra que el cálculo sin dividendo no contempla).
    expect(withDividend).toBeGreaterThan(withoutDividend);
  });
});

describe("generateHistoricalPortfolioData: costoInvertido", () => {
  it("acumula compras menos ventas, sin contar dividendos", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "dividend", amount: 5, price: 1, date: "2024-02-01" }),
      tx({ id: "3", type: "buy", amount: 5, price: 120, date: "2024-03-01" }),
    ];
    const history = generateHistoricalPortfolioData(txs, null);
    // 3 transacciones -> 3 puntos (sin punto "hoy" porque no pasamos summary)
    expect(history).toHaveLength(3);
    expect(history[0].costoInvertido).toBe(1000); // solo la primera compra
    expect(history[1].costoInvertido).toBe(1000); // el dividendo no suma
    expect(history[2].costoInvertido).toBe(1000 + 600); // segunda compra
  });

  it("una venta resta del costo invertido, nunca queda negativo", () => {
    const txs = [
      tx({ id: "1", type: "buy", amount: 10, price: 100, date: "2024-01-01" }),
      tx({ id: "2", type: "sell", amount: 10, price: 150, date: "2024-02-01" }),
      tx({ id: "3", type: "sell", amount: 1, price: 150, date: "2024-03-01" }), // dato inconsistente
    ];
    const history = generateHistoricalPortfolioData(txs, null);
    expect(history[1].costoInvertido).toBe(0);
    expect(history[2].costoInvertido).toBe(0); // clamp, no -150
  });
});

describe("calculatePortfolioMetrics / generatePortfolioSummary", () => {
  const stockAsset = {
    symbol: "AAPL",
    amount: 10,
    currentPrice: 150,
    averagePurchasePrice: 100,
  };
  const cryptoAsset = {
    symbol: "BTC",
    amount: 1,
    currentPrice: 50000,
    averagePurchasePrice: 40000,
  };

  it("calcula valor actual, invertido y ganancia por categoría y total", () => {
    const metrics = calculatePortfolioMetrics({
      stocks: [stockAsset],
      cryptocurrencies: [cryptoAsset],
    });

    expect(metrics.stocks.currentValue).toBe(1500);
    expect(metrics.stocks.invested).toBe(1000);
    expect(metrics.stocks.gainLoss).toBe(500);

    expect(metrics.cryptocurrencies.currentValue).toBe(50000);
    expect(metrics.total.currentValue).toBe(51500);
    expect(metrics.total.invested).toBe(41000);
  });

  it("no divide por cero si no hay nada invertido en una categoría", () => {
    const metrics = calculatePortfolioMetrics({ stocks: [], cryptocurrencies: [] });
    expect(metrics.total.gainLossPercentage).toBe(0);
  });

  it("genera un resumen consistente con las métricas subyacentes", () => {
    const summary = generatePortfolioSummary({
      stocks: [stockAsset],
      cryptocurrencies: [cryptoAsset],
    });

    expect(summary.totalValue).toBe(51500);
    expect(summary.numberOfAssets).toBe(2);
    // AAPL: (150-100)/100 = +50% · BTC: (50000-40000)/40000 = +25%
    expect(summary.bestPerformer.symbol).toBe("AAPL");
  });
});

describe("getBestPerformer / getWorstPerformer", () => {
  it("elige el activo con mayor porcentaje de ganancia, no el de mayor ganancia absoluta", () => {
    const smallButBigGainPercent = {
      symbol: "SMALL",
      amount: 1,
      currentPrice: 20,
      averagePurchasePrice: 10, // +100%
    };
    const bigButSmallGainPercent = {
      symbol: "BIG",
      amount: 100,
      currentPrice: 105,
      averagePurchasePrice: 100, // +5%, pero gana más en absoluto ($500 vs $10)
    };

    const best = getBestPerformer({
      stocks: [smallButBigGainPercent, bigButSmallGainPercent],
      cryptocurrencies: [],
    });
    expect(best.symbol).toBe("SMALL");
  });

  it("elige el activo con mayor pérdida porcentual como peor", () => {
    const worst = getWorstPerformer({
      stocks: [
        { symbol: "A", amount: 1, currentPrice: 90, averagePurchasePrice: 100 }, // -10%
        { symbol: "B", amount: 1, currentPrice: 50, averagePurchasePrice: 100 }, // -50%
      ],
      cryptocurrencies: [],
    });
    expect(worst.symbol).toBe("B");
  });

  it("devuelve el placeholder EMPTY_PERFORMER si no hay activos", () => {
    const best = getBestPerformer({ stocks: [], cryptocurrencies: [] });
    expect(best.symbol).toBe("-");
  });
});
