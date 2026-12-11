import { useMemo, useRef, useState } from "react";
import { Plus, ShoppingCart, Wallet, Coins, Loader2, AlertTriangle } from "lucide-react";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { useCurrency } from "../../hooks/useCurrency.js";
import { getLocalDateTimeString } from "../../utils/functions.js";
import { fetchMarketPrices } from "../../api/api.js";
import assetSchema from "./assetSchema.js";
import "./AssetTableAddForm.css";

const AssetTableAddForm = ({ onCancel }) => {
  const { portfolioData, processTransaction } = usePortfolio();
  const { currency, convertToUSD } = useCurrency();

  // Validación del símbolo contra los proveedores de precio reales, al
  // perder el foco del campo (no en cada tecla: evita golpear la API de
  // CoinGecko/Stooq/Yahoo en cada letra tipeada). Es puramente informativa
  // — nunca bloquea el envío del formulario — porque un ticker real sin
  // cobertura de ningún proveedor sigue siendo un activo válido para
  // cargar (ver Tanda 2: precio manual). El objetivo es detectar acá, en
  // el momento, los dos casos reales: un typo (se nota al toque) o un
  // símbolo sin cobertura (se entra con la decisión ya tomada, en vez de
  // descubrirlo después en la tabla de Activos).
  const [symbolCheck, setSymbolCheck] = useState({ status: "idle", symbol: "" });
  const symbolCheckRequestId = useRef(0);

  const checkSymbolAvailability = async () => {
    const symbol = formData.symbol.trim().toUpperCase();
    if (!symbol) return;

    const requestId = ++symbolCheckRequestId.current;
    setSymbolCheck({ status: "checking", symbol });

    try {
      const query =
        formData.assetType === "cryptocurrency"
          ? { stocks: [], cryptocurrencies: [symbol] }
          : { stocks: [symbol], cryptocurrencies: [] };
      const result = await fetchMarketPrices(query, {
        coinGeckoApiKey: portfolioData?.settings?.coinGeckoApiKey,
      });

      // Si el símbolo o el tipo cambiaron mientras esperábamos la
      // respuesta, la descartamos: ya no corresponde a lo que hay
      // tipeado ahora.
      if (requestId !== symbolCheckRequestId.current) return;

      const found =
        formData.assetType === "cryptocurrency"
          ? Boolean(result.cryptocurrencies[symbol])
          : Boolean(result.stocks[symbol]);

      setSymbolCheck({ status: found ? "found" : "not-found", symbol });
    } catch {
      if (requestId !== symbolCheckRequestId.current) return;
      // Si falló la verificación en sí (sin conexión, etc.), no se
      // bloquea ni se asusta al usuario con un falso "no encontrado":
      // simplemente no se pudo chequear.
      setSymbolCheck({ status: "idle", symbol: "" });
    }
  };

  const [formData, setFormData] = useState({
    id: "",
    symbol: "",
    name: "",
    assetType: "cryptocurrency",
    type: "buy",
    amount: "",
    price: "",
    date: getLocalDateTimeString(),
  });

  const [errors, setErrors] = useState({});

  // Activos que realmente se tienen en cartera para el tipo seleccionado.
  // Se usan para poblar el selector de "Venta"/"Dividendo" y evitar
  // errores de tipeo o vender más cantidad de la que existe.
  const holdings = useMemo(() => {
    const list =
      formData.assetType === "stock"
        ? portfolioData?.assets?.stocks
        : portfolioData?.assets?.cryptocurrencies;
    return list || [];
  }, [portfolioData, formData.assetType]);

  const selectedHolding = holdings.find((a) => a.symbol === formData.symbol);

  const handleTypeChange = (type) => {
    setFormData((prev) => ({
      ...prev,
      type,
      // Al cambiar de tipo reiniciamos símbolo y nombre para evitar
      // mezclar un símbolo tipeado a mano con la lista de venta/dividendo.
      symbol: "",
      name: "",
    }));
    setErrors({});
    symbolCheckRequestId.current += 1;
    setSymbolCheck({ status: "idle", symbol: "" });
  };

  const handleAssetTypeChange = (e) => {
    setFormData((prev) => ({ ...prev, assetType: e.target.value, symbol: "", name: "" }));
    if (errors.assetType) setErrors((prev) => ({ ...prev, assetType: "" }));
    symbolCheckRequestId.current += 1;
    setSymbolCheck({ status: "idle", symbol: "" });
  };

  const handleHoldingSymbolChange = (e) => {
    const symbol = e.target.value;
    const holding = holdings.find((a) => a.symbol === symbol);
    setFormData((prev) => ({
      ...prev,
      symbol,
      name: holding?.name || "",
    }));
    if (errors.symbol) setErrors((prev) => ({ ...prev, symbol: "" }));
  };

  const handleInputChange = (e) => {
    const { id, value } = e.target;
    const fieldName = id.replace("new-", "");
    setFormData((prev) => ({ ...prev, [fieldName]: value }));

    if (errors[fieldName]) {
      setErrors((prev) => ({ ...prev, [fieldName]: "" }));
    }

    // El símbolo cambió: cualquier resultado de verificación anterior
    // (encontrado/no encontrado) queda obsoleto hasta el próximo blur.
    if (fieldName === "symbol" && symbolCheck.status !== "idle") {
      symbolCheckRequestId.current += 1; // invalida una verificación en curso
      setSymbolCheck({ status: "idle", symbol: "" });
    }
  };

  const handleSubmit = () => {
    const isDividend = formData.type === "dividend";
    // El dividendo no tiene "precio por unidad": el monto que el usuario
    // carga en "Cantidad" YA es el total en efectivo recibido. Usamos
    // price=1 por convención interna, para no tener que sumar un campo
    // nuevo al modelo de transacciones (amount * price = total en ambos
    // casos, buy/sell y dividend, sin distinción especial en el resto de
    // la app).
    const dataToValidate = isDividend ? { ...formData, price: "1" } : formData;

    const result = assetSchema.safeParse(dataToValidate);
    if (!result.success) {
      const formattedErrors = {};
      result.error.issues.forEach((issue) => {
        formattedErrors[issue.path[0]] = issue.message;
      });
      setErrors(formattedErrors);
      return;
    }

    const validatedData = result.data;

    // No se puede vender más cantidad de la que realmente se tiene.
    if (validatedData.type === "sell") {
      const holding = holdings.find((a) => a.symbol === validatedData.symbol);
      const available = holding?.amount || 0;
      if (validatedData.amount > available) {
        setErrors((prev) => ({
          ...prev,
          amount: `Solo tenés ${available} ${validatedData.symbol} disponibles`,
        }));
        return;
      }
    }

    const transaction = {
      id: `tx-${validatedData.symbol}-${Date.now()}`,
      symbol: validatedData.symbol,
      name: validatedData.name,
      assetType: validatedData.assetType,
      type: validatedData.type,
      // El precio se tipea en la moneda actualmente seleccionada (currency)
      // pero se guarda normalizado a USD, que es la moneda interna en la
      // que se manejan todos los precios (igual que los de mercado). Así
      // el valor mostrado siempre coincide con lo que el usuario tipeó,
      // sin importar en qué moneda esté trabajando. Para dividendos, el
      // "monto recibido" (amount) también se normaliza a USD; price queda
      // fijo en 1.
      price: isDividend ? 1 : convertToUSD(validatedData.price),
      amount: isDividend ? convertToUSD(validatedData.amount) : validatedData.amount,
      date: validatedData.date.toISOString(),
    };

    processTransaction(transaction);
    onCancel();
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onCancel();
    }
  };

  const isSell = formData.type === "sell";
  const isDividend = formData.type === "dividend";
  // Venta y dividendo comparten el mismo patrón de UI: elegir un activo
  // que ya se tiene en cartera, en vez de tipear un símbolo nuevo.
  const selectsFromHoldings = isSell || isDividend;

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal-content">
        <div className="asset-table-add-form">
          <h4>Agregar Transacción</h4>

          <div className="tx-type-toggle">
            <button
              type="button"
              className={`tx-type-btn buy ${formData.type === "buy" ? "active" : ""}`}
              onClick={() => handleTypeChange("buy")}
            >
              <ShoppingCart size={15} /> Compra
            </button>
            <button
              type="button"
              className={`tx-type-btn sell ${isSell ? "active" : ""}`}
              onClick={() => handleTypeChange("sell")}
            >
              <Wallet size={15} /> Venta
            </button>
            <button
              type="button"
              className={`tx-type-btn dividend ${isDividend ? "active" : ""}`}
              onClick={() => handleTypeChange("dividend")}
            >
              <Coins size={15} /> Dividendo
            </button>
          </div>

          <div className="asset-table-add-form input-group">
            <div className="input-container">
              <input
                type="datetime-local"
                id="new-date"
                value={formData.date}
                onChange={handleInputChange}
                className={errors.date ? "error input" : "input"}
              />
              {errors.date && <span className="error-message">{errors.date}</span>}
            </div>

            <div className="input-container">
              <select
                placeholder="Tipo"
                id="new-assetType"
                value={formData.assetType}
                onChange={handleAssetTypeChange}
                className={errors.assetType ? "error input" : "input"}
              >
                <option value="cryptocurrency">Crypto</option>
                <option value="stock">Stock</option>
              </select>
              {errors.assetType && <span className="error-message">{errors.assetType}</span>}
            </div>

            {selectsFromHoldings ? (
              <div className="input-container">
                <select
                  id="new-symbol"
                  value={formData.symbol}
                  onChange={handleHoldingSymbolChange}
                  className={errors.symbol ? "error input" : "input"}
                >
                  <option value="">Elegí un activo...</option>
                  {holdings.map((a) => (
                    <option key={a.symbol} value={a.symbol}>
                      {isDividend ? a.symbol : `${a.symbol} — ${a.amount} disponibles`}
                    </option>
                  ))}
                </select>
                {errors.symbol && <span className="error-message">{errors.symbol}</span>}
                {holdings.length === 0 && (
                  <span className="hint-message">
                    No tenés activos de este tipo {isDividend ? "para registrar un dividendo" : "para vender"}
                  </span>
                )}
              </div>
            ) : (
              <div className="input-container">
                <input
                  type="text"
                  placeholder="Símbolo"
                  id="new-symbol"
                  value={formData.symbol}
                  onChange={handleInputChange}
                  onBlur={checkSymbolAvailability}
                  className={errors.symbol ? "error input" : "input"}
                />
                {errors.symbol && <span className="error-message">{errors.symbol}</span>}
                {!errors.symbol && symbolCheck.status === "checking" && (
                  <span className="hint-message symbol-check-message">
                    <Loader2 size={12} className="symbol-check-spinner" />
                    Verificando símbolo...
                  </span>
                )}
                {!errors.symbol && symbolCheck.status === "not-found" && (
                  <span className="hint-message symbol-check-message symbol-check-warning">
                    <AlertTriangle size={12} />
                    No encontramos cotización para este símbolo. Podés seguir cargándolo igual,
                    pero vas a tener que mantener el precio actualizado a mano.
                  </span>
                )}
              </div>
            )}

            <div className="input-container">
              <input
                type="text"
                placeholder="Nombre"
                id="new-name"
                value={formData.name}
                onChange={handleInputChange}
                className={errors.name ? "error input" : "input"}
                disabled={selectsFromHoldings}
              />
              {errors.name && <span className="error-message">{errors.name}</span>}
            </div>

            <div className="input-container">
              <input
                type="number"
                placeholder={isDividend ? `Monto recibido (${currency})` : "Cantidad"}
                id="new-amount"
                value={formData.amount}
                onChange={handleInputChange}
                className={errors.amount ? "error input" : "input"}
                step="any"
              />
              {errors.amount && <span className="error-message">{errors.amount}</span>}
              {isSell && selectedHolding && !errors.amount && (
                <span className="hint-message">
                  Disponibles: {selectedHolding.amount} {selectedHolding.symbol}
                </span>
              )}
              {isDividend && !errors.amount && (
                <span className="hint-message">
                  El monto total en efectivo que recibiste, no la cantidad de acciones.
                </span>
              )}
            </div>

            {!isDividend && (
              <div className="input-container">
                <input
                  type="number"
                  placeholder={isSell ? `Precio de venta (${currency})` : `Precio (${currency})`}
                  id="new-price"
                  value={formData.price}
                  onChange={handleInputChange}
                  className={errors.price ? "error input" : "input"}
                  step="0.01"
                />
                {errors.price && <span className="error-message">{errors.price}</span>}
                {!errors.price && (
                  <span className="hint-message">
                    Se guarda en {currency}, la moneda activa en Configuración
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="asset-table-add-form-actions">
            <button
              onClick={handleSubmit}
              className={`asset-table-add-form-button ${isSell ? "sell" : ""} ${
                isDividend ? "dividend" : ""
              }`}
            >
              <Plus size={14} />{" "}
              {isSell
                ? "Registrar venta"
                : isDividend
                ? "Registrar dividendo"
                : "Registrar compra"}
            </button>
            <button onClick={onCancel} className="asset-table-add-form-cancel-button">
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssetTableAddForm;
