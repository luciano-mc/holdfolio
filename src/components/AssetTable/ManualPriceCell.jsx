import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Check, X, Trash2 } from "lucide-react";
import { useCurrency } from "../../hooks/useCurrency.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import InfoTooltip from "../Tooltip/InfoTooltip.jsx";
import "./ManualPriceCell.css";

// Celda de precio de la tabla de Activos: además del número, muestra de
// dónde salió ("live" no lleva ninguna marca — es el caso normal; "manual"
// y "stale" sí, con un tooltip explicando por qué) y, para esos dos casos,
// un lápiz para cargar/editar un precio a mano. Ver PRICE_SOURCE en
// portfolioMetrics.js para la lógica de prioridad real.
const ManualPriceCell = ({ symbol, priceSource, formattedPrice }) => {
  const { t } = useTranslation();
  const { setManualPrice, clearManualPrice } = usePortfolio();
  const { convertToUSD } = useCurrency();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const startEditing = () => {
    setDraft("");
    setEditing(true);
  };

  const handleSave = () => {
    // El usuario tipea en su moneda de visualización actual (igual que al
    // cargar una transacción) — se normaliza a USD antes de guardar, que
    // es la moneda interna en la que vive todo el resto de los precios.
    const parsed = Number(String(draft).replace(",", "."));
    const saved = setManualPrice(symbol, convertToUSD(parsed));
    if (saved) setEditing(false);
  };

  if (editing) {
    return (
      <div className="manual-price-edit">
        <input
          type="number"
          step="any"
          min="0"
          autoFocus
          className="manual-price-input"
          value={draft}
          placeholder={t("assets.manualPrice.placeholder")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
            if (e.key === "Escape") setEditing(false);
          }}
        />
        <button
          type="button"
          className="manual-price-icon-btn manual-price-icon-btn-confirm"
          onClick={handleSave}
          title={t("assets.manualPrice.save")}
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          className="manual-price-icon-btn"
          onClick={() => setEditing(false)}
          title={t("assets.manualPrice.cancel")}
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="manual-price-cell">
      <span>{formattedPrice}</span>

      {priceSource === "manual" && (
        <>
          <span className="manual-price-badge manual-price-badge-manual">
            {t("assets.manualPrice.manualBadge")}
          </span>
          <InfoTooltip text={t("assets.manualPrice.manualTooltip")} />
          <button
            type="button"
            className="manual-price-icon-btn"
            onClick={startEditing}
            title={t("assets.manualPrice.editManualTitle")}
          >
            <Pencil size={12} />
          </button>
          <button
            type="button"
            className="manual-price-icon-btn"
            onClick={() => clearManualPrice(symbol)}
            title={t("assets.manualPrice.clear")}
          >
            <Trash2 size={12} />
          </button>
        </>
      )}

      {priceSource === "stale" && (
        <>
          <span className="manual-price-badge manual-price-badge-stale">
            {t("assets.manualPrice.staleBadge")}
          </span>
          <InfoTooltip text={t("assets.manualPrice.staleTooltip")} />
          <button
            type="button"
            className="manual-price-icon-btn"
            onClick={startEditing}
            title={t("assets.manualPrice.editTitle")}
          >
            <Pencil size={12} />
          </button>
        </>
      )}
    </div>
  );
};

export default ManualPriceCell;
