import { useTranslation } from "react-i18next";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import { usePortfolio } from '../../context/PortfolioContext.jsx';
import { formatCurrency } from "../../utils/functions.js";
import { useCurrency } from "../../hooks/useCurrency.js";
import "./PortfolioDistribution.css";

const PortfolioDistribution = ({ portfolioData, title }) => {
  const { t } = useTranslation();
  const { colors } = usePortfolio();
  const { convert, currency } = useCurrency();

  const cryptoCurrentValue = convert(portfolioData?.assets?.cryptocurrencies?.reduce(
    (sum, crypto) => sum + crypto.amount * crypto.currentPrice,
    0
  ));

  const stocksCurrentValue = convert(portfolioData?.assets?.stocks?.reduce(
    (sum, stock) => sum + stock.amount * stock.currentPrice,
    0
  ));

  const distributionData = [
    { name: t("portfolioDistribution.crypto"), value: cryptoCurrentValue, color: colors.crypto },
    { name: t("portfolioDistribution.stocks"), value: stocksCurrentValue, color: colors.stocks },
  ];

  const isValidData =
    (Array.isArray(portfolioData?.assets?.cryptocurrencies) &&
      portfolioData?.assets?.cryptocurrencies.length > 0) ||
    (Array.isArray(portfolioData?.assets?.stocks) &&
      portfolioData?.assets?.stocks.length > 0);

  const hasValidValues = distributionData.some((item) => item.value > 0);

  return (
    <div className="portfolio-distribution-container">
      <h3 className="portfolio-distribution-title">{title}</h3>

      {!isValidData || !hasValidValues ? (
        <div className="no-transactions">
          {t("portfolioDistribution.noData")}
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <PieChart>
            <Pie
              data={distributionData}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={85}
              dataKey="value"
              label={({ name, percent }) =>
                `${name}: ${(percent * 100).toFixed(1)}%`
              }
              labelLine={false}
              animationDuration={400}
              fontSize={12}
            >
              {distributionData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatCurrency(value, currency)}
              labelStyle={{ color: colors.text }}
              itemStyle={{ color: colors.text }}
              contentStyle={{
                backgroundColor: colors.cardBg,
                border: `1px solid ${colors.border}`,
                borderRadius: "8px",
                color: colors.text,
                fontSize: 13,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      )}
    </div>
  );
};

export default PortfolioDistribution;
