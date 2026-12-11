import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  SET_PORTFOLIO,
  UPDATE_SETTINGS,
  ADD_TRANSACTION,
  DELETE_TRANSACTION,
  DELETE_ASSET,
  SET_MARKET_PRICES,
  RESET_PORTFOLIO,
  SET_MANUAL_PRICE,
  DELETE_MANUAL_PRICE,
  portfolioReducer,
} from "./portfolioReducer.js";
import { fetchMarketPrices } from "../api/api.js";
import { getThemeColors, applyThemeColors } from "../styles/theme.js";
import { getPortfolioData, savePortfolioData } from "../utils/db.js";
import { DEFAULT_SETTINGS, EMPTY_TRANSACTIONS } from "../utils/defaults.js";
import { getUniqueSymbols } from "../utils/functions.js";
import { exportBackup, importBackup } from "../utils/backup.js";
import {
  buildAssetsFromTransactions,
  generatePortfolioSummary,
  isValidTransaction,
} from "./portfolioMetrics.js";
import { useToast } from "../components/Toast/ToastContext.jsx";
import i18n from "../i18n";

const PortfolioContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const usePortfolio = () => useContext(PortfolioContext);

// Intervalo de refresco de precios por defecto (minutos), usado si el
// usuario no eligió uno propio en Configuración. Exportado para que
// Settings.jsx pueda mostrarlo como opción sin duplicar el número.
export const DEFAULT_PRICE_REFRESH_MINUTES = 5;

// Reconstruye el objeto completo de portfolioData (activos + resumen) a
// partir de transacciones y settings crudos. Se usa tanto en la carga
// inicial desde IndexedDB como al restaurar una copia de seguridad
// importada, para no duplicar esta lógica en dos lugares.
const buildFullPortfolioData = (transactions, settings) => {
  const marketPrices = settings.marketPrices || { stocks: {}, cryptocurrencies: {} };
  const manualPrices = settings.manualPrices || {};

  const assets = {
    stocks: buildAssetsFromTransactions(transactions, "stock", marketPrices, manualPrices),
    cryptocurrencies: buildAssetsFromTransactions(
      transactions,
      "cryptocurrency",
      marketPrices,
      manualPrices
    ),
  };

  return {
    transactions,
    assets,
    portfolioSummary: generatePortfolioSummary(assets),
    settings,
  };
};

export const PortfolioProvider = ({ children }) => {
  const [portfolioData, dispatch] = useReducer(portfolioReducer, null);
  const [isOpen, setIsModalOpen] = useState(false);
  const [pricesLoading, setPricesLoading] = useState(false);
  const { showToast } = useToast();
  // Trackea si la última actualización de precios fue exitosa, para avisar
  // una sola vez cuando pasa de "ok" a "con errores" (evita spamear al
  // usuario en cada reintento fallido cada 5 minutos).
  const wasPriceFetchOkRef = useRef(true);

  const openAssetModal = () => setIsModalOpen(true);
  const closeAssetModal = () => setIsModalOpen(false);

  const themeColors = portfolioData
    ? getThemeColors(portfolioData.settings.theme, portfolioData.settings.customColors)
    : getThemeColors(DEFAULT_SETTINGS.theme, DEFAULT_SETTINGS.customColors);

  // 🧩 Carga inicial: instantánea, usando lo que haya en IndexedDB (100% local)
  useEffect(() => {
    const loadPortfolio = async () => {
      const storedData = await getPortfolioData();
      const settings = { ...DEFAULT_SETTINGS, ...(storedData?.settings || {}) };
      const transactions = storedData?.transactions || EMPTY_TRANSACTIONS;

      dispatch({
        type: SET_PORTFOLIO,
        payload: buildFullPortfolioData(transactions, settings),
      });
    };

    loadPortfolio();
  }, []);

  // 🧠 Efectos de UI derivados de settings (idioma y tema). Estos SÍ deben
  // depender solo de estas claves puntuales: no tiene sentido re-aplicar
  // idioma/tema en cada cambio de transacciones o precios.
  useEffect(() => {
    if (!portfolioData || !portfolioData.settings) return;

    const { language, theme, customColors } = portfolioData.settings;

    i18n.changeLanguage(language);
    applyThemeColors(getThemeColors(theme, customColors));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    portfolioData?.settings?.language,
    portfolioData?.settings?.theme,
    portfolioData?.settings?.customColors,
  ]);

  // 💾 Persistencia local: se dispara ante CUALQUIER cambio de portfolioData
  // (transacciones, precios de mercado, settings), no solo idioma/tema/colores.
  // BUG CORREGIDO: antes este guardado dependía únicamente de
  // settings.language/theme/customColors, por lo que agregar o eliminar
  // transacciones NUNCA se persistía en IndexedDB salvo que además se
  // tocaran esas claves. Ahora se guarda ante cualquier cambio real de
  // estado, con un pequeño debounce para no escribir en cada refresco de
  // precios en segundo plano.
  const isFirstRenderRef = useRef(true);
  useEffect(() => {
    if (!portfolioData) return;

    // Evita reescribir en IndexedDB exactamente lo que acabamos de leer de
    // ahí en la carga inicial.
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    const timeoutId = setTimeout(() => {
      savePortfolioData(portfolioData).catch((error) => {
        console.error("Error al guardar el portafolio localmente:", error);
        showToast(i18n.t("errors.persistenceFailed"), "error", 6000);
      });
    }, 300);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolioData]);

  // 💹 Refresco de precios de mercado en segundo plano: cada vez que cambian
  // los activos en cartera, y periódicamente mientras la app está abierta.
  // Los precios siempre se piden y guardan en USD (moneda nativa de las
  // APIs de origen); la conversión a la moneda elegida por el usuario pasa
  // una sola vez, al mostrarlos (ver useCurrency), por lo que un cambio de
  // moneda mostrada no necesita volver a pedir nada por red.
  //
  // La lógica de "pedir precios y actualizar estado" vive en una función
  // separada (performPriceRefresh) para poder reutilizarla tanto acá
  // (automático) como en un botón de "actualizar ahora" manual en
  // Configuración, sin duplicar la llamada a la API ni el dispatch.
  const performPriceRefresh = async (transactions) => {
    const symbols = getUniqueSymbols(transactions);
    if (symbols.stocks.length === 0 && symbols.cryptocurrencies.length === 0) {
      return { ok: true, skipped: true };
    }
    setPricesLoading(true);
    const marketPrices = await fetchMarketPrices(symbols, {
      coinGeckoApiKey: portfolioData?.settings?.coinGeckoApiKey,
    });
    dispatch({ type: SET_MARKET_PRICES, payload: marketPrices });
    setPricesLoading(false);

    const cryptoFailed = symbols.cryptocurrencies.length > 0 && !marketPrices.meta.cryptoOk;
    const stocksFailed = symbols.stocks.length > 0 && !marketPrices.meta.stocksOk;
    return { ok: !cryptoFailed && !stocksFailed, cryptoFailed, stocksFailed };
  };

  useEffect(() => {
    if (!portfolioData) return;
    let cancelled = false;
    let intervalId = null;

    const runAutoRefresh = async () => {
      const result = await performPriceRefresh(portfolioData.transactions);
      if (cancelled || result.skipped) return;

      if (!result.ok && wasPriceFetchOkRef.current) {
        const failedParts = [
          result.cryptoFailed ? "criptomonedas" : null,
          result.stocksFailed ? "acciones" : null,
        ].filter(Boolean);
        showToast(
          `No se pudieron actualizar los precios de ${failedParts.join(
            " y "
          )}. Se están mostrando los últimos valores guardados.`,
          "warning",
          6000
        );
      }
      wasPriceFetchOkRef.current = result.ok;
    };

    // Debounce: si el usuario carga varias transacciones seguidas (cada una
    // dispara este efecto por el cambio de referencia en `transactions`),
    // esperamos a que se asiente antes de pegarle a las APIs externas. Esto
    // evita ráfagas de requests que podrían chocar con el rate limit del
    // plan gratuito de CoinGecko.
    const PRICE_REFRESH_DEBOUNCE_MS = 800;
    const intervalMinutes =
      portfolioData.settings?.priceRefreshIntervalMinutes || DEFAULT_PRICE_REFRESH_MINUTES;
    const debounceId = setTimeout(() => {
      runAutoRefresh();
      intervalId = setInterval(runAutoRefresh, intervalMinutes * 60 * 1000);
    }, PRICE_REFRESH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(debounceId);
      if (intervalId) clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolioData?.transactions]);

  if (!portfolioData) return null;

  // 🧩 Acciones expuestas
  const updateSettings = (settingsUpdate) => {
    dispatch({ type: UPDATE_SETTINGS, payload: settingsUpdate });
  };

  const processTransaction = (transaction) => {
    // El formulario ya valida esto mismo (con el mismo `getHeldAmount`) para
    // dar feedback inmediato al tipear, pero acá es donde se hace cumplir
    // de verdad: cualquier transacción que llegue a este punto por otro
    // camino (una futura importación parcial, un script, etc.) pasa por la
    // misma regla de dominio antes de tocar el estado.
    if (!isValidTransaction(transaction, portfolioData.transactions)) {
      console.error("Transacción inválida.");
      showToast(i18n.t("errors.invalidTransaction"), "error");
      return;
    }
    dispatch({ type: ADD_TRANSACTION, payload: transaction });
  };

  const deleteTransaction = (transactionId) => {
    dispatch({ type: DELETE_TRANSACTION, payload: transactionId });
  };

  const deleteAsset = (symbol) => {
    dispatch({ type: DELETE_ASSET, payload: symbol });
  };

  // 💲 Precio manual: para activos sin cotización automática (ticker sin
  // cobertura de ninguna API, o directamente inventado). Es un respaldo,
  // no una fuente "de verdad" — si el símbolo consigue precio en vivo más
  // adelante, ese gana sin que haga falta borrar el manual (ver
  // PRICE_SOURCE en portfolioMetrics.js).
  const setManualPrice = (symbol, price) => {
    const numericPrice = Number(price);
    if (!symbol || !Number.isFinite(numericPrice) || numericPrice <= 0) {
      showToast(i18n.t("assets.manualPrice.invalid"), "error");
      return false;
    }
    dispatch({ type: SET_MANUAL_PRICE, payload: { symbol, price: numericPrice } });
    showToast(i18n.t("assets.manualPrice.saved"), "success");
    return true;
  };

  const clearManualPrice = (symbol) => {
    dispatch({ type: DELETE_MANUAL_PRICE, payload: symbol });
  };

  // ⚠️ Borra TODO el historial de transacciones (irreversible). La
  // confirmación fuerte ("escribí BORRAR") vive en la UI (Settings); esta
  // función asume que ya se confirmó.
  const deleteAllData = () => {
    dispatch({ type: RESET_PORTFOLIO });
    showToast(i18n.t("settings.dangerZone.deleteSuccess"), "success");
  };

  // 🔄 Actualiza los precios de mercado ahora mismo, a pedido del usuario
  // (botón "Actualizar ahora" en Configuración), reusando la misma lógica
  // que el refresco automático en segundo plano.
  const refreshPricesNow = async () => {
    const result = await performPriceRefresh(portfolioData.transactions);
    if (result.skipped) {
      showToast(i18n.t("settings.marketData.noAssetsToRefresh"), "info");
      return;
    }
    if (result.ok) {
      showToast(i18n.t("settings.marketData.refreshSuccess"), "success");
    } else {
      const failedParts = [
        result.cryptoFailed ? "criptomonedas" : null,
        result.stocksFailed ? "acciones" : null,
      ].filter(Boolean);
      showToast(
        `No se pudieron actualizar los precios de ${failedParts.join(" y ")}.`,
        "warning",
        6000
      );
    }
  };

  // 💾 Backup: exportar el estado actual a un archivo JSON local.
  const exportPortfolio = async () => {
    try {
      const result = await exportBackup(portfolioData);
      if (result.cancelled) return;
      showToast(i18n.t("backup.exportSuccess"), "success");
    } catch (error) {
      console.error("Error al exportar el portafolio:", error);
      showToast(i18n.t("backup.exportError"), "error", 6000);
    }
  };

  // 💾 Backup: importar un archivo JSON y REEMPLAZAR por completo las
  // transacciones y settings actuales. La confirmación de "¿estás seguro?"
  // vive en la UI (Settings), no acá: esta función asume que ya se
  // confirmó y ejecuta el reemplazo.
  const importPortfolio = async () => {
    try {
      const result = await importBackup();
      if (result.cancelled) return { ok: false, cancelled: true };

      const { transactions, settings } = result.payload;
      const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };

      dispatch({
        type: SET_PORTFOLIO,
        payload: buildFullPortfolioData(transactions, mergedSettings),
      });

      showToast(i18n.t("backup.importSuccess"), "success");
      return { ok: true };
    } catch (error) {
      console.error("Error al importar el portafolio:", error);
      showToast(i18n.t("backup.importError"), "error", 6000);
      return { ok: false, error };
    }
  };

  return (
    <PortfolioContext.Provider
      value={{
        portfolioData,
        updateSettings,
        processTransaction,
        deleteTransaction,
        deleteAsset,
        setManualPrice,
        clearManualPrice,
        deleteAllData,
        refreshPricesNow,
        exportPortfolio,
        importPortfolio,
        isOpen,
        openAssetModal,
        closeAssetModal,
        pricesLoading,
        colors: themeColors,
      }}
    >
      {children}
    </PortfolioContext.Provider>
  );
};
