import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import Tooltip from "../Tooltip/Tooltip.jsx";
import "./StalePriceBadge.css";

// Badge chiquito para sumar a un StatCard que agrega un total (Valor
// Total, Ganancia Latente Total) construido a partir de activos
// individuales: avisa, sin mentir por omisión, que ese número incluye
// activos sin precio en vivo (manual o directamente desactualizado — ver
// PRICE_SOURCE en portfolioMetrics.js), y el tooltip dice exactamente
// cuáles. No se renderiza nada si no hay ningún símbolo afectado, para no
// agregar ruido visual en el caso normal (todo con precio en vivo).
const StalePriceBadge = ({ symbols }) => {
  const { t } = useTranslation();

  if (!symbols || symbols.length === 0) return null;

  return (
    <Tooltip
      text={t("assets.manualPrice.staleSummaryTooltip", { symbols: symbols.join(", ") })}
      position="bottom"
    >
      <span className="stale-price-summary-badge">
        <AlertTriangle size={11} />
        {t("assets.manualPrice.staleSummaryBadge", { count: symbols.length })}
      </span>
    </Tooltip>
  );
};

export default StalePriceBadge;
