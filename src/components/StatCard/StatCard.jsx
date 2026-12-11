import { usePortfolio } from "../../context/PortfolioContext.jsx";
import InfoTooltip from "../Tooltip/InfoTooltip.jsx";
import "./StatCard.css";

// eslint-disable-next-line no-unused-vars -- Icon se usa en el JSX; el linter no reconoce el uso porque el proyecto no incluye eslint-plugin-react
const StatCard = ({ title, value, icon: Icon, subtitle, trend, tint, tooltip, badge }) => {
  const { colors } = usePortfolio();
  const iconColor = tint || colors.primary;

  return (
    <div className="summary-card">
      <div className="summary-card-label-row">
        <Icon size={14} className="summary-card-icon" style={{ color: iconColor }} />
        <p className="summary-card-label">{title}</p>
        {tooltip && <InfoTooltip text={tooltip} />}
        {badge}
      </div>
      <p className="summary-card-value">{value}</p>
      {subtitle && (
        <p
          className={`summary-card-subtitle ${
            trend > 0
              ? "summary-card-subtitle-positive"
              : trend < 0
              ? "summary-card-subtitle-negative"
              : "summary-card-subtitle-neutral"
          }`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
};

export default StatCard;
