// src/api/api.js
// Única capa del proyecto que realiza llamadas de red externas: tasas de cambio,
// precios de acciones y precios de criptomonedas. Todo lo demás vive en local
// (IndexedDB) y funciona sin conexión con el último precio conocido en caché.

import { httpGetJson, httpGetText, withRateLimitRetry } from "../utils/http.js";
import {
  getCoinIdCache,
  saveCoinIdCache as persistCoinIdCache,
  getStockResolutionCache,
  saveStockResolutionCache as persistStockResolutionCache,
} from "../utils/db.js";

// Valores de respaldo razonables mientras se carga la tasa real, para que
// nunca falte una conversión (aunque sea aproximada) incluso en el primer
// instante tras abrir la app o sin conexión.
export const FALLBACK_EXCHANGE_RATES = {
  USD: 1,
  EUR: 0.94,
  GBP: 0.82,
  JPY: 148.5,
  MXN: 17.2,
  ARS: 350,
};

let cachedRates = { ...FALLBACK_EXCHANGE_RATES };

// ─────────────────────────────────────────────
// Tasas de cambio
// ─────────────────────────────────────────────
export const fetchExchangeRates = async () => {
  try {
    const data = await httpGetJson(
      "https://open.er-api.com/v6/latest/USD",
      "/api/exchangerate/v6/latest/USD"
    );
    if (!data?.rates) throw new Error("Datos inválidos");
    cachedRates = data.rates;
    return cachedRates;
  } catch (error) {
    console.warn("Error al obtener tasas de cambio. Usando valores en caché.", error);
    return cachedRates;
  }
};

// ─────────────────────────────────────────────
// Criptomonedas (CoinGecko) — soporta cualquier símbolo, no solo BTC/ETH/XRP
// ─────────────────────────────────────────────
const COIN_ID_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días
// Un símbolo que no se encontró se vuelve a intentar bastante más seguido
// que uno que sí resolvió: una moneda nueva puede listarse en CoinGecko en
// cualquier momento, y el costo de revisar de nuevo es bajo (es la misma
// búsqueda que ya se hacía antes de tener caché, solo que ahora con un
// límite de frecuencia en vez de en cada refresh).
const COIN_ID_NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000; // 1 día

// El caché de símbolo → id de CoinGecko vive en IndexedDB (ver
// `getCoinIdCache`/`saveCoinIdCache` en db.js) en vez de localStorage: así
// queda sujeto a las mismas garantías de persistencia y de backup/restore
// que el resto de los datos de la app, en vez de ser un cabo suelto aparte.
// Si IndexedDB no está disponible por algún motivo, se sigue funcionando
// sin caché (se resuelve el id de nuevo en cada refresh) en vez de romper.
//
// Guarda tanto resultados positivos (`id: "bitcoin"`) como negativos
// (`id: null`, cuando la búsqueda no encontró ninguna moneda con ese
// símbolo) — cada uno con su propio tiempo de vida, para no volver a
// pedirle a CoinGecko algo que hace poco ya dijo que no existe.
const loadCoinIdCache = async () => {
  try {
    const parsed = await getCoinIdCache();
    const now = Date.now();
    const fresh = {};
    Object.entries(parsed).forEach(([symbol, entry]) => {
      if (!entry) return;
      const ttl = entry.id === null ? COIN_ID_NOT_FOUND_TTL_MS : COIN_ID_CACHE_TTL_MS;
      if (now - entry.timestamp < ttl) {
        fresh[symbol] = entry;
      }
    });
    return fresh;
  } catch {
    return {};
  }
};

const saveCoinIdCache = async (cache) => {
  try {
    await persistCoinIdCache(cache);
  } catch {
    // IndexedDB no disponible: seguimos sin caché persistente
  }
};

// Resuelve un símbolo (BTC, ETH...) al id de CoinGecko de la moneda más
// relevante que use ese ticker. CoinGecko reutiliza símbolos entre miles de
// monedas (muchas inactivas o de capitalización ínfima); usamos el buscador
// oficial, que devuelve resultados ordenados por relevancia/capitalización
// de mercado, y nos quedamos con el de menor "market_cap_rank" (la moneda
// más grande y conocida con ese ticker), en vez de la primera que aparezca
// en un listado sin ordenar.
const resolveCoinId = async (symbol, cache, apiKey) => {
  const key = symbol.toLowerCase();
  // `cache[key].id` puede ser `null` (resultado negativo cacheado): no es
  // lo mismo que "no está en caché", así que se chequea la presencia de la
  // entrada, no la verdad del id.
  if (key in cache) return cache[key].id;

  const keyParam = apiKey ? `&x_cg_demo_api_key=${encodeURIComponent(apiKey)}` : "";
  const url = `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}${keyParam}`;
  const proxyUrl = `/api/coingecko/api/v3/search?query=${encodeURIComponent(symbol)}${keyParam}`;
  const data = await withRateLimitRetry(() => httpGetJson(url, proxyUrl));

  const matches = (data?.coins || []).filter(
    (coin) => coin.symbol?.toLowerCase() === key
  );
  if (matches.length === 0) {
    cache[key] = { id: null, timestamp: Date.now() };
    return null;
  }

  matches.sort(
    (a, b) => (a.market_cap_rank ?? Infinity) - (b.market_cap_rank ?? Infinity)
  );

  const id = matches[0].id;
  cache[key] = { id, timestamp: Date.now() };
  return id;
};

const fetchCryptoPrices = async (symbols, apiKey) => {
  if (!symbols || symbols.length === 0) return { data: {}, ok: true };

  try {
    const cache = await loadCoinIdCache();
    const idsBySymbol = {};

    await Promise.all(
      symbols.map(async (symbol) => {
        try {
          const id = await resolveCoinId(symbol, cache, apiKey);
          if (id) idsBySymbol[symbol] = id;
        } catch {
          // Si falla la búsqueda de un símbolo puntual, seguimos con el resto
        }
      })
    );

    await saveCoinIdCache(cache);

    const ids = Object.values(idsBySymbol);
    if (ids.length === 0) return { data: {}, ok: symbols.length === 0 };

    const keyParam = apiKey ? `&x_cg_demo_api_key=${encodeURIComponent(apiKey)}` : "";
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(
      ","
    )}&vs_currencies=usd&include_24hr_change=true${keyParam}`;
    const proxyUrl = `/api/coingecko/api/v3/simple/price?ids=${ids.join(
      ","
    )}&vs_currencies=usd&include_24hr_change=true${keyParam}`;

    const data = await withRateLimitRetry(() => httpGetJson(url, proxyUrl));

    const result = {};
    Object.entries(idsBySymbol).forEach(([symbol, id]) => {
      const priceData = data[id];
      if (!priceData) return;
      result[symbol] = {
        name: symbol,
        currentPrice: priceData.usd,
        change24h: null,
        changePercent24h: priceData.usd_24h_change ?? null,
      };
    });

    // Si pedimos precios de símbolos válidos y no conseguimos ninguno,
    // lo tratamos como fallo para avisar al usuario en vez de mostrar
    // silenciosamente datos vacíos.
    const ok = Object.keys(result).length > 0;
    return { data: result, ok };
  } catch (error) {
    console.warn("Error al obtener precios de criptomonedas:", error);
    return { data: {}, ok: false, error: error.message };
  }
};

// ─────────────────────────────────────────────
// Acciones — Stooq como proveedor principal, Yahoo Finance como respaldo
// ─────────────────────────────────────────────
// Stooq no es una API oficial (no tiene SLA ni contrato de estabilidad de
// formato), así que un cambio de su lado o una caída puntual no debería
// dejar a la app sin ningún precio de acciones. Yahoo Finance (endpoint
// público de "chart", sin autenticación) se usa solo como respaldo, para
// los símbolos que Stooq no pudo resolver — o para todos, si Stooq falló
// por completo.
const parseStooqCsv = (csvText) => {
  const lines = csvText.trim().split("\n").filter(Boolean);
  if (lines.length < 2) return {};

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = {
    symbol: header.indexOf("symbol"),
    open: header.indexOf("open"),
    close: header.indexOf("close"),
  };

  const result = {};
  lines.slice(1).forEach((line) => {
    const cols = line.split(",");
    const rawSymbol = cols[idx.symbol];
    const open = parseFloat(cols[idx.open]);
    const close = parseFloat(cols[idx.close]);
    if (!rawSymbol || isNaN(close)) return;

    // Stooq devuelve el ticker como "aapl.us"
    const symbol = rawSymbol.split(".")[0].toUpperCase();
    const change24h = !isNaN(open) ? close - open : null;
    const changePercent24h =
      !isNaN(open) && open !== 0 ? (change24h / open) * 100 : null;

    result[symbol] = {
      name: symbol,
      currentPrice: close,
      change24h,
      changePercent24h,
    };
  });

  return result;
};

const fetchStockPricesFromStooq = async (symbols) => {
  // Asumimos mercado de EE. UU. por defecto si el símbolo no trae sufijo.
  const stooqSymbols = symbols
    .map((s) => (s.includes(".") ? s.toLowerCase() : `${s.toLowerCase()}.us`))
    .join(",");

  const url = `https://stooq.com/q/l/?s=${stooqSymbols}&f=sd2t2ohlc&h&e=csv`;
  const proxyUrl = `/api/stooq/q/l/?s=${stooqSymbols}&f=sd2t2ohlc&h&e=csv`;

  const csvText = await httpGetText(url, proxyUrl);
  return parseStooqCsv(csvText);
};

// El endpoint de "chart" de Yahoo Finance solo acepta un símbolo a la vez,
// así que se piden todos en paralelo; si uno falla, no tira abajo al resto.
//
// Devuelve, además de los precios resueltos, qué símbolos quedaron
// "confirmados como ausentes": Yahoo respondió, pero sin precio válido
// para ese símbolo (típicamente un 200 OK con `chart.error`, no un error
// HTTP). Eso es información real sobre el símbolo. Un símbolo cuya request
// directamente tiró una excepción (sin red, timeout, etc.) NO se agrega
// ahí — no sabemos nada sobre si existe o no, así que no corresponde
// cachearlo como "no encontrado".
const fetchStockPricesFromYahoo = async (symbols) => {
  const data = {};
  const confirmedMissing = new Set();

  await Promise.all(
    symbols.map(async (rawSymbol) => {
      const symbol = rawSymbol.split(".")[0].toUpperCase();
      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`;
        const proxyUrl = `/api/yahoo/v8/finance/chart/${encodeURIComponent(symbol)}`;
        const responseData = await httpGetJson(url, proxyUrl);
        const meta = responseData?.chart?.result?.[0]?.meta;

        if (!meta || typeof meta.regularMarketPrice !== "number") {
          confirmedMissing.add(symbol);
          return;
        }

        const currentPrice = meta.regularMarketPrice;
        const previousClose = meta.chartPreviousClose ?? meta.previousClose ?? null;
        const change24h = previousClose != null ? currentPrice - previousClose : null;
        const changePercent24h =
          previousClose ? (change24h / previousClose) * 100 : null;

        data[symbol] = { name: symbol, currentPrice, change24h, changePercent24h };
      } catch {
        // Falló la request en sí: no se sabe si el símbolo existe, así que
        // no se marca ni como resuelto ni como "confirmado ausente". Se
        // reintenta en el próximo ciclo, sin más.
      }
    })
  );

  return { data, confirmedMissing };
};

const STOCK_NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000; // 1 día

// Mismo motivo que el caché negativo de CoinGecko: evitar pedirle a Stooq
// y a Yahoo, cada 5 minutos, el precio de un ticker que ya sabemos — con
// confianza reciente — que ninguno de los dos tiene. Vive en IndexedDB
// (ver `getStockResolutionCache`/`saveStockResolutionCache` en db.js).
const loadStockNotFoundCache = async () => {
  try {
    const parsed = await getStockResolutionCache();
    const now = Date.now();
    const fresh = {};
    Object.entries(parsed).forEach(([symbol, timestamp]) => {
      if (typeof timestamp === "number" && now - timestamp < STOCK_NOT_FOUND_TTL_MS) {
        fresh[symbol] = timestamp;
      }
    });
    return fresh;
  } catch {
    return {};
  }
};

const saveStockNotFoundCache = async (cache) => {
  try {
    await persistStockResolutionCache(cache);
  } catch {
    // IndexedDB no disponible: seguimos sin caché persistente
  }
};

const fetchStockPrices = async (symbols) => {
  if (!symbols || symbols.length === 0) return { data: {}, ok: true };

  const notFoundCache = await loadStockNotFoundCache();

  // Símbolos que ya sabemos, con confianza reciente (menos de 24hs), que
  // ningún proveedor tiene — nos salteamos pedirlos de nuevo. El resto del
  // portafolio sigue viendo su último precio conocido igual que siempre
  // (ver el fallback en portfolioMetrics.js); esto solo evita el request
  // de red inútil, no cambia el comportamiento visible.
  const toFetch = symbols.filter((symbol) => !(symbol.toUpperCase() in notFoundCache));

  let data = {};
  let stooqSucceeded = false;
  let stooqConfirmedMissing = [];

  if (toFetch.length > 0) {
    try {
      data = await fetchStockPricesFromStooq(toFetch);
      stooqSucceeded = true;
      // Stooq respondió 200 OK con el CSV: cualquier símbolo pedido que no
      // aparezca en el resultado es una confirmación real de que Stooq no
      // lo tiene, no una falla de red.
      stooqConfirmedMissing = toFetch.filter((symbol) => !data[symbol.toUpperCase()]);
    } catch (error) {
      console.warn(
        "Error al obtener precios de acciones de Stooq. Se prueba el proveedor de respaldo.",
        error
      );
    }
  }

  // Si Stooq falló por completo (excepción, no "símbolo ausente"), no hay
  // forma de saber qué pidió o no, así que se prueban todos en Yahoo.
  const missing = stooqSucceeded ? stooqConfirmedMissing : toFetch;

  let yahooConfirmedMissing = new Set();
  if (missing.length > 0) {
    try {
      const fallbackResult = await fetchStockPricesFromYahoo(missing);
      data = { ...data, ...fallbackResult.data };
      yahooConfirmedMissing = fallbackResult.confirmedMissing;
    } catch (error) {
      console.warn(
        "Error al obtener precios de acciones del proveedor de respaldo (Yahoo Finance):",
        error
      );
    }
  }

  // Solo se cachea un símbolo como "no encontrado" cuando AMBOS
  // proveedores lo confirmaron explícitamente en este mismo ciclo. No
  // alcanza con que uno haya fallado por un problema de red — ahí
  // simplemente no sabemos nada real sobre el símbolo, y cachear en ese
  // caso podría terminar bloqueando un ticker válido (ej. AAPL) solo
  // porque hubo un corte de conexión momentáneo.
  // Se persiste siempre (no solo cuando hay cambios "importantes"): el
  // propio `loadStockNotFoundCache` ya filtró las entradas vencidas de
  // `notFoundCache` al cargarlo, y si no se vuelve a guardar acá, esas
  // entradas vencidas quedan en IndexedDB para siempre (siempre se
  // ignorarían en memoria, pero nunca se borrarían del disco). Guardar
  // sin condición mantiene el documento prolijo, igual que ya hace el
  // caché de ids de CoinGecko más arriba.
  stooqConfirmedMissing.forEach((symbol) => {
    const upper = symbol.toUpperCase();
    if (stooqSucceeded && yahooConfirmedMissing.has(upper)) {
      notFoundCache[upper] = Date.now();
    }
  });

  toFetch.forEach((symbol) => {
    const upper = symbol.toUpperCase();
    if (data[upper] && upper in notFoundCache) {
      delete notFoundCache[upper];
    }
  });

  await saveStockNotFoundCache(notFoundCache);

  // Si pedimos precios y no conseguimos ninguno entre ambos proveedores,
  // se trata como fallo para avisar al usuario en vez de mostrar
  // silenciosamente datos vacíos.
  const ok = Object.keys(data).length > 0;
  return { data, ok };
};

// ─────────────────────────────────────────────
// Punto de entrada usado por el contexto del portafolio
// ─────────────────────────────────────────────
// IMPORTANTE: los precios se devuelven siempre en USD (la moneda nativa de
// las APIs de origen), igual que los precios que el usuario tipea al cargar
// una transacción. La conversión a la moneda elegida por el usuario se hace
// en un único lugar (el hook useCurrency) al momento de mostrarlos, nunca
// acá — así se evita convertir dos veces el mismo valor.
//
// `coinGeckoApiKey` es opcional: si el usuario cargó su propia clave (Demo
// API Key gratuita de CoinGecko) en Configuración, se usa para tener un
// límite de requests más alto que el del plan público sin clave. Nunca se
// envía a ningún otro destino más que a CoinGecko.
export const fetchMarketPrices = async (
  symbols = { stocks: [], cryptocurrencies: [] },
  { coinGeckoApiKey } = {}
) => {
  const [cryptoResult, stockResult] = await Promise.all([
    fetchCryptoPrices(symbols.cryptocurrencies, coinGeckoApiKey),
    fetchStockPrices(symbols.stocks),
  ]);

  return {
    cryptocurrencies: cryptoResult.data,
    stocks: stockResult.data,
    meta: {
      timestamp: new Date().toISOString(),
      cryptoOk: cryptoResult.ok,
      stocksOk: stockResult.ok,
    },
  };
};
