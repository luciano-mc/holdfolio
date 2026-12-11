// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n.js";
import Sidebar from "./Sidebar.jsx";

// Aislamos la sidebar del resto del árbol de datos: no nos interesa acá
// la lógica de portfolioData, solo que el componente responda bien a sus
// props de navegación y de colapso.
let mockPortfolioData = { transactions: [], settings: {} };
vi.mock("../../context/PortfolioContext.jsx", () => ({
  usePortfolio: () => ({
    portfolioData: mockPortfolioData,
    pricesLoading: false,
  }),
}));

const renderSidebar = (props = {}) => {
  const defaultProps = {
    activeView: "overview",
    setActiveView: vi.fn(),
    sidebarCollapsed: false,
    setSidebarCollapsed: vi.fn(),
    ...props,
  };
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <Sidebar {...defaultProps} />
    </I18nextProvider>
  );
  return { ...utils, props: defaultProps };
};

describe("Sidebar", () => {
  beforeEach(() => {
    cleanup();
    mockPortfolioData = { transactions: [], settings: {} };
  });

  it("en modo expandido: muestra el nombre de la app y el texto de cada pestaña", () => {
    renderSidebar({ sidebarCollapsed: false });

    expect(document.querySelector(".sidebar-expanded")).not.toBeNull();
    expect(document.querySelector(".sidebar-collapsed")).toBeNull();
    expect(screen.getByText("Portafolio")).toBeTruthy();
    expect(screen.getByText("Resumen")).toBeTruthy();
    expect(screen.getByText("Activos")).toBeTruthy();
    expect(screen.getByText("Transacciones")).toBeTruthy();
    expect(screen.getByText("Configuración")).toBeTruthy();
  });

  it("en modo colapsado: NO renderiza el nombre de la app ni el texto de las pestañas", () => {
    renderSidebar({ sidebarCollapsed: true });

    expect(document.querySelector(".sidebar-collapsed")).not.toBeNull();
    expect(document.querySelector(".sidebar-expanded")).toBeNull();
    expect(screen.queryByText("Portafolio")).toBeNull();
    expect(screen.queryByText("Resumen")).toBeNull();
    expect(screen.queryByText("Activos")).toBeNull();
  });

  it("en modo colapsado, cada botón de pestaña conserva un title/aria-label accesible", () => {
    renderSidebar({ sidebarCollapsed: true });

    const overviewBtn = screen.getByLabelText("Resumen");
    expect(overviewBtn.getAttribute("title")).toBe("Resumen");
  });

  it("marca la pestaña activa con aria-current y la clase 'active'", () => {
    renderSidebar({ activeView: "assets" });

    const assetsBtn = screen.getByLabelText("Activos");
    expect(assetsBtn.className).toContain("active");
    expect(assetsBtn.getAttribute("aria-current")).toBe("page");

    const overviewBtn = screen.getByLabelText("Resumen");
    expect(overviewBtn.className).not.toContain("active");
    expect(overviewBtn.getAttribute("aria-current")).toBeNull();
  });

  it("al hacer click en una pestaña, llama a setActiveView con el id correcto", () => {
    const { props } = renderSidebar();

    fireEvent.click(screen.getByLabelText("Transacciones"));

    expect(props.setActiveView).toHaveBeenCalledWith("transactions");
  });

  it("al hacer click en el botón de colapsar, invierte el estado actual", () => {
    const { props } = renderSidebar({ sidebarCollapsed: false });

    fireEvent.click(screen.getByLabelText("Contraer barra lateral"));

    expect(props.setSidebarCollapsed).toHaveBeenCalledTimes(1);
    // Se llama con una función updater (prev => !prev), no con un valor
    // fijo, para no pisar un cambio de estado concurrente.
    const updater = props.setSidebarCollapsed.mock.calls[0][0];
    expect(typeof updater).toBe("function");
    expect(updater(false)).toBe(true);
    expect(updater(true)).toBe(false);
  });

  it("el botón de colapsar muestra el label correcto según el estado", () => {
    renderSidebar({ sidebarCollapsed: false });
    expect(screen.getByLabelText("Contraer barra lateral")).toBeTruthy();

    cleanup();

    renderSidebar({ sidebarCollapsed: true });
    expect(screen.getByLabelText("Expandir barra lateral")).toBeTruthy();
  });

  it("muestra el número de versión de la app solo en modo expandido", () => {
    renderSidebar({ sidebarCollapsed: false });
    expect(document.querySelector(".sidebar-version")).not.toBeNull();

    cleanup();

    renderSidebar({ sidebarCollapsed: true });
    expect(document.querySelector(".sidebar-version")).toBeNull();
  });
});

describe("Sidebar - PriceStatusIndicator", () => {
  const setNavigatorOnline = (value) => {
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value,
    });
  };

  beforeEach(() => {
    cleanup();
    setNavigatorOnline(true);
    mockPortfolioData = {
      transactions: [
        {
          id: "1",
          symbol: "AAPL",
          assetType: "stock",
          type: "buy",
          amount: 1,
          price: 100,
          date: "2024-01-01",
        },
      ],
      settings: {},
    };
  });

  afterEach(() => {
    setNavigatorOnline(true);
  });

  it("no renderiza nada si no hay activos en cartera", () => {
    mockPortfolioData = { transactions: [], settings: {} };
    renderSidebar();
    expect(document.querySelector(".price-status")).toBeNull();
  });

  it("muestra 'Sin datos' si todavía no hay precios de mercado guardados", () => {
    renderSidebar();
    expect(screen.getByText("Sin datos")).toBeTruthy();
  });

  it("muestra 'Sin conexión' cuando navigator.onLine es false, sin importar marketPricesMeta", () => {
    setNavigatorOnline(false);
    mockPortfolioData = {
      ...mockPortfolioData,
      settings: {
        marketPricesMeta: { timestamp: Date.now(), stocksOk: true, cryptoOk: true },
      },
    };
    renderSidebar();
    expect(screen.getByText("Sin conexión")).toBeTruthy();
  });

  it("pasa de 'Sin conexión' a un estado normal al disparar el evento 'online'", () => {
    setNavigatorOnline(false);
    mockPortfolioData = {
      ...mockPortfolioData,
      settings: {
        marketPricesMeta: { timestamp: Date.now(), stocksOk: true, cryptoOk: true },
      },
    };
    renderSidebar();
    expect(screen.getByText("Sin conexión")).toBeTruthy();

    act(() => {
      setNavigatorOnline(true);
      window.dispatchEvent(new Event("online"));
    });

    expect(screen.queryByText("Sin conexión")).toBeNull();
  });
});
