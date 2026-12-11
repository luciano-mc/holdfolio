export const formatDate = (dateInput) => {
  const date = new Date(dateInput);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0'); // Los meses van de 0 a 11
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

export const getLocalDateTimeString = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset(); // en minutos
  const localDate = new Date(now.getTime() - offset * 60000);
  return localDate.toISOString().slice(0, 16); // "YYYY-MM-DDTHH:mm"
};

const getLocaleFromCurrency = (currencyCode) => {
  const map = {
    USD: "en-US",
    EUR: "de-DE",
    GBP: "en-GB",
    JPY: "ja-JP",
    MXN: "es-MX",
    ARS: "es-AR",
  };

  return map[currencyCode] || "en-US"; // fallback
};

export const formatCurrency = (amount, currency = "USD") => {
  const locale = getLocaleFromCurrency(currency);

  if (isNaN(amount) || amount == null) {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(0);
  }

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
};

// Devuelve los símbolos únicos presentes en las transacciones, agrupados por tipo de activo
export const getUniqueSymbols = (transactions = []) => {
  const stocks = new Set();
  const cryptocurrencies = new Set();

  transactions.forEach((tx) => {
    if (!tx?.symbol) return;
    if (tx.assetType === "stock") stocks.add(tx.symbol);
    if (tx.assetType === "cryptocurrency") cryptocurrencies.add(tx.symbol);
  });

  return {
    stocks: Array.from(stocks),
    cryptocurrencies: Array.from(cryptocurrencies),
  };
};

// Formatea una fecha ISO como tiempo relativo corto ("2 min", "3 h", "1 d")
export const formatRelativeTimeShort = (isoString) => {
  if (!isoString) return "";
  const diffMs = Date.now() - new Date(isoString).getTime();
  if (diffMs < 0 || isNaN(diffMs)) return "";

  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return "unos segundos";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} h`;

  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} d`;
};

// Formatea una fecha ISO como fecha y hora legible ("20/08/2026, 14:32")
export const formatDateTime = (isoString) => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString();
};

