// Ordenamiento de la tabla de Activos.
//
// Los accessors trabajan sobre los valores "crudos" del activo (en USD,
// antes de convertir a la moneda de visualización): el orden relativo
// entre activos no cambia por la conversión (es un factor positivo común
// a todos), así que ordenar en USD da exactamente el mismo resultado que
// ordenar sobre lo convertido, sin recalcular nada.
export const SORT_ACCESSORS = {
  symbol: (a) => a.symbol,
  assetType: (a) => a.assetType,
  amount: (a) => a.amount,
  currentPrice: (a) => a.currentPrice,
  totalValue: (a) => a.amount * a.currentPrice,
  averagePurchasePrice: (a) => a.averagePurchasePrice,
  realizedGain: (a) => a.realizedGain,
  unrealizedGain: (a) => a.unrealizedGain,
  // Mismo cálculo que la columna "Rendimiento %" que se muestra en la
  // tabla (ganancia latente / capital invertido en lo que se sigue
  // teniendo), para que ordenar por esa columna siga el número visible.
  roi: (a) => {
    const invested = a.averagePurchasePrice * a.amount;
    return invested > 0 ? a.unrealizedGain / invested : 0;
  },
};

// Sin `key` (estado inicial) se respeta el orden natural de los activos.
export const sortAssets = (assets, { key, direction }) => {
  const accessor = key ? SORT_ACCESSORS[key] : null;
  if (!accessor) return assets;

  return [...assets].sort((a, b) => {
    const va = accessor(a);
    const vb = accessor(b);
    const diff = typeof va === "string" ? va.localeCompare(vb) : va - vb;
    return direction === "asc" ? diff : -diff;
  });
};

// Mismo patrón que la tabla de Transacciones: click en una columna nueva
// ordena descendente; click en la misma columna alterna asc/desc.
export const toggleSortConfig = (prev, key) =>
  prev.key === key
    ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
    : { key, direction: "desc" };
