// hooks/useCurrency.js
import { useEffect, useState, useCallback } from "react";
import { usePortfolio } from "../context/PortfolioContext.jsx";
import { fetchExchangeRates, FALLBACK_EXCHANGE_RATES } from "../api/api.js";

export const useCurrency = () => {
  const { portfolioData } = usePortfolio();
  const currency = portfolioData?.settings?.currency || "USD";

  const [rates, setRates] = useState(FALLBACK_EXCHANGE_RATES);

  useEffect(() => {
    const loadRates = async () => {
      const latestRates = await fetchExchangeRates();
      setRates(latestRates);
    };

    loadRates();
  }, []);

  // Memoizados con useCallback: sin esto, cada componente que llama a
  // useCurrency() recibe una función `convert` nueva en cada render, lo
  // que rompe la memoización de cualquier useMemo/useCallback que la use
  // como dependencia (o fuerza a omitirla del array de deps, perdiendo la
  // garantía de "recalculá solo si esto realmente cambió").
  const convert = useCallback(
    (valueInUSD) => {
      const rate = rates[currency] || 1;
      return valueInUSD * rate;
    },
    [rates, currency]
  );

  // Inversa de convert(): toma un monto que el usuario tipeó en la moneda
  // actualmente seleccionada y lo normaliza a USD, que es la moneda interna
  // en la que se guardan todos los precios (igual que los precios de
  // mercado). Así, sin importar en qué moneda esté trabajando el usuario,
  // "10" siempre significa "10 en la moneda que tenía elegida al cargarlo".
  const convertToUSD = useCallback(
    (valueInCurrentCurrency) => {
      const rate = rates[currency] || 1;
      return rate ? valueInCurrentCurrency / rate : valueInCurrentCurrency;
    },
    [rates, currency]
  );

  return { convert, convertToUSD, currency };
};
