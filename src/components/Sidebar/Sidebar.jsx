import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart2,
  PieChartIcon,
  ArrowLeftRight,
  Settings,
  RefreshCw,
  WifiOff,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { getUniqueSymbols, formatRelativeTimeShort, formatDateTime } from "../../utils/functions.js";
import AppIcon from "./AppIcon.jsx";
import "./Sidebar.css";

// El indicador de estado de precios se adapta a modo colapsado (solo
// ícono, con tooltip vía `title`) o expandido (ícono + texto).
const PriceStatusIndicator = ({ collapsed }) => {
  const { t } = useTranslation();
  const { portfolioData, pricesLoading } = usePortfolio();
  // Fuerza un re-render periódico para que el texto relativo ("hace X min")
  // se mantenga al día sin necesidad de una nueva actualización de precios.
  const [, forceTick] = useState(0);
  // Detección de conectividad a nivel SO: complementa al chequeo basado en
  // `marketPricesMeta` (que solo se entera de que no hay red la próxima vez
  // que se intenta pedir precios, hasta 5 min después). Con esto el usuario
  // ve "Sin conexión" apenas se desconecta, sin esperar ese próximo intento.
  const [isOnline, setIsOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  useEffect(() => {
    const interval = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const symbols = getUniqueSymbols(portfolioData?.transactions || []);
  const hasHoldings = symbols.stocks.length > 0 || symbols.cryptocurrencies.length > 0;
  if (!hasHoldings) return null;

  if (!isOnline) {
    return (
      <div
        className="price-status status-warning"
        title={t("sidebar.priceStatus.offlineTooltip")}
      >
        <WifiOff size={14} className="price-status-icon" />
        {!collapsed && (
          <span className="price-status-text">{t("sidebar.priceStatus.offline")}</span>
        )}
      </div>
    );
  }

  const meta = portfolioData?.settings?.marketPricesMeta;

  if (pricesLoading && !meta) {
    return (
      <div
        className="price-status"
        title="Actualizando precios de mercado…"
      >
        <RefreshCw size={14} className="price-status-icon spin" />
        {!collapsed && <span className="price-status-text">Actualizando…</span>}
      </div>
    );
  }

  if (!meta) {
    return (
      <div
        className="price-status status-warning"
        title="Todavía no se pudieron obtener precios de mercado. Se muestran los precios de compra."
      >
        <WifiOff size={14} className="price-status-icon" />
        {!collapsed && <span className="price-status-text">Sin datos</span>}
      </div>
    );
  }

  const cryptoFailed = symbols.cryptocurrencies.length > 0 && !meta.cryptoOk;
  const stocksFailed = symbols.stocks.length > 0 && !meta.stocksOk;
  const hasError = cryptoFailed || stocksFailed;
  const relTime = formatRelativeTimeShort(meta.timestamp);
  const fullDateTime = formatDateTime(meta.timestamp);

  if (hasError) {
    const failedParts = [
      cryptoFailed ? "criptomonedas" : null,
      stocksFailed ? "acciones" : null,
    ]
      .filter(Boolean)
      .join(" y ");

    return (
      <div
        className="price-status status-warning"
        title={`No se pudieron actualizar los precios de ${failedParts}. Mostrando los últimos valores guardados del ${fullDateTime}.`}
      >
        <WifiOff size={14} className={`price-status-icon ${pricesLoading ? "spin" : ""}`} />
        {!collapsed && <span className="price-status-text">Desactualizado</span>}
      </div>
    );
  }

  return (
    <div
      className="price-status status-ok"
      title={`Precios de mercado actualizados el ${fullDateTime}.`}
    >
      <RefreshCw size={14} className={`price-status-icon ${pricesLoading ? "spin" : ""}`} />
      {!collapsed && <span className="price-status-text">Hace {relTime}</span>}
    </div>
  );
};

const Sidebar = ({ activeView, setActiveView, sidebarCollapsed, setSidebarCollapsed }) => {
  const { t } = useTranslation();

  const items = [
    { id: "overview", name: t("sidebar.tabs.overview"), icon: BarChart2 },
    { id: "assets", name: t("sidebar.tabs.assets"), icon: PieChartIcon },
    {
      id: "transactions",
      name: t("sidebar.tabs.transactions"),
      icon: ArrowLeftRight,
    },
    { id: "settings", name: t("sidebar.tabs.settings"), icon: Settings },
  ];

  const toggleLabel = sidebarCollapsed ? t("sidebar.expand") : t("sidebar.collapse");

  return (
    <div className={`sidebar ${sidebarCollapsed ? "sidebar-collapsed" : "sidebar-expanded"}`}>
      <div className="sidebar-header">
        <div className="sidebar-brand" title={t("sidebar.title")}>
          <AppIcon size={32} className="sidebar-logo" />
          {!sidebarCollapsed && (
            <span className="sidebar-app-name">{t("sidebar.appName")}</span>
          )}
        </div>
      </div>

      <nav className="sidebar-nav">
        {items.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveView(tab.id)}
            className={`tab-btn ${activeView === tab.id ? "active" : ""}`}
            title={sidebarCollapsed ? tab.name : undefined}
            aria-label={tab.name}
            aria-current={activeView === tab.id ? "page" : undefined}
          >
            <tab.icon className="tab-icon" />
            {!sidebarCollapsed && <span className="tab-name">{tab.name}</span>}
          </button>
        ))}
      </nav>

      <button
        type="button"
        className="sidebar-collapse-btn"
        onClick={() => setSidebarCollapsed((prev) => !prev)}
        title={toggleLabel}
        aria-label={toggleLabel}
      >
        {sidebarCollapsed ? (
          <ChevronsRight size={16} className="tab-icon" />
        ) : (
          <>
            <ChevronsLeft size={16} className="tab-icon" />
            <span className="tab-name">{t("sidebar.collapse")}</span>
          </>
        )}
      </button>

      <div className="sidebar-footer">
        <PriceStatusIndicator collapsed={sidebarCollapsed} />
        {!sidebarCollapsed && (
          <div className="sidebar-version">v{__APP_VERSION__}</div>
        )}
      </div>
    </div>
  );
};

export default Sidebar;
