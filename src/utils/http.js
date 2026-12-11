// src/utils/http.js
// Capa de red compartida: en la app empaquetada con Electron, las peticiones
// se hacen desde el proceso principal (sin restricciones de CORS y sin exponer
// Node al renderer). En modo navegador (vite dev / preview) se hace fetch directo.

export const isElectron =
  typeof window !== "undefined" && !!window.electronAPI;

export const httpGetJson = async (url, devProxyUrl) => {
  if (isElectron) {
    const result = await window.electronAPI.httpGetJson(url);
    if (!result.ok) throw new Error(result.error);
    return result.data;
  }

  const response = await fetch(devProxyUrl || url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

export const httpGetText = async (url, devProxyUrl) => {
  if (isElectron) {
    const result = await window.electronAPI.httpGetText(url);
    if (!result.ok) throw new Error(result.error);
    return result.data;
  }

  const response = await fetch(devProxyUrl || url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
};

// ─────────────────────────────────────────────
// Reintentos con backoff para APIs externas con rate limit estricto
// ─────────────────────────────────────────────
// Tanto el error del `fetch` directo (dev) como el que arma el main
// process de Electron (ver electron/main.cjs, `http-get-json`/`http-get-text`)
// terminan como un Error cuyo mensaje es literalmente "HTTP 429", así que
// alcanza con inspeccionar el mensaje para detectar un rate limit sin
// necesitar tocar la forma del error en ninguno de los dos caminos.
const isRateLimitError = (error) => /\bHTTP 429\b/.test(error?.message || "");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reintenta una llamada de red con backoff exponencial + jitter, pensado
 * para APIs externas con límites de tasa estrictos (ej. el plan gratuito
 * de CoinGecko). Solo reintenta ante un 429 explícito: cualquier otro
 * error (host no permitido, 404, JSON inválido, sin conexión) se relanza
 * de inmediato porque reintentar no lo va a resolver, y solo demoraría
 * innecesariamente el feedback al usuario.
 *
 * @param {() => Promise<T>} fn - la llamada de red a intentar.
 * @param {{retries?: number, baseDelayMs?: number}} options
 */
export const withRateLimitRetry = async (
  fn,
  { retries = 3, baseDelayMs = 1000 } = {}
) => {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isRateLimitError(error) || attempt === retries) throw error;

      const jitter = Math.random() * 250;
      const delay = baseDelayMs * 2 ** attempt + jitter;
      await sleep(delay);
    }
  }

  // Inalcanzable (el loop siempre retorna o lanza), pero deja el flujo de
  // control explícito para quien lea la función.
  throw lastError;
};
