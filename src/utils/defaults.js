// src/constants/defaults.js
export const EMPTY_PERFORMER = {
  symbol: "-",
  name: "Sin datos",
  currentPrice: 0,
  averagePurchasePrice: 0,
  unrealizedGain: 0,
  changePercent24h: 0,
};

export const DEFAULT_SETTINGS = {
  currency: "EUR",
  language: "es",
  theme: "light",
  marketPrices: { stocks: {}, cryptocurrencies: {} },
  marketPricesMeta: null,
  customColors: {},
  // Precios cargados a mano por el usuario, por símbolo, para activos sin
  // cotización automática (ticker inventado, sin cobertura de ninguna API,
  // etc.). Solo se usan como respaldo cuando no hay precio en vivo — ver
  // `buildAssetsFromTransactions` en portfolioMetrics.js, que decide la
  // prioridad real. No requiere una migración de schema: al ser una clave
  // nueva con default `{}`, los usuarios existentes simplemente la
  // reciben vacía la primera vez que abran la versión nueva.
  manualPrices: {},
};

export const EMPTY_TRANSACTIONS = [];

export const EMPTY_PORTFOLIO_DATA = {
  transactions: EMPTY_TRANSACTIONS,
  assets: {
    stocks: [],
    cryptocurrencies: [],
  },
  portfolioSummary: {
    totalValue: 0,
    totalInvested: 0,
    totalProfit: 0,
    profitPercentage: 0,
    numberOfAssets: 0,
    breakdown: {
      stocks: {
        currentValue: 0,
        invested: 0,
        gainLoss: 0,
        gainLossPercentage: 0,
        count: 0,
      },
      cryptocurrencies: {
        currentValue: 0,
        invested: 0,
        gainLoss: 0,
        gainLossPercentage: 0,
        count: 0,
      },
      total: {
        currentValue: 0,
        invested: 0,
        gainLoss: 0,
        gainLossPercentage: 0,
        count: 0,
      },
    },
    bestPerformer: EMPTY_PERFORMER,
    worstPerformer: EMPTY_PERFORMER,
  },
  settings: DEFAULT_SETTINGS,
};