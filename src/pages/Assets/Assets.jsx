import React, { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  PieChart,
  Layers,
} from "lucide-react";
import { formatCurrency } from "../../utils/functions.js";
import {
  getTopHolding,
  getNonLivePriceSymbols,
  CONCENTRATION_WARNING_THRESHOLD,
} from "../../context/portfolioMetrics.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import StatCard from "../../components/StatCard/StatCard.jsx";
import ConfirmModal from "../../components/Modal/ConfirmModal.jsx";
import AssetTableAddForm from "../../components/Form/AssetTableAddForm.jsx";
import InfoTooltip from "../../components/Tooltip/InfoTooltip.jsx";
import ManualPriceCell from "../../components/AssetTable/ManualPriceCell.jsx";
import { sortAssets, toggleSortConfig } from "../../utils/sortAssets.js";
import StalePriceBadge from "../../components/StalePriceBadge/StalePriceBadge.jsx";
import { useCurrency } from "../../hooks/useCurrency.js";
import "./Assets.css";
import Roa from "../../components/Roa/Roa.jsx";

const Assets = () => {
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedAssetId, setExpandedAssetId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [assetToDelete, setAssetToDelete] = useState(null);
  // Sin ordenamiento activo por defecto (se mantiene el orden natural de
  // los activos) hasta que el usuario haga click en una columna — mismo
  // patrón que la tabla de Transacciones, pero sin una columna "por
  // defecto" forzada ya que acá no hay un campo tan natural como la fecha.
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });

  const { convert, currency } = useCurrency();
  const { t } = useTranslation();
  const { portfolioData, isOpen, closeAssetModal, openAssetModal, colors, deleteAsset } =
    usePortfolio();

  const assets = useMemo(
    () => [
      ...portfolioData.assets.stocks,
      ...portfolioData.assets.cryptocurrencies,
    ],
    [portfolioData]
  );

  const toggleSort = (key) => setSortConfig((prev) => toggleSortConfig(prev, key));

  // Encabezado de columna clickeable. `tooltipText`, si viene, se muestra
  // como un InfoTooltip afuera del botón que ordena (con su propio click
  // detenido), para que interactuar con la ayuda no dispare también un
  // cambio de orden.
  const sortableTh = (key, label, tooltipText) => {
    const isActive = sortConfig.key === key;
    const Icon = !isActive
      ? ChevronsUpDown
      : sortConfig.direction === "asc"
      ? ChevronUp
      : ChevronDown;
    return (
      <th
        className={`th th-sortable ${isActive ? "th-sortable-active" : ""}`}
        onClick={() => toggleSort(key)}
        aria-sort={isActive ? (sortConfig.direction === "asc" ? "ascending" : "descending") : "none"}
      >
        <span className="th-with-help">
          <button type="button" className="th-sortable-btn">
            <span className="th-label-text">{label}</span>
            <Icon size={12} className="sort-icon" />
          </button>
          {tooltipText && (
            <span onClick={(e) => e.stopPropagation()}>
              <InfoTooltip text={tooltipText} />
            </span>
          )}
        </span>
      </th>
    );
  };

  const filteredAssets = useMemo(() => {
    const filtered = assets.filter((asset) => {
      const matchesSearch =
        asset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        asset.symbol.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesFilter =
        selectedFilter === "all" || asset.assetType === selectedFilter;
      return matchesSearch && matchesFilter;
    });

    return sortAssets(filtered, sortConfig);
  }, [assets, searchTerm, selectedFilter, sortConfig]);

  const handleDelete = () => {
    if (assetToDelete) {
      deleteAsset(assetToDelete);
    }
    setShowModal(false);
    setAssetToDelete(null);
  };

  const { totalProfit, profitPercentage, bestPerformer, worstPerformer } =
    portfolioData.portfolioSummary;
  const totalProfitConverted = convert(totalProfit);
  const nonLivePriceSymbols = useMemo(
    () => getNonLivePriceSymbols(portfolioData.assets),
    [portfolioData.assets]
  );
  const topHolding = useMemo(
    () => getTopHolding(portfolioData.assets),
    [portfolioData.assets]
  );
  const isConcentrated = topHolding && topHolding.weight >= CONCENTRATION_WARNING_THRESHOLD;

  const performancePercent = (performer) =>
    performer.averagePurchasePrice > 0
      ? (
          ((performer.currentPrice - performer.averagePurchasePrice) /
            performer.averagePurchasePrice) *
          100
        ).toFixed(2)
      : "0.00";

  return (
    <div className="fade-in-y">
      <header className="page-header">
        <div className="page-header-icon">
          <PieChart size={22} />
        </div>
        <div>
          <h1 className="title">{t("assets.title")}</h1>
          <p className="subtitle">{t("assets.subtitle")}</p>
        </div>
      </header>

      <section className="summary-grid">
        <StatCard
          title={t("assets.totalProfit")}
          value={formatCurrency(totalProfitConverted, currency)}
          icon={DollarSign}
          subtitle={`${profitPercentage.toFixed(2)}%`}
          trend={totalProfit}
          tooltip={t("assets.tooltips.totalProfit")}
          badge={<StalePriceBadge symbols={nonLivePriceSymbols} />}
        />
        <StatCard
          title={t("assets.bestPerformance")}
          value={bestPerformer.name}
          icon={TrendingUp}
          subtitle={`${performancePercent(bestPerformer)}%`}
          trend={
            bestPerformer.currentPrice - bestPerformer.averagePurchasePrice
          }
        />
        <StatCard
          title={t("assets.worstPerformance")}
          value={worstPerformer.name}
          icon={TrendingDown}
          subtitle={`${performancePercent(worstPerformer)}%`}
          trend={
            worstPerformer.currentPrice - worstPerformer.averagePurchasePrice
          }
        />
        {topHolding && (
          <StatCard
            title={t("assets.topHolding")}
            value={topHolding.symbol}
            icon={Layers}
            subtitle={
              isConcentrated
                ? `${topHolding.weight.toFixed(1)}% — ${t("assets.topHoldingConcentrated")}`
                : `${topHolding.weight.toFixed(1)}%`
            }
            trend={isConcentrated ? -1 : 0}
            tint={isConcentrated ? colors.negative : undefined}
            tooltip={t("assets.tooltips.topHolding")}
          />
        )}
      </section>
      <div className="page-stack">
        <div className="card assets-table-card">
          <div className="card-header">
            <div className="header-content">
              <h3 className="title-h3">{t("assets.listTitle")}</h3>
              <div className="controls-container">
                <input
                  type="text"
                  placeholder={t("assets.searchPlaceholder")}
                  className="search-input"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <select
                  className="select"
                  value={selectedFilter}
                  onChange={(e) => setSelectedFilter(e.target.value)}
                >
                  <option value="all">{t("assets.filter.all")}</option>
                  <option value="stock">{t("assets.filter.stocks")}</option>
                  <option value="cryptocurrency">
                    {t("assets.filter.crypto")}
                  </option>
                </select>
                <button
                  className="asset-table-add-button"
                  onClick={openAssetModal}
                >
                  <Plus className="button-icon" />
                  {t("assets.addButton")}
                </button>
              </div>
            </div>
          </div>

          <div className="table-container">
            <table className="table assets-table">
                <thead>
                  <tr>
                    {sortableTh("symbol", t("assets.table.asset"))}
                    {sortableTh("assetType", t("assets.table.type"))}
                    {sortableTh("amount", t("assets.table.amount"))}
                    {sortableTh("currentPrice", t("assets.table.currentPrice"))}
                    {sortableTh("totalValue", t("assets.table.totalValue"))}
                    {sortableTh(
                      "averagePurchasePrice",
                      t("assets.table.avgPrice"),
                      t("assets.tooltips.avgPrice")
                    )}
                    {sortableTh(
                      "realizedGain",
                      t("assets.table.realizedProfit"),
                      t("assets.tooltips.realizedProfit")
                    )}
                    {sortableTh(
                      "unrealizedGain",
                      t("assets.table.unrealizedProfit"),
                      t("assets.tooltips.unrealizedProfit")
                    )}
                    {sortableTh("roi", t("assets.table.roi"), t("assets.tooltips.roi"))}
                    <th className="th delete-cell">{t("assets.table.delete")}</th>
                  </tr>
                </thead>

                <tbody className="table-body">
                  {filteredAssets.length === 0 ? (
                    <tr>
                      <td colSpan="10">
                        <p className="no-transactions">
                          {t("assets.noTransactions")}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredAssets.map((asset) => {
                      const {
                        id,
                        symbol,
                        name,
                        assetType,
                        currentPrice,
                        priceSource,
                        averagePurchasePrice,
                        realizedGain,
                        unrealizedGain,
                        amount,
                      } = asset;

                      const isExpanded = expandedAssetId === symbol;

                      const assetTransactions = portfolioData.transactions
                        .filter((tx) => tx.symbol === symbol)
                        .sort((a, b) => new Date(b.date) - new Date(a.date));

                      const converted = {
                        currentPrice: convert(currentPrice),
                        averagePrice: convert(averagePurchasePrice),
                        realizedGain: convert(realizedGain),
                        unrealizedGain: convert(unrealizedGain),
                      };

                      const currentValue = converted.currentPrice * amount;
                      const investmentValue = converted.averagePrice * amount;
                      const unrealizedPercent =
                        investmentValue > 0
                          ? (
                              (converted.unrealizedGain / investmentValue) *
                              100
                            ).toFixed(2)
                          : "0.00";

                      const gainColor =
                        converted.unrealizedGain >= 0
                          ? colors.positive
                          : colors.negative;

                      return (
                        <React.Fragment key={id}>
                          <tr className="table-row">
                            <td className="td">
                              <div className="asset-row">
                                <button
                                  className="expand-button"
                                  onClick={() =>
                                    setExpandedAssetId(
                                      isExpanded ? null : symbol
                                    )
                                  }
                                  style={{ marginRight: 8 }}
                                >
                                  <ChevronDown
                                    className={`chevron-icon ${
                                      isExpanded ? "rotated" : ""
                                    }`}
                                  />
                                </button>
                                <div className="asset-info">
                                  <div>
                                    <div className="asset-symbol">{symbol}</div>
                                    <div className="asset-name">{name}</div>
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="td">
                              <span className={`badge badge-${assetType == "cryptocurrency" ? "crypto" : "stock"}`}>
                                {t(
                                  `assets.type.${
                                    assetType === "cryptocurrency"
                                      ? "crypto"
                                      : "stock"
                                  }`
                                )}
                              </span>
                            </td>

                            <td className="td">{amount}</td>
                            <td className="td">
                              <ManualPriceCell
                                symbol={symbol}
                                priceSource={priceSource}
                                formattedPrice={formatCurrency(converted.currentPrice, currency)}
                              />
                            </td>
                            <td className="td" style={{ fontWeight: "600" }}>
                              {formatCurrency(currentValue, currency)}
                            </td>
                            <td className="td">
                              {formatCurrency( converted.averagePrice, currency)}
                            </td>
                            <td className="td">
                              <span
                                style={{
                                  color:
                                    converted.realizedGain >= 0
                                      ? colors.positive
                                      : colors.negative,
                                  fontWeight: 600,
                                }}
                              >
                                {formatCurrency(converted.realizedGain, currency)}
                              </span>
                            </td>
                            <td className="td">
                              <span
                                style={{ color: gainColor, fontWeight: 600 }}
                              >
                                {formatCurrency(converted.unrealizedGain, currency)}
                              </span>
                            </td>
                            <td className="td">
                              <span
                                style={{ color: gainColor, fontWeight: 600 }}
                              >
                                {unrealizedPercent}%
                              </span>
                            </td>
                            <td className="td delete-cell">
                              <button
                                className="action-button"
                                onClick={() => {
                                  setAssetToDelete(symbol);
                                  setShowModal(true);
                                }}
                                title={t("assets.deleteAllTitle")}
                              >
                                <Trash2 className="action-icon" />
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="table-row expanded-row">
                              <td className="td" colSpan="10">
                                <div className="transactions-list">
                                  <h4 className="transactions-title">
                                    {t("assets.transactionsTitle")}{" "}
                                    <span>{name}</span>
                                  </h4>
                                  {assetTransactions.length > 0 ? (
                                    <ul className="transactions-ul">
                                      {assetTransactions.map((tx) => (
                                        <li
                                          key={tx.id}
                                          className="transaction-item"
                                        >
                                          <div className="tx-details">
                                            <div
                                              className={`tx-type ${tx.type}`}
                                            >
                                              {t(
                                                `assets.transaction.${tx.type}`
                                              )}
                                            </div>
                                            <div className="tx-total">
                                              {t("assets.transaction.total")}:{" "}
                                              <strong>
                                                {formatCurrency(convert(tx.amount * tx.price), currency)}
                                              </strong>
                                            </div>
                                            <div className="tx-amount">
                                              {tx.amount}{" "}
                                              {t("assets.transaction.units")}{" "}
                                              {t("assets.transaction.at")}{" "}
                                              {formatCurrency(convert(tx.price), currency)}
                                            </div>
                                            <div className="tx-date">
                                              {new Date(
                                                tx.date
                                              ).toLocaleDateString()}
                                            </div>
                                          </div>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="no-transactions">
                                      {t("assets.noTransactions")}
                                    </p>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
              </tbody>
            </table>
          </div>
        </div>

        <Roa assets={filteredAssets} />

        {isOpen && <AssetTableAddForm onCancel={closeAssetModal} />}

        {showModal && (
          <ConfirmModal
            title={t("assets.confirmDeleteTitle")}
            message={t("assets.confirmDeleteMessage")}
            onConfirm={handleDelete}
            onCancel={() => {
              setShowModal(false);
              setAssetToDelete(null);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default Assets;
