import { describe, it, expect } from "vitest";
import {
  portfolioReducer,
  SET_PORTFOLIO,
  ADD_TRANSACTION,
  DELETE_TRANSACTION,
  DELETE_ASSET,
  UPDATE_SETTINGS,
  SET_MARKET_PRICES,
  RESET_PORTFOLIO,
  SET_MANUAL_PRICE,
  DELETE_MANUAL_PRICE,
} from "./portfolioReducer.js";

const baseState = () =>
  portfolioReducer(null, {
    type: SET_PORTFOLIO,
    payload: {
      transactions: [],
      assets: { stocks: [], cryptocurrencies: [] },
      portfolioSummary: {},
      settings: {
        currency: "USD",
        language: "es",
        theme: "light",
        marketPrices: { stocks: {}, cryptocurrencies: {} },
        customColors: {},
      },
    },
  });

const buyTx = (overrides = {}) => ({
  id: "tx-1",
  symbol: "AAPL",
  name: "Apple",
  assetType: "stock",
  type: "buy",
  amount: 10,
  price: 100,
  date: "2024-01-01",
  ...overrides,
});

describe("portfolioReducer", () => {
  it("ADD_TRANSACTION agrega la transacción y recalcula assets/summary", () => {
    const state = baseState();
    const next = portfolioReducer(state, {
      type: ADD_TRANSACTION,
      payload: buyTx(),
    });

    expect(next.transactions).toHaveLength(1);
    expect(next.assets.stocks).toHaveLength(1);
    expect(next.assets.stocks[0].amount).toBe(10);
    expect(next.portfolioSummary.numberOfAssets).toBe(1);
  });

  it("DELETE_TRANSACTION elimina solo la transacción indicada y recalcula", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx({ id: "1" }) });
    state = portfolioReducer(state, {
      type: ADD_TRANSACTION,
      payload: buyTx({ id: "2", symbol: "MSFT" }),
    });

    const next = portfolioReducer(state, { type: DELETE_TRANSACTION, payload: "1" });

    expect(next.transactions).toHaveLength(1);
    expect(next.transactions[0].id).toBe("2");
    expect(next.assets.stocks.map((a) => a.symbol)).toEqual(["MSFT"]);
  });

  it("DELETE_ASSET elimina todas las transacciones de ese símbolo", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx({ id: "1" }) });
    state = portfolioReducer(state, {
      type: ADD_TRANSACTION,
      payload: buyTx({ id: "2", symbol: "AAPL", amount: 5 }),
    });
    state = portfolioReducer(state, {
      type: ADD_TRANSACTION,
      payload: buyTx({ id: "3", symbol: "MSFT" }),
    });

    const next = portfolioReducer(state, { type: DELETE_ASSET, payload: "AAPL" });

    expect(next.transactions).toHaveLength(1);
    expect(next.transactions[0].symbol).toBe("MSFT");
  });

  it("UPDATE_SETTINGS mezcla los settings sin pisar los que no cambian", () => {
    const state = baseState();
    const next = portfolioReducer(state, {
      type: UPDATE_SETTINGS,
      payload: { theme: "dark" },
    });

    expect(next.settings.theme).toBe("dark");
    expect(next.settings.currency).toBe("USD"); // no se tocó
  });

  it("RESET_PORTFOLIO borra todas las transacciones y activos, pero conserva los settings", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx({ id: "1" }) });
    state = portfolioReducer(state, {
      type: UPDATE_SETTINGS,
      payload: { theme: "dark", currency: "EUR" },
    });

    const next = portfolioReducer(state, { type: RESET_PORTFOLIO });

    expect(next.transactions).toHaveLength(0);
    expect(next.assets.stocks).toHaveLength(0);
    expect(next.portfolioSummary.numberOfAssets).toBe(0);
    // Los settings NO se resetean junto con los datos.
    expect(next.settings.theme).toBe("dark");
    expect(next.settings.currency).toBe("EUR");
  });

  it("SET_MARKET_PRICES actualiza los precios y recalcula el valor de los activos existentes", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx() });

    const next = portfolioReducer(state, {
      type: SET_MARKET_PRICES,
      payload: {
        stocks: { AAPL: { currentPrice: 150, change24h: 5, changePercent24h: 3.4 } },
        cryptocurrencies: {},
        meta: { timestamp: "2024-01-02T00:00:00.000Z", cryptoOk: true, stocksOk: true },
      },
    });

    expect(next.assets.stocks[0].currentPrice).toBe(150);
    expect(next.portfolioSummary.totalValue).toBe(1500);
    expect(next.settings.marketPrices.stocks.AAPL.currentPrice).toBe(150);
  });

  it("SET_MANUAL_PRICE carga un precio manual y lo usa como currentPrice al no haber precio en vivo", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx() });

    const next = portfolioReducer(state, {
      type: SET_MANUAL_PRICE,
      payload: { symbol: "AAPL", price: 175 },
    });

    expect(next.assets.stocks[0].currentPrice).toBe(175);
    expect(next.assets.stocks[0].priceSource).toBe("manual");
    expect(next.settings.manualPrices.AAPL.price).toBe(175);
    expect(next.settings.manualPrices.AAPL.updatedAt).toBeTruthy();
  });

  it("el precio en vivo gana al manual si ambos existen para el mismo símbolo", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx() });
    state = portfolioReducer(state, {
      type: SET_MANUAL_PRICE,
      payload: { symbol: "AAPL", price: 175 },
    });

    const next = portfolioReducer(state, {
      type: SET_MARKET_PRICES,
      payload: {
        stocks: { AAPL: { currentPrice: 190, change24h: 1, changePercent24h: 0.5 } },
        cryptocurrencies: {},
        meta: { timestamp: "2024-01-02T00:00:00.000Z", cryptoOk: true, stocksOk: true },
      },
    });

    expect(next.assets.stocks[0].currentPrice).toBe(190);
    expect(next.assets.stocks[0].priceSource).toBe("live");
    // El precio manual sigue guardado (por si el símbolo pierde cobertura
    // de nuevo más adelante), solo que no se está usando ahora mismo.
    expect(next.settings.manualPrices.AAPL.price).toBe(175);
  });

  it("DELETE_MANUAL_PRICE quita el precio manual y el activo vuelve a 'stale'", () => {
    let state = baseState();
    state = portfolioReducer(state, { type: ADD_TRANSACTION, payload: buyTx({ price: 100 }) });
    state = portfolioReducer(state, {
      type: SET_MANUAL_PRICE,
      payload: { symbol: "AAPL", price: 175 },
    });

    const next = portfolioReducer(state, {
      type: DELETE_MANUAL_PRICE,
      payload: "AAPL",
    });

    expect(next.settings.manualPrices.AAPL).toBeUndefined();
    expect(next.assets.stocks[0].priceSource).toBe("stale");
    // Sin precio manual ni en vivo, cae al precio de la última transacción.
    expect(next.assets.stocks[0].currentPrice).toBe(100);
  });

  it("una acción desconocida devuelve el mismo estado sin modificarlo", () => {
    const state = baseState();
    const next = portfolioReducer(state, { type: "ACCION_INEXISTENTE" });
    expect(next).toBe(state);
  });
});
