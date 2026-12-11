import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mockeamos la capa HTTP compartida para no hacer requests de verdad y
// poder inspeccionar exactamente qué URL se pidió.
vi.mock("../utils/http.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    httpGetJson: vi.fn(),
    httpGetText: vi.fn(),
  };
});

// Mockeamos la persistencia de ambos cachés (ids de CoinGecko y símbolos
// de acciones sin cotización) con dos Maps en memoria independientes, ya
// que IndexedDB no existe en el entorno de test de Node.
vi.mock("../utils/db.js", () => {
  let coinIdStore = {};
  let stockResolutionStore = {};
  return {
    getCoinIdCache: vi.fn(async () => coinIdStore),
    saveCoinIdCache: vi.fn(async (entries) => {
      coinIdStore = entries;
    }),
    getStockResolutionCache: vi.fn(async () => stockResolutionStore),
    saveStockResolutionCache: vi.fn(async (entries) => {
      stockResolutionStore = entries;
    }),
    __resetStore: () => {
      coinIdStore = {};
      stockResolutionStore = {};
    },
  };
});

import { httpGetJson, httpGetText } from "../utils/http.js";
import {
  getCoinIdCache,
  saveCoinIdCache,
  saveStockResolutionCache,
  __resetStore,
} from "../utils/db.js";
import { fetchMarketPrices } from "./api.js";

describe("fetchMarketPrices — clave de API de CoinGecko", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetStore();
    // Resolución de símbolo -> id de CoinGecko
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) {
        return Promise.resolve({
          coins: [{ id: "bitcoin", symbol: "btc", market_cap_rank: 1 }],
        });
      }
      if (url.includes("/simple/price")) {
        return Promise.resolve({ bitcoin: { usd: 50000, usd_24h_change: 1.2 } });
      }
      return Promise.resolve({});
    });
    httpGetText.mockResolvedValue("Symbol,Date,Time,Open,High,Low,Close\n");
  });

  it("no agrega el parámetro de clave si el usuario no cargó una", async () => {
    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });

    const calledUrls = httpGetJson.mock.calls.map((call) => call[0]);
    expect(calledUrls.some((url) => url.includes("x_cg_demo_api_key"))).toBe(false);
  });

  it("agrega x_cg_demo_api_key a la búsqueda y al pedido de precio cuando hay clave", async () => {
    await fetchMarketPrices(
      { stocks: [], cryptocurrencies: ["BTC"] },
      { coinGeckoApiKey: "mi-clave-123" }
    );

    const calledUrls = httpGetJson.mock.calls.map((call) => call[0]);
    const searchUrl = calledUrls.find((url) => url.includes("/search"));
    const priceUrl = calledUrls.find((url) => url.includes("/simple/price"));

    expect(searchUrl).toContain("x_cg_demo_api_key=mi-clave-123");
    expect(priceUrl).toContain("x_cg_demo_api_key=mi-clave-123");
  });

  it("codifica correctamente una clave con caracteres especiales", async () => {
    await fetchMarketPrices(
      { stocks: [], cryptocurrencies: ["BTC"] },
      { coinGeckoApiKey: "clave con espacios&raras" }
    );

    const calledUrls = httpGetJson.mock.calls.map((call) => call[0]);
    const priceUrl = calledUrls.find((url) => url.includes("/simple/price"));
    expect(priceUrl).toContain(encodeURIComponent("clave con espacios&raras"));
  });

  it("nunca agrega la clave de CoinGecko a los pedidos de precios de acciones (Stooq)", async () => {
    await fetchMarketPrices(
      { stocks: ["AAPL"], cryptocurrencies: [] },
      { coinGeckoApiKey: "mi-clave-123" }
    );

    const calledUrls = httpGetText.mock.calls.map((call) => call[0]);
    expect(calledUrls.some((url) => url.includes("mi-clave-123"))).toBe(false);
  });
});

describe("fetchMarketPrices — caché de ids de CoinGecko en IndexedDB", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetStore();
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) {
        return Promise.resolve({
          coins: [{ id: "bitcoin", symbol: "btc", market_cap_rank: 1 }],
        });
      }
      if (url.includes("/simple/price")) {
        return Promise.resolve({ bitcoin: { usd: 50000, usd_24h_change: 1.2 } });
      }
      return Promise.resolve({});
    });
  });

  it("lee el caché existente de db.js antes de buscar el id por red", async () => {
    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });
    expect(getCoinIdCache).toHaveBeenCalledTimes(1);
  });

  it("persiste el id resuelto en db.js (no en localStorage)", async () => {
    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });

    expect(saveCoinIdCache).toHaveBeenCalledTimes(1);
    const [savedCache] = saveCoinIdCache.mock.calls[0];
    expect(savedCache.btc.id).toBe("bitcoin");
  });

  it("si ya hay un id en caché, no vuelve a llamar al buscador de CoinGecko", async () => {
    // Simulamos una segunda carga de la app con el caché ya poblado.
    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });
    vi.clearAllMocks();

    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });

    const searchCalls = httpGetJson.mock.calls.filter((call) => call[0].includes("/search"));
    expect(searchCalls).toHaveLength(0);
  });

  it("cachea como 'no encontrado' un símbolo sin coincidencias en la búsqueda", async () => {
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) return Promise.resolve({ coins: [] });
      return Promise.resolve({});
    });

    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["MONEDAFICTICIA"] });

    const [savedCache] = saveCoinIdCache.mock.calls.at(-1);
    expect(savedCache.monedaficticia).toEqual({ id: null, timestamp: expect.any(Number) });
  });

  it("no vuelve a buscar un símbolo cacheado como 'no encontrado' mientras el caché siga vigente", async () => {
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) return Promise.resolve({ coins: [] });
      return Promise.resolve({});
    });
    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["MONEDAFICTICIA"] });
    vi.clearAllMocks();
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) return Promise.resolve({ coins: [] });
      return Promise.resolve({});
    });

    await fetchMarketPrices({ stocks: [], cryptocurrencies: ["MONEDAFICTICIA"] });

    const searchCalls = httpGetJson.mock.calls.filter((call) => call[0].includes("/search"));
    expect(searchCalls).toHaveLength(0);
  });
});

describe("fetchMarketPrices — reintento con backoff ante rate limit (429)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetStore();
    vi.useFakeTimers();
  });

  it("reintenta la búsqueda de CoinGecko tras un 429 y termina resolviendo el precio", async () => {
    let searchAttempts = 0;
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) {
        searchAttempts += 1;
        if (searchAttempts === 1) return Promise.reject(new Error("HTTP 429"));
        return Promise.resolve({
          coins: [{ id: "bitcoin", symbol: "btc", market_cap_rank: 1 }],
        });
      }
      if (url.includes("/simple/price")) {
        return Promise.resolve({ bitcoin: { usd: 50000, usd_24h_change: 1.2 } });
      }
      return Promise.resolve({});
    });

    const resultPromise = fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });
    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(searchAttempts).toBe(2);
    expect(result.cryptocurrencies.BTC.currentPrice).toBe(50000);
    expect(result.meta.cryptoOk).toBe(true);
  });

  it("no reintenta ante un error que no sea 429 (ej. 404)", async () => {
    let searchAttempts = 0;
    httpGetJson.mockImplementation((url) => {
      if (url.includes("/search")) {
        searchAttempts += 1;
        return Promise.reject(new Error("HTTP 404"));
      }
      return Promise.resolve({});
    });

    const resultPromise = fetchMarketPrices({ stocks: [], cryptocurrencies: ["BTC"] });
    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(searchAttempts).toBe(1);
    expect(result.cryptocurrencies).toEqual({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });
});

describe("fetchMarketPrices — proveedor de respaldo para acciones (Yahoo Finance)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetStore();
  });

  it("usa Yahoo Finance solo para los símbolos que Stooq no pudo resolver", async () => {
    httpGetText.mockResolvedValue(
      "Symbol,Date,Time,Open,High,Low,Close\naapl.us,2024-01-01,00:00:00,180,182,179,181\n"
    );
    httpGetJson.mockImplementation((url) => {
      if (url.includes("query1.finance.yahoo.com") || url.includes("/api/yahoo")) {
        return Promise.resolve({
          chart: {
            result: [{ meta: { regularMarketPrice: 420, chartPreviousClose: 400 } }],
          },
        });
      }
      return Promise.resolve({});
    });

    const result = await fetchMarketPrices({ stocks: ["AAPL", "MSFT"], cryptocurrencies: [] });

    expect(result.stocks.AAPL.currentPrice).toBe(181);
    expect(result.stocks.MSFT.currentPrice).toBe(420);
    expect(result.meta.stocksOk).toBe(true);

    const yahooUrls = httpGetJson.mock.calls
      .map((call) => call[0])
      .filter((url) => url.includes("finance.yahoo.com"));
    expect(yahooUrls).toHaveLength(1);
    expect(yahooUrls[0]).toContain("MSFT");
  });

  it("si Stooq falla por completo, usa Yahoo Finance para todos los símbolos", async () => {
    httpGetText.mockRejectedValue(new Error("HTTP 500"));
    httpGetJson.mockImplementation((url) => {
      if (url.includes("finance.yahoo.com") || url.includes("/api/yahoo")) {
        return Promise.resolve({
          chart: {
            result: [{ meta: { regularMarketPrice: 181, chartPreviousClose: 179 } }],
          },
        });
      }
      return Promise.resolve({});
    });

    const result = await fetchMarketPrices({ stocks: ["AAPL"], cryptocurrencies: [] });

    expect(result.stocks.AAPL.currentPrice).toBe(181);
    expect(result.meta.stocksOk).toBe(true);
  });

  it("si ambos proveedores fallan, devuelve stocksOk en false sin romper", async () => {
    httpGetText.mockRejectedValue(new Error("HTTP 500"));
    httpGetJson.mockRejectedValue(new Error("HTTP 500"));

    const result = await fetchMarketPrices({ stocks: ["AAPL"], cryptocurrencies: [] });

    expect(result.stocks).toEqual({});
    expect(result.meta.stocksOk).toBe(false);
  });

  it("nunca agrega la clave de CoinGecko a los pedidos al proveedor de respaldo", async () => {
    httpGetText.mockRejectedValue(new Error("HTTP 500"));
    httpGetJson.mockResolvedValue({
      chart: { result: [{ meta: { regularMarketPrice: 181, chartPreviousClose: 179 } }] },
    });

    await fetchMarketPrices(
      { stocks: ["AAPL"], cryptocurrencies: [] },
      { coinGeckoApiKey: "mi-clave-123" }
    );

    const yahooUrls = httpGetJson.mock.calls
      .map((call) => call[0])
      .filter((url) => url.includes("finance.yahoo.com"));
    expect(yahooUrls.some((url) => url.includes("mi-clave-123"))).toBe(false);
  });
});

describe("fetchMarketPrices — caché negativo de acciones sin cotización", () => {
  const yahooNoData = () =>
    Promise.resolve({ chart: { result: null, error: { code: "Not Found" } } });

  beforeEach(() => {
    vi.clearAllMocks();
    __resetStore();
  });

  it("cachea un símbolo como 'no encontrado' solo cuando AMBOS proveedores lo confirman", async () => {
    // CSV de Stooq sin ninguna fila para el símbolo pedido (pero la
    // request en sí fue exitosa).
    httpGetText.mockResolvedValue("Symbol,Date,Time,Open,High,Low,Close\n");
    httpGetJson.mockImplementation(yahooNoData);

    await fetchMarketPrices({ stocks: ["ACCIONFICTICIA"], cryptocurrencies: [] });

    expect(saveStockResolutionCache).toHaveBeenCalledTimes(1);
    const [savedCache] = saveStockResolutionCache.mock.calls[0];
    expect(savedCache).toHaveProperty("ACCIONFICTICIA");
  });

  it("NO cachea nada si Stooq falló por completo (no es lo mismo fallo de red que símbolo ausente)", async () => {
    httpGetText.mockRejectedValue(new Error("HTTP 500"));
    httpGetJson.mockImplementation(yahooNoData); // Yahoo sí confirma que no lo tiene

    await fetchMarketPrices({ stocks: ["AAPL"], cryptocurrencies: [] });

    // El caché se persiste igual (para limpiar entradas vencidas, ver
    // comentario en api.js), pero su CONTENIDO no debe incluir AAPL: no
    // hay confirmación real de que el símbolo no exista, solo falló Stooq.
    const [savedCache] = saveStockResolutionCache.mock.calls.at(-1);
    expect(savedCache).not.toHaveProperty("AAPL");
  });

  it("no vuelve a pedir un símbolo ya cacheado como 'no encontrado' hace menos de 24hs", async () => {
    await saveStockResolutionCache({ ACCIONFICTICIA: Date.now() });
    httpGetText.mockResolvedValue("Symbol,Date,Time,Open,High,Low,Close\n");
    httpGetJson.mockImplementation(yahooNoData);

    await fetchMarketPrices({ stocks: ["ACCIONFICTICIA"], cryptocurrencies: [] });

    expect(httpGetText).not.toHaveBeenCalled();
    expect(httpGetJson).not.toHaveBeenCalled();
  });

  it("vuelve a intentar un símbolo cuyo caché negativo ya venció (más de 24hs)", async () => {
    const twoDaysAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
    await saveStockResolutionCache({ AAPL: twoDaysAgo });
    httpGetText.mockResolvedValue(
      "Symbol,Date,Time,Open,High,Low,Close\naapl.us,2024-01-01,00:00:00,180,182,179,181\n"
    );

    const result = await fetchMarketPrices({ stocks: ["AAPL"], cryptocurrencies: [] });

    expect(httpGetText).toHaveBeenCalledTimes(1);
    expect(result.stocks.AAPL.currentPrice).toBe(181);
  });

  it("saca del caché un símbolo que antes estaba marcado 'no encontrado' y ahora resolvió", async () => {
    const twoDaysAgo = Date.now() - 2 * 24 * 60 * 60 * 1000;
    await saveStockResolutionCache({ AAPL: twoDaysAgo });
    httpGetText.mockResolvedValue(
      "Symbol,Date,Time,Open,High,Low,Close\naapl.us,2024-01-01,00:00:00,180,182,179,181\n"
    );

    await fetchMarketPrices({ stocks: ["AAPL"], cryptocurrencies: [] });

    const [finalCache] = saveStockResolutionCache.mock.calls.at(-1);
    expect(finalCache).not.toHaveProperty("AAPL");
  });
});
