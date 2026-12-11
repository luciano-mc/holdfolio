import {
  ResponsiveContainer,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Area,
} from "recharts";
import { usePortfolio } from '../../context/PortfolioContext.jsx';
import { formatCurrency } from "../../utils/functions.js";
import { useTranslation } from "react-i18next";
import { useCurrency } from '../../hooks/useCurrency.js';
import InfoTooltip from "../Tooltip/InfoTooltip.jsx";
import "./EvolutionChart.css";

const EvolutionChart = ({ data, title = "Evolución Histórica", areas, tooltip }) => {
  const isValidData = Array.isArray(data) && data.length > 0;
  const { colors } = usePortfolio();
  const { t } = useTranslation();
  const { convert, currency } = useCurrency();

  return (
    <div className="evolution-chart">
      <h3 className="evolution-chart-title">
        {title}
        {tooltip && <InfoTooltip text={tooltip} />}
      </h3>

      {!isValidData ? (
        <div className="no-transactions">
          {t("evolutionChart.noData")}
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart
            data={data}
            margin={{ top: 10, right: 15, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} />
            <XAxis dataKey="date" stroke={colors.lightText} fontSize={12} />
            <YAxis
              stroke={colors.lightText}
              fontSize={12}
              width={88}
              tickFormatter={(value) => {
                const formattedValue = convert(value)
                return formatCurrency(formattedValue, currency)
              }}
            />
            <Tooltip
              formatter={(value, name) => {
                const formattedValue = convert(value);
                return [formatCurrency(formattedValue, currency), name]
              }}
              labelFormatter={(label) => `${label}`}
              labelStyle={{ color: colors.text }}
              itemStyle={{ color: colors.text }}
              contentStyle={{
                backgroundColor: colors.cardBg,
                border: `1px solid ${colors.border}`,
                borderRadius: "8px",
              }}
            />
            {areas.map((area) => (
              <Area
                key={area.dataKey}
                type="monotone"
                dataKey={area.dataKey}
                stroke={area.stroke}
                fill={area.fill ?? "transparent"}
                fillOpacity={area.fill ? undefined : 0}
                strokeDasharray={area.strokeDasharray}
                strokeWidth={area.strokeWidth}
                name={area.name}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
};

export default EvolutionChart;
