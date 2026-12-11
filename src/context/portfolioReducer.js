import {
  buildAssetsFromTransactions,
  generatePortfolioSummary,
} from "./portfolioMetrics.js";

// 🎯 Acciones
export const SET_PORTFOLIO = "SET_PORTFOLIO";
export const UPDATE_SETTINGS = "UPDATE_SETTINGS";
export const ADD_TRANSACTION = "ADD_TRANSACTION";
export const DELETE_TRANSACTION = "DELETE_TRANSACTION";
export const DELETE_ASSET = "DELETE_ASSET";
export const SET_MARKET_PRICES = "SET_MARKET_PRICES";
export const RESET_PORTFOLIO = "RESET_PORTFOLIO";
export const SET_MANUAL_PRICE = "SET_MANUAL_PRICE";
export const DELETE_MANUAL_PRICE = "DELETE_MANUAL_PRICE";

// 🧠 Reducer puro
export function portfolioReducer(state, action) {
  switch (action.type) {
    case SET_PORTFOLIO:
      return action.payload;

    case UPDATE_SETTINGS: {
      const updatedSettings = { ...state.settings, ...action.payload };
      return { ...state, settings: updatedSettings };
    }

    case SET_MARKET_PRICES: {
      const updatedSettings = {
        ...state.settings,
        marketPrices: {
          cryptocurrencies: action.payload.cryptocurrencies,
          stocks: action.payload.stocks,
        },
        marketPricesMeta: action.payload.meta || state.settings.marketPricesMeta,
      };
      return updateWithTransactions(
        { ...state, settings: updatedSettings },
        state.transactions
      );
    }

    case ADD_TRANSACTION: {
      const updatedTransactions = [...state.transactions, action.payload];
      return updateWithTransactions(state, updatedTransactions);
    }

    case DELETE_TRANSACTION: {
      const updatedTransactions = state.transactions.filter(
        (tx) => tx.id !== action.payload
      );
      return updateWithTransactions(state, updatedTransactions);
    }

    case DELETE_ASSET: {
      const updatedTransactions = state.transactions.filter(
        (tx) => tx.symbol !== action.payload
      );
      return updateWithTransactions(state, updatedTransactions);
    }

    // Carga/actualiza el precio manual de un símbolo (ver PRICE_SOURCE en
    // portfolioMetrics.js). Vive en settings.manualPrices, igual que
    // marketPrices — así que, al igual que SET_MARKET_PRICES, requiere
    // recalcular assets/resumen después, no solo guardar el dato.
    case SET_MANUAL_PRICE: {
      const { symbol, price } = action.payload;
      const updatedSettings = {
        ...state.settings,
        manualPrices: {
          ...state.settings.manualPrices,
          [symbol]: { price, updatedAt: new Date().toISOString() },
        },
      };
      return updateWithTransactions(
        { ...state, settings: updatedSettings },
        state.transactions
      );
    }

    case DELETE_MANUAL_PRICE: {
      const remainingManualPrices = { ...state.settings.manualPrices };
      delete remainingManualPrices[action.payload];
      const updatedSettings = {
        ...state.settings,
        manualPrices: remainingManualPrices,
      };
      return updateWithTransactions(
        { ...state, settings: updatedSettings },
        state.transactions
      );
    }

    // Borra todas las transacciones (activos, historial, todo), pero
    // preserva las preferencias del usuario (moneda, idioma, tema,
    // colores) — "borrar mis datos" se entiende como el portafolio en sí,
    // no como resetear la app a un estado de fábrica.
    case RESET_PORTFOLIO:
      return updateWithTransactions(state, []);

    default:
      return state;
  }
}

// 🔁 Recalcular assets y resumen
function updateWithTransactions(state, newTransactions) {
  const marketPrices = state.settings.marketPrices;
  const manualPrices = state.settings.manualPrices || {};

  const updatedAssets = {
    stocks: buildAssetsFromTransactions(newTransactions, "stock", marketPrices, manualPrices).map((a) => ({
      ...a,
      type: "acciones",
    })),
    cryptocurrencies: buildAssetsFromTransactions(newTransactions, "cryptocurrency", marketPrices, manualPrices).map((a) => ({
      ...a,
      type: "crypto",
    })),
  };

  return {
    ...state,
    transactions: newTransactions,
    assets: updatedAssets,
    portfolioSummary: generatePortfolioSummary(updatedAssets),
  };
}
