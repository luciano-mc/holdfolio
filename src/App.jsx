import { useState, useEffect, lazy, Suspense } from "react";
import { usePortfolio } from './context/PortfolioContext.jsx';
import Sidebar from "./components/Sidebar/Sidebar.jsx";
import Loader from './components/Loader/Loader.jsx';
import UpdateModal from "./components/UpdateModal/UpdateModal.jsx";
import "./i18n.js";
import "./styles/App.css";

// Code splitting a nivel de página: cada vista se carga en su propio chunk,
// bajo demanda. Es la frontera natural de división en esta app (no hay
// router, pero la navegación por pestañas cumple el mismo rol). El mayor
// beneficio es para Assets y Transactions/Settings, que recién se descargan
// cuando el usuario realmente las visita — Dashboard (la vista inicial)
// sigue yendo en el chunk principal porque se necesita de entrada siempre.
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard.jsx"));
const Assets = lazy(() => import("./pages/Assets/Assets.jsx"));
const Transactions = lazy(() => import("./pages/Transactions/Transactions.jsx"));
const Settings = lazy(() => import("./pages/Settings/Settings.jsx"));

const SIDEBAR_COLLAPSED_KEY = "portafolio:sidebarCollapsed";

const InvestmentPortfolio = () => {
  // Preferencia de UI (no es dato del portafolio, así que no pasa por la
  // capa de persistencia de IndexedDB) — se recuerda entre sesiones vía
  // localStorage, con fallback seguro si el valor guardado no es válido.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [ activeView, setActiveView ] = useState("overview");
  const { portfolioData } = usePortfolio();

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // localStorage puede no estar disponible (modo privado, etc.); no es
      // crítico perder esta preferencia puntual.
    }
  }, [sidebarCollapsed]);

  if (!portfolioData || !portfolioData.portfolioSummary) {
    return <Loader />;
  }

  const renderView = () => {
    switch (activeView) {
      case "overview":
        return <Dashboard />;
      case "assets":
        return <Assets />;
      case "transactions":
        return <Transactions />;
      case "settings":
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="main-container">
      <UpdateModal />
      <Sidebar
        activeView={activeView}
        setActiveView={setActiveView}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
      />
      <div className="content-container">
        <Suspense fallback={<Loader />}>{renderView()}</Suspense>
      </div>
    </div>
  );
};

export default InvestmentPortfolio;
