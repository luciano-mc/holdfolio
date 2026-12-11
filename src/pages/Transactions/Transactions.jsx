import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { usePortfolio } from "../../context/PortfolioContext";
import {
  Search,
  Plus,
  ArrowUp,
  ArrowDown,
  DollarSign,
  Trash2,
  ArrowLeftRight,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Coins,
} from "lucide-react";
import { formatCurrency, formatDate } from "../../utils/functions";
import { useCurrency } from '../../hooks/useCurrency.js';
import { generateNetFlowHistory, calculateTotalDividends } from "../../context/portfolioMetrics.js";
import EvolutionChart from "../../components/EvolutionChart/EvolutionChart.jsx";
import "./Transactions.css";
import StatCard from "../../components/StatCard/StatCard.jsx";
import AssetTableAddForm from "../../components/Form/AssetTableAddForm.jsx";
import ConfirmModal from "../../components/Modal/ConfirmModal.jsx";

const Transactions = () => {
  const { t } = useTranslation();
  const {
    portfolioData,
    isOpen,
    closeAssetModal,
    openAssetModal,
    deleteTransaction,
    colors,
  } = usePortfolio();
  const { convert, currency } = useCurrency();
  const [showModal, setShowModal] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [dateRange, setDateRange] = useState("year");
  // Ordenamiento: por defecto, las más recientes primero. El usuario puede
  // hacer click en Fecha/Cantidad/Precio/Total para reordenar; un segundo
  // click en la misma columna invierte la dirección.
  const [sortConfig, setSortConfig] = useState({ key: "date", direction: "desc" });

  const transactions = useMemo(() => {
    return Array.isArray(portfolioData.transactions)
      ? portfolioData.transactions
      : [];
  }, [portfolioData.transactions]);

  const assets = portfolioData.assets || { stocks: [], cryptocurrencies: [] };

  const netFlowData = generateNetFlowHistory(transactions).map((entry) => ({
    ...entry,
    date: formatDate(entry.date),
  }));

const totalCompras = useMemo(() => {
  return transactions
    .filter((tx) => tx.type === "buy")
    .reduce((sum, tx) => sum + tx.amount * convert(tx.price), 0);
}, [transactions, convert]);

const totalVentas = useMemo(() => {
  return transactions
    .filter((tx) => tx.type === "sell")
    .reduce((sum, tx) => sum + tx.amount * convert(tx.price), 0);
}, [transactions, convert]);

  const netFlow = totalVentas - totalCompras;

  const totalDividendsConverted = useMemo(() => {
    return transactions
      .filter((tx) => tx.type === "dividend")
      .reduce((sum, tx) => sum + tx.amount * convert(tx.price), 0);
  }, [transactions, convert]);
  const hasDividends = calculateTotalDividends(transactions) > 0;

  const SORT_ACCESSORS = {
    date: (tx) => new Date(tx.date).getTime(),
    amount: (tx) => tx.amount,
    price: (tx) => tx.price,
    total: (tx) => tx.amount * tx.price,
  };

  const toggleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "desc" }
    );
  };

  // Encabezado de columna clickeable, con ícono indicando la columna y
  // dirección de ordenamiento activas.
  const sortableTh = (key, label) => {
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
        <button type="button" className="th-sortable-btn">
          {label}
          <Icon size={12} className="sort-icon" />
        </button>
      </th>
    );
  };

  const filterByDateRange = (tx) => {
    const now = new Date();
    const txDate = new Date(tx.date);
    const diffDays = (now - txDate) / (1000 * 60 * 60 * 24);

    switch (dateRange) {
      case "week":
        return diffDays <= 7;
      case "month":
        return diffDays <= 30;
      case "quarter":
        return diffDays <= 90;
      case "year":
        return diffDays <= 365;
      default:
        return true;
    }
  };

  const filteredTransactions = transactions
    .filter((tx) => {
      const asset =
        assets.stocks.find((a) => a.symbol === tx.symbol) ||
        assets.cryptocurrencies.find((a) => a.symbol === tx.symbol);

      const matchesSearch =
        tx.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
        asset?.name?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType =
        selectedFilter === "all" || tx.type === selectedFilter;

      const matchesDate = filterByDateRange(tx);

      return matchesSearch && matchesType && matchesDate;
    })
    .sort((a, b) => {
      const accessor = SORT_ACCESSORS[sortConfig.key] || SORT_ACCESSORS.date;
      const diff = accessor(a) - accessor(b);
      return sortConfig.direction === "asc" ? diff : -diff;
    });

  return (
    <div className="fade-in-y">
      <header className="page-header">
        <div className="page-header-icon">
          <ArrowLeftRight size={22} />
        </div>
        <div>
          <h1 className="title">{t("transactions.title")}</h1>
          <p className="subtitle">{t("transactions.subtitle")}</p>
        </div>
      </header>

      <div className="summary-grid">
        <StatCard
          icon={ArrowDown}
          trend={totalCompras}
          title={t("transactions.totalBuy")}
          value={formatCurrency(totalCompras, currency)}
        />
        <StatCard
          icon={ArrowUp}
          trend={totalVentas}
          title={t("transactions.totalSell")}
          value={formatCurrency(totalVentas, currency)}
        />
        <StatCard
          icon={DollarSign}
          trend={netFlow}
          title={t("transactions.netFlow")}
          value={formatCurrency(netFlow, currency)}
          subtitle={`${netFlow >= 0 ? "+" : ""}${formatCurrency(netFlow, currency)}`}
        />
        {hasDividends && (
          <StatCard
            icon={Coins}
            title={t("transactions.totalDividends")}
            value={formatCurrency(totalDividendsConverted, currency)}
            tooltip={t("transactions.tooltips.dividends")}
          />
        )}
      </div>

      <div className="main-grid">
        <div className="grid-content">
          <div className="card">
            <div className="card-header">
              <div className="header-content">
                <h2 className="card-title">{t("transactions.listTitle")}</h2>
                <div className="controls-container">
                  <div className="search-container">
                    <Search className="search-icon" />
                    <input
                      type="text"
                      placeholder={t("transactions.searchPlaceholder")}
                      className="search-input"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <select
                    className="select"
                    value={selectedFilter}
                    onChange={(e) => setSelectedFilter(e.target.value)}
                  >
                    <option value="all">{t("transactions.filter.all")}</option>
                    <option value="buy">{t("transactions.filter.buy")}</option>
                    <option value="sell">
                      {t("transactions.filter.sell")}
                    </option>
                    <option value="dividend">
                      {t("transactions.filter.dividend")}
                    </option>
                  </select>
                  <select
                    className="select"
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value)}
                  >
                    <option value="week">{t("transactions.range.week")}</option>
                    <option value="month">
                      {t("transactions.range.month")}
                    </option>
                    <option value="quarter">
                      {t("transactions.range.quarter")}
                    </option>
                    <option value="year">{t("transactions.range.year")}</option>
                  </select>
                  <button
                    className="asset-table-add-button"
                    onClick={openAssetModal}
                  >
                    <Plus className="button-icon" />
                    {t("transactions.newButton")}
                  </button>
                </div>
              </div>
            </div>

            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    {sortableTh("date", t("transactions.table.date"))}
                    <th className="th">{t("transactions.table.asset")}</th>
                    <th className="th">{t("transactions.table.type")}</th>
                    {sortableTh("amount", t("transactions.table.amount"))}
                    {sortableTh("price", t("transactions.table.price"))}
                    {sortableTh("total", t("transactions.table.total"))}
                    <th className="th delete-cell">{t("transactions.table.delete")}</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan="10">
                        <p className="no-transactions">
                          {t("assets.noTransactions")}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => {
                      return (
                        <tr key={tx.id} className="table-row">
                          <td className="td">{formatDate(tx.date)}</td>
                          <td className="td">
                            <div className="asset-symbol">{tx.symbol}</div>
                          </td>
                          <td className="td">
                            <span
                              className={`badge ${
                                tx.type === "buy"
                                  ? "badge-buy"
                                  : tx.type === "dividend"
                                  ? "badge-dividend"
                                  : "badge-sell"
                              }`}
                            >
                              {tx.type === "buy"
                                ? t("transactions.type.buy")
                                : tx.type === "dividend"
                                ? t("transactions.type.dividend")
                                : t("transactions.type.sell")}
                            </span>
                          </td>

                          <td className="td">{tx.type === "dividend" ? "—" : tx.amount}</td>
                          <td className="td">
                            {tx.type === "dividend"
                              ? "—"
                              : formatCurrency(convert(tx.price), currency)}
                          </td>
                          <td className="td" style={{ fontWeight: "600" }}>
                            {formatCurrency(tx.amount * convert(tx.price), currency)}
                          </td>
                          <td className="td delete-cell">
                            <button
                              className="action-button"
                              title={t("assets.deleteAllTitle")}
                              onClick={() => {
                                setTransactionToDelete(tx.id);
                                setShowModal(true);
                              }}
                            >
                              <Trash2 className="action-icon" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {!filteredTransactions && (
                    <tr>
                      <td colSpan="6" className="td no-transactions">
                        {t("transactions.noMatches")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="grid-aside">
          <EvolutionChart
            data={netFlowData}
            title={t("transactions.chart.title")}
            tooltip={t("transactions.chart.tooltip")}
            areas={[
              {
                dataKey: "netFlow",
                stroke: colors.total,
                fill: `${colors.total}33`,
                name: t("transactions.chart.areaLabel"),
              },
            ]}
          />
        </aside>

        {showModal && transactionToDelete && (
          <ConfirmModal
            title={t("transactions.confirmDeleteTitle")}
            message={t("transactions.confirmDeleteMessage")}
            onConfirm={() => {
              deleteTransaction(transactionToDelete);
              setShowModal(false);
              setTransactionToDelete(null);
            }}
            onCancel={() => {
              setShowModal(false);
              setTransactionToDelete(null);
            }}
          />
        )}

        {isOpen && <AssetTableAddForm onCancel={closeAssetModal} />}
      </div>
    </div>
  );
};

export default Transactions;
