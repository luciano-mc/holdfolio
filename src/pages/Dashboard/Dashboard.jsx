import { useTranslation } from "react-i18next";
import StatCard from "../../components/StatCard/StatCard.jsx";
import AssetTable from "../../components/AssetTable/AssetTable.jsx";
import PortfolioDistribution from "../../components/PortfolioDistribution/PortfolioDistribution.jsx";
import EvolutionChart from "../../components/EvolutionChart/EvolutionChart.jsx";
import { TrendingUp, DollarSign, BarChart3, Bitcoin, LayoutDashboard, Percent } from "lucide-react";
import { formatCurrency, formatDate } from "../../utils/functions.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import {
  generateHistoricalPortfolioData,
  calculateAnnualizedReturn,
  getNonLivePriceSymbols,
} from "../../context/portfolioMetrics.js";
import { useCurrency } from "../../hooks/useCurrency.js";
import StalePriceBadge from "../../components/StalePriceBadge/StalePriceBadge.jsx";

const Dashboard = () => {
  const { t } = useTranslation();
  const { portfolioData, colors } = usePortfolio();
  const { assets, portfolioSummary } = portfolioData;
  const { convert, currency } = useCurrency();
  const {
    totalValue,
    totalProfit,
    profitPercentage,
    breakdown: { stocks, cryptocurrencies },
  } = portfolioSummary;
  const nonLivePriceSymbols = getNonLivePriceSymbols(assets);

  const totalValueConverted = convert(totalValue);
  const totalProfitConverted = convert(totalProfit);

  const historicalPortfolioData = generateHistoricalPortfolioData(
    portfolioData?.transactions,
    portfolioSummary
  ).map((entry) => ({
    ...entry,
    date: formatDate(entry.date),
  }));

  // Rendimiento anualizado (CAGR vía XIRR) — se calcula en USD (moneda
  // nativa de las transacciones) ya que es un porcentaje, no un monto, así
  // que no necesita conversión de moneda para mostrarse.
  const annualizedReturn = calculateAnnualizedReturn(
    portfolioData?.transactions,
    totalValue
  );

  return (
    <div className="fade-in-y">
      <header className="page-header">
        <div className="page-header-icon">
          <LayoutDashboard size={22} />
        </div>
        <div>
          <h1 className="title">{t("dashboard.title")}</h1>
          <p className="subtitle">{t("dashboard.subtitle")}</p>
        </div>
      </header>

      <div className="summary-grid">
        <StatCard
          icon={DollarSign}
          trend={totalProfit}
          tint={colors.total}
          title={t("dashboard.totalValue")}
          value={formatCurrency(totalValueConverted, currency)}
          subtitle={`${profitPercentage.toFixed(2)}% (${
            totalProfit >= 0 ? "+" : ""
          }${formatCurrency(totalProfitConverted, currency)})`}
          badge={<StalePriceBadge symbols={nonLivePriceSymbols} />}
        />
        <StatCard
          icon={Bitcoin}
          trend={cryptocurrencies.gainLoss}
          tint={colors.crypto}
          title={`${cryptocurrencies.count} ${t("dashboard.cryptoTitle")}`}
          value={formatCurrency(convert(cryptocurrencies.currentValue), currency)}
          subtitle={`${cryptocurrencies.gainLossPercentage.toFixed(2)}% (${
            cryptocurrencies.gainLoss >= 0 ? "+" : ""
          }${formatCurrency(convert(cryptocurrencies.gainLoss), currency)})`}
        />
        <StatCard
          icon={BarChart3}
          trend={stocks.gainLoss}
          tint={colors.stocks}
          title={`${stocks.count} ${t("dashboard.stocksTitle")}`}
          value={formatCurrency(convert(stocks.currentValue), currency)}
          subtitle={`${stocks.gainLossPercentage.toFixed(2)}% (${
            stocks.gainLoss >= 0 ? "+" : ""
          }${formatCurrency(convert(stocks.gainLoss), currency)})`}
        />
        <StatCard
          icon={TrendingUp}
          tint={colors.accent}
          title={t("dashboard.totalInvested")}
          value={formatCurrency(
            convert(stocks.invested + cryptocurrencies.invested),
            currency
          )}
        />
        {annualizedReturn !== null && (
          <StatCard
            icon={Percent}
            trend={annualizedReturn}
            title={t("dashboard.annualizedReturn")}
            value={`${annualizedReturn >= 0 ? "+" : ""}${annualizedReturn.toFixed(1)}%`}
            tooltip={t("dashboard.annualizedReturnTooltip")}
          />
        )}
      </div>

      <div className="charts-container">
        <EvolutionChart
          data={historicalPortfolioData}
          title={t("dashboard.chartTitle")}
          tooltip={t("dashboard.chartTooltip")}
          areas={[
            {
              dataKey: "total",
              stroke: colors.total,
              fill: `${colors.total}33`,
              name: t("dashboard.chart.total"),
            },
            {
              dataKey: "criptomonedas",
              stroke: colors.crypto,
              fill: `${colors.crypto}66`,
              name: t("dashboard.chart.crypto"),
            },
            {
              dataKey: "acciones",
              stroke: colors.stocks,
              fill: `${colors.stocks}66`,
              name: t("dashboard.chart.stocks"),
            },
            {
              dataKey: "costoInvertido",
              stroke: colors.lightText,
              strokeDasharray: "5 5",
              strokeWidth: 2,
              name: t("dashboard.costInvestedLabel"),
            },
          ]}
        />

        <PortfolioDistribution
          title={t("dashboard.portfolioDistribution")}
          portfolioData={portfolioData}
        />
      </div>

      <div className="asset-tables">
        <AssetTable
          title={t("dashboard.stocksTable")}
          data={assets.stocks}
          type="stocks"
        />
        <AssetTable
          title={t("dashboard.cryptoTable")}
          data={assets.cryptocurrencies}
          type="crypto"
        />
      </div>
    </div>
  );
};

export default Dashboard;
