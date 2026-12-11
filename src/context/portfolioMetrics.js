import { EMPTY_PERFORMER } from "../utils/defaults.js";

// Tolerancia para comparaciones de punto flotante en cantidades de activos
// (relevante sobre todo para cripto, donde se manejan fracciones muy
// pequeñas, ej. 0.00000001 BTC). Sin esto, "vender exactamente todo lo que
// tenés" podría rechazarse por un error de redondeo de milésimas.
const AMOUNT_EPSILON = 1e-8;

// Cantidad neta que queda de un símbolo dado un historial de transacciones
// (compras menos ventas; los dividendos no afectan la cantidad de
// unidades). Es la fuente de verdad a nivel dominio para "cuánto tenés",
// reutilizada tanto por la validación de ventas como por cualquier otro
// lugar que necesite ese número sin reconstruir el activo completo.
export const getHeldAmount = (transactions, symbol) => {
  if (!Array.isArray(transactions)) return 0;

  return transactions
    .filter((tx) => tx.symbol === symbol)
    .reduce((amount, tx) => {
      if (tx.type === "buy") return amount + tx.amount;
      if (tx.type === "sell") return amount - tx.amount;
      return amount;
    }, 0);
};

// Validación básica de una transacción, más la regla de dominio de que no
// se puede vender más de lo que se tiene. `existingTransactions` es el
// historial ANTERIOR a esta transacción (no la incluye todavía); se pasa
// explícitamente en vez de leerse de un estado global para que la función
// siga siendo pura y testeable de forma aislada. Se valida acá —y no solo
// en el formulario— para que la regla se cumpla sin importar por dónde
// entre la transacción (form, importación de backup, un futuro script,
// etc.): el formulario ya la chequea antes para dar feedback inmediato,
// pero esta es la que realmente la hace cumplir.
export const isValidTransaction = (tx, existingTransactions = []) => {
  if (!tx) return false;

  const validTypes = ["cryptocurrency", "stock"];
  const validOperations = ["buy", "sell", "dividend"];

  const basicallyValid =
    typeof tx.symbol === "string" &&
    tx.symbol.trim().length > 0 &&
    validTypes.includes(tx.assetType) &&
    validOperations.includes(tx.type) &&
    typeof tx.amount === "number" &&
    tx.amount > 0 &&
    typeof tx.price === "number" &&
    tx.price > 0 &&
    !isNaN(new Date(tx.date).getTime());

  if (!basicallyValid) return false;

  if (tx.type === "sell") {
    const held = getHeldAmount(existingTransactions, tx.symbol);
    if (tx.amount > held + AMOUNT_EPSILON) return false;
  }

  return true;
};

// FIFO: Costo promedio
export const calculateAverageCostFIFO = (transactions, symbol) => {
  if (!Array.isArray(transactions)) return 0;

  const assetTxs = transactions
    .filter((tx) => tx.symbol === symbol)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const buys = [];
  let remainingAmount = 0;

  for (const tx of assetTxs) {
    if (tx.type === "buy") {
      buys.push({ amount: tx.amount, price: tx.price });
      remainingAmount += tx.amount;
    } else if (tx.type === "sell") {
      let toRemove = tx.amount;
      while (toRemove > 0 && buys.length > 0) {
        const buy = buys[0];
        const removeAmount = Math.min(toRemove, buy.amount);
        buy.amount -= removeAmount;
        remainingAmount -= removeAmount;
        toRemove -= removeAmount;
        if (buy.amount === 0) buys.shift();
      }
    }
  }

  const totalCost =
    buys.length > 0 ? buys.reduce((acc, b) => acc + b.amount * b.price, 0) : 0;

  return remainingAmount > 0 ? totalCost / remainingAmount : 0;
};

// FIFO: Ganancia realizada
export const calculateRealizedGainFIFO = (transactions, symbol) => {
  if (!Array.isArray(transactions)) return 0;

  const assetTxs = transactions
    .filter((tx) => tx.symbol === symbol)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const buys = [];
  let realizedGain = 0;

  for (const tx of assetTxs) {
    if (tx.type === "buy") {
      buys.push({ amount: tx.amount, price: tx.price });
    } else if (tx.type === "sell") {
      let remainingToSell = tx.amount;
      while (remainingToSell > 0 && buys.length > 0) {
        const buy = buys[0];
        const sellAmount = Math.min(remainingToSell, buy.amount);
        realizedGain += sellAmount * (tx.price - buy.price);
        buy.amount -= sellAmount;
        remainingToSell -= sellAmount;
        if (buy.amount === 0) buys.shift();
      }
    }
  }

  return realizedGain;
};

// De dónde sale el precio actual de un activo, en orden de prioridad:
// - "live": vino de la última actualización de precios de mercado
//   (Stooq/Yahoo/CoinGecko). Es la fuente más confiable, siempre gana si
//   está disponible, incluso si había un precio manual cargado antes (si
//   un símbolo que no tenía cobertura la consigue más adelante, tiene
//   sentido que la app vuelva a confiar en el precio real).
// - "manual": no hay precio en vivo para este símbolo, pero el usuario
//   cargó uno a mano (ver `setManualPrice` en PortfolioContext).
// - "stale": no hay precio en vivo NI precio manual — se usa el precio de
//   la última transacción como mejor estimación disponible, pero es un
//   número que no se actualiza solo y puede estar muy desactualizado.
export const PRICE_SOURCE = {
  LIVE: "live",
  MANUAL: "manual",
  STALE: "stale",
};

// Construcción de activos
export const buildAssetsFromTransactions = (
  transactions,
  assetType,
  marketPrices,
  manualPrices = {}
) => {
  const filtered = transactions.filter((tx) => tx.assetType === assetType);
  const assetMap = {};

  filtered.forEach(({ id, symbol, name, type, amount, price, date }) => {
    if (!assetMap[symbol]) {
      assetMap[symbol] = {
        id,
        symbol,
        name,
        assetType,
        amount: 0,
        totalInvested: 0,
        totalDividends: 0,
        // Los dividendos no representan un precio de mercado real (ver
        // más abajo, se registran con price=1 por convención), así que no
        // deben "contaminar" el último precio conocido del activo si
        // resultan ser la transacción más reciente.
        lastPrice: type === "dividend" ? 0 : price,
        lastDate: type === "dividend" ? null : date,
      };
    }

    if (type === "buy") {
      assetMap[symbol].amount += amount;
      assetMap[symbol].totalInvested += amount * price;
    } else if (type === "sell") {
      assetMap[symbol].amount -= amount;
    } else if (type === "dividend") {
      // Los dividendos son ingresos en efectivo: no alteran la cantidad
      // de unidades en cartera ni el costo de compra.
      assetMap[symbol].totalDividends += amount * price;
    }

    if (
      type !== "dividend" &&
      (!assetMap[symbol].lastDate || new Date(date) > new Date(assetMap[symbol].lastDate))
    ) {
      assetMap[symbol].lastPrice = price;
      assetMap[symbol].lastDate = date;
    }
  });

  return Object.values(assetMap)
    .filter((a) => a.amount > 0)
    .map((a) => {
      const priceData =
        marketPrices?.[
          assetType === "cryptocurrency" ? "cryptocurrencies" : "stocks"
        ]?.[a.symbol] || {};
      const manualEntry = manualPrices?.[a.symbol];
      const hasLivePrice = typeof priceData.currentPrice === "number";

      let currentPrice;
      let priceSource;
      if (hasLivePrice) {
        currentPrice = priceData.currentPrice;
        priceSource = PRICE_SOURCE.LIVE;
      } else if (manualEntry) {
        currentPrice = manualEntry.price;
        priceSource = PRICE_SOURCE.MANUAL;
      } else {
        currentPrice = a.lastPrice;
        priceSource = PRICE_SOURCE.STALE;
      }

      const averagePurchasePrice = calculateAverageCostFIFO(
        transactions,
        a.symbol
      );
      const realizedGain = calculateRealizedGainFIFO(transactions, a.symbol);
      const unrealizedGain = a.amount * (currentPrice - averagePurchasePrice);

      return {
        ...a,
        purchasePrice: a.amount > 0 ? a.totalInvested / a.amount : 0,
        averagePurchasePrice,
        currentPrice,
        priceSource,
        manualPriceUpdatedAt: priceSource === PRICE_SOURCE.MANUAL ? manualEntry.updatedAt : null,
        // Con precio en vivo, change24h/changePercent24h reflejan el
        // movimiento real del mercado; con un precio manual o desactualizado
        // no hay ningún "cambio en 24hs" que mostrar, sería inventado.
        change24h: priceSource === PRICE_SOURCE.LIVE ? priceData.change24h ?? null : null,
        changePercent24h:
          priceSource === PRICE_SOURCE.LIVE ? priceData.changePercent24h ?? null : null,
        realizedGain,
        unrealizedGain,
      };
    });
};

// Dividendos: suma de ingresos por dividendos, opcionalmente filtrado por
// símbolo. No afectan la cantidad de unidades ni el costo de compra —
// son ingresos en efectivo aparte.
export const calculateTotalDividends = (transactions, symbol = null) => {
  if (!Array.isArray(transactions)) return 0;
  return transactions
    .filter((tx) => tx.type === "dividend" && (!symbol || tx.symbol === symbol))
    .reduce((sum, tx) => sum + tx.amount * tx.price, 0);
};

// Concentración: a partir de qué porcentaje de una sola posición
// consideramos que el portfolio está "poco diversificado".
export const CONCENTRATION_WARNING_THRESHOLD = 40;

// Mayor posición del portfolio (activo con más peso en $ sobre el total).
// Se usa para advertir sobre concentración/diversificación.
// Símbolos de activos CON tenencia actual (amount > 0) cuyo precio no viene
// de una cotización en vivo (ver PRICE_SOURCE más arriba). Se usa para
// avisar, en los totales agregados (Valor Total, Ganancia Latente Total),
// que esos números pueden no reflejar el valor de mercado real — sin que
// haga falta separar el total en dos, alcanza con decir cuáles activos no
// están actualizados.
export const getNonLivePriceSymbols = (assets) => {
  const all = [...(assets?.stocks || []), ...(assets?.cryptocurrencies || [])];
  return all
    .filter((a) => a.amount > 0 && a.priceSource && a.priceSource !== PRICE_SOURCE.LIVE)
    .map((a) => a.symbol);
};

export const getTopHolding = (assets) => {
  const candidates = [...assets.stocks, ...assets.cryptocurrencies].filter(
    (a) => a.amount > 0
  );
  if (candidates.length === 0) return null;

  const totalValue = candidates.reduce(
    (sum, a) => sum + a.amount * a.currentPrice,
    0
  );
  if (totalValue <= 0) return null;

  const top = candidates.reduce((best, current) =>
    current.amount * current.currentPrice > best.amount * best.currentPrice
      ? current
      : best
  );

  return {
    symbol: top.symbol,
    name: top.name,
    weight: ((top.amount * top.currentPrice) / totalValue) * 100,
  };
};

const DAY_MS = 1000 * 60 * 60 * 24;
// Con menos de un mes de historia, cualquier ganancia (incluso mínima) se
// anualiza a un porcentaje engañosamente enorme. Preferimos no mostrar
// nada a mostrar un número sin sentido.
const MIN_SPAN_DAYS_FOR_ANNUALIZED_RETURN = 30;

// Rendimiento anualizado (CAGR), calculado como XIRR: la tasa de interés
// constante que, aplicada a cada aporte/retiro en su fecha exacta, explica
// el valor actual del portfolio. Es el método correcto para una cartera
// con aportes en distintos momentos — a diferencia de un CAGR simple
// (que asume una única inversión inicial), esto sí refleja CUÁNDO entró
// cada peso. Se resuelve numéricamente (Newton-Raphson) porque no tiene
// una fórmula cerrada cuando hay más de dos flujos de caja.
//
// Devuelve un porcentaje (ej. 12.4 significa +12.4% anual), o `null` si no
// se puede calcular con confianza (sin transacciones, muy poca historia,
// o el método numérico no converge).
export const calculateAnnualizedReturn = (
  transactions,
  currentValue,
  asOfDate = new Date()
) => {
  if (!Array.isArray(transactions) || transactions.length === 0) return null;

  // Los dividendos también son un flujo de caja real (entra dinero), así
  // que se incluyen igual que una venta.
  const relevant = transactions.filter(
    (tx) => tx.type === "buy" || tx.type === "sell" || tx.type === "dividend"
  );
  if (relevant.length === 0) return null;

  const cashflows = relevant
    .map((tx) => ({
      date: new Date(tx.date),
      amount: tx.type === "buy" ? -(tx.amount * tx.price) : tx.amount * tx.price,
    }))
    .sort((a, b) => a.date - b.date);

  // Flujo final: "como si liquidaras todo hoy" al valor de mercado actual.
  const today = new Date(asOfDate);
  cashflows.push({ date: today, amount: currentValue });

  const firstDate = cashflows[0].date;
  const spanDays = (today - firstDate) / DAY_MS;
  if (spanDays < MIN_SPAN_DAYS_FOR_ANNUALIZED_RETURN) return null;

  const npv = (rate) =>
    cashflows.reduce((sum, cf) => {
      const years = (cf.date - firstDate) / DAY_MS / 365;
      return sum + cf.amount / Math.pow(1 + rate, years);
    }, 0);

  const npvDerivative = (rate) =>
    cashflows.reduce((sum, cf) => {
      const years = (cf.date - firstDate) / DAY_MS / 365;
      if (years === 0) return sum;
      return sum - (years * cf.amount) / Math.pow(1 + rate, years + 1);
    }, 0);

  let rate = 0.1;
  let converged = false;
  for (let i = 0; i < 100; i++) {
    const f = npv(rate);
    const fPrime = npvDerivative(rate);
    if (Math.abs(fPrime) < 1e-9) break;

    const nextRate = rate - f / fPrime;
    // La tasa no puede ser <= -100% (perder más del 100% no tiene sentido
    // matemático dentro de esta fórmula: dividiría por una base negativa).
    if (!isFinite(nextRate) || nextRate <= -1) break;

    if (Math.abs(nextRate - rate) < 1e-7) {
      rate = nextRate;
      converged = true;
      break;
    }
    rate = nextRate;
  }

  if (!converged || !isFinite(rate) || rate <= -1) return null;
  return rate * 100;
};

// Métricas del portfolio
export const calculatePortfolioMetrics = (assets) => {
  const calculate = (list) => {
    const currentValue = list.reduce(
      (acc, a) => acc + a.amount * a.currentPrice,
      0
    );
    const invested = list.reduce(
      (acc, a) => acc + a.amount * a.averagePurchasePrice,
      0
    );
    const gainLoss = currentValue - invested;
    const gainLossPercentage = invested > 0 ? (gainLoss / invested) * 100 : 0;

    return {
      currentValue,
      invested,
      gainLoss,
      gainLossPercentage,
      count: list.length,
    };
  };

  return {
    stocks: calculate(assets.stocks),
    cryptocurrencies: calculate(assets.cryptocurrencies),
    total: calculate([...assets.stocks, ...assets.cryptocurrencies]),
  };
};

// Mejor y peor rendimiento
export const getBestPerformer = (assets) => {
  const candidates = [...assets.stocks, ...assets.cryptocurrencies].filter(
    (a) => a.amount > 0
  );

  if (candidates.length === 0) return EMPTY_PERFORMER;

  return candidates.reduce((best, current) => {
    const currentGain =
      current.averagePurchasePrice > 0
        ? ((current.currentPrice - current.averagePurchasePrice) /
            current.averagePurchasePrice) *
          100
        : -Infinity;
    const bestGain =
      best.averagePurchasePrice > 0
        ? ((best.currentPrice - best.averagePurchasePrice) /
            best.averagePurchasePrice) *
          100
        : -Infinity;
    return currentGain > bestGain ? current : best;
  });
};

export const getWorstPerformer = (assets) => {
  const candidates = [...assets.stocks, ...assets.cryptocurrencies].filter(
    (a) => a.amount > 0
  );

  if (candidates.length === 0) return EMPTY_PERFORMER;

  return candidates.reduce((worst, current) => {
    const currentLoss =
      current.averagePurchasePrice > 0
        ? ((current.currentPrice - current.averagePurchasePrice) /
            current.averagePurchasePrice) *
          100
        : Infinity;
    const worstLoss =
      worst.averagePurchasePrice > 0
        ? ((worst.currentPrice - worst.averagePurchasePrice) /
            worst.averagePurchasePrice) *
          100
        : Infinity;
    return currentLoss < worstLoss ? current : worst;
  });
};

// Resumen del portfolio
export const generatePortfolioSummary = (assets) => {
  const metrics = calculatePortfolioMetrics(assets);
  return {
    totalValue: metrics.total.currentValue,
    totalInvested: metrics.total.invested,
    totalProfit: metrics.total.gainLoss,
    profitPercentage: metrics.total.gainLossPercentage,
    numberOfAssets: metrics.total.count,
    breakdown: metrics,
    bestPerformer: getBestPerformer(assets),
    worstPerformer: getWorstPerformer(assets),
  };
};

export const generateHistoricalPortfolioData = (transactions, portfolioSummary) => {
  const sorted = [...transactions].sort((a, b) => new Date(a.date) - new Date(b.date));
  const holdings = {};
  const history = [];
  // Costo neto invertido acumulado: compras menos ventas, a valor nominal
  // (no ajustado por FIFO). Es una simplificación deliberada — el costo
  // "exacto" de lo que queda en cartera en cada punto del pasado
  // requeriría re-ejecutar FIFO en cada fecha histórica. Esta cifra
  // responde a una pregunta más simple pero igual de útil: "¿cuánto dinero
  // neto puse hasta esta fecha?". Los dividendos no cuentan como
  // inversión, son ingresos.
  let netInvested = 0;

  // Construir historial a partir de transacciones
  sorted.forEach((tx) => {
    const { symbol, assetType, type, amount, price, date } = tx;

    if (!holdings[symbol]) {
      holdings[symbol] = {
        amount: 0,
        lastPrice: type === "dividend" ? 0 : price,
        assetType,
      };
    }

    if (type === "buy") {
      holdings[symbol].amount += amount;
      holdings[symbol].lastPrice = price;
      netInvested += amount * price;
    } else if (type === "sell") {
      holdings[symbol].amount -= amount;
      netInvested -= amount * price;
      // No actualizamos el precio en ventas
    }
    // Los dividendos no modifican holdings ni netInvested.

    let totalStocks = 0;
    let totalCrypto = 0;

    Object.values(holdings).forEach(({ amount, lastPrice, assetType }) => {
      const value = amount * lastPrice;
      if (assetType === "stock") totalStocks += value;
      else if (assetType === "cryptocurrency") totalCrypto += value;
    });

    history.push({
      date,
      acciones: totalStocks,
      criptomonedas: totalCrypto,
      total: totalStocks + totalCrypto,
      costoInvertido: Math.max(netInvested, 0),
    });
  });

  // Agregar punto actual si se proporciona portfolioSummary
  if (portfolioSummary) {
    const today = new Date().toISOString();
    const {
      totalValue,
      breakdown: { stocks, cryptocurrencies }
    } = portfolioSummary;

    history.push({
      date: today,
      acciones: stocks.currentValue,
      criptomonedas: cryptocurrencies.currentValue,
      total: totalValue,
      // Mismo cálculo de costo neto que el resto de la serie (no el
      // totalInvested basado en FIFO de portfolioSummary), para que la
      // línea sea internamente consistente de punta a punta.
      costoInvertido: Math.max(netInvested, 0),
    });
  }

  return history;
};


export const generateNetFlowHistory = (transactions) => {
  const sortedTxs = [...transactions].sort(
    (a, b) => new Date(a.date) - new Date(b.date)
  );

  const history = [];
  let accumulatedFlow = 0;

  sortedTxs.forEach((tx) => {
    const value = tx.amount * tx.price;
    const delta = tx.type === "buy" ? -value : value;
    accumulatedFlow += delta;

    history.push({
      date: tx.date,
      netFlow: accumulatedFlow,
    });
  });

  return history;
};
