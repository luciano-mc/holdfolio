// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import AssetTableAddForm from "./AssetTableAddForm.jsx";

vi.mock("../../context/PortfolioContext.jsx", () => ({
  usePortfolio: () => ({
    portfolioData: {
      assets: { stocks: [], cryptocurrencies: [] },
      settings: { currency: "USD" },
    },
    processTransaction: vi.fn(),
  }),
}));

vi.mock("../../api/api.js", () => ({
  fetchMarketPrices: vi.fn(),
  fetchExchangeRates: vi.fn(async () => ({ USD: 1 })),
  FALLBACK_EXCHANGE_RATES: { USD: 1 },
}));

import { fetchMarketPrices } from "../../api/api.js";

const notFound = () =>
  Promise.resolve({ stocks: {}, cryptocurrencies: {}, meta: {} });

const found = (symbol) =>
  Promise.resolve({
    stocks: {},
    cryptocurrencies: { [symbol]: { name: symbol, currentPrice: 100 } },
    meta: {},
  });

describe("AssetTableAddForm — verificación de símbolo al cargarlo", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("muestra el aviso de 'no encontrado' al perder el foco con un símbolo sin cotización", async () => {
    fetchMarketPrices.mockImplementation(notFound);
    render(<AssetTableAddForm onCancel={() => {}} />);

    const symbolInput = screen.getByPlaceholderText("Símbolo");
    fireEvent.change(symbolInput, { target: { value: "ACCIONFICTICIA" } });
    fireEvent.blur(symbolInput);

    await waitFor(() =>
      expect(screen.getByText(/No encontramos cotización/i)).toBeTruthy()
    );
  });

  it("no muestra ningún aviso cuando el símbolo sí tiene cotización", async () => {
    fetchMarketPrices.mockImplementation(() => found("BTC"));
    render(<AssetTableAddForm onCancel={() => {}} />);

    const symbolInput = screen.getByPlaceholderText("Símbolo");
    fireEvent.change(symbolInput, { target: { value: "BTC" } });
    fireEvent.blur(symbolInput);

    await waitFor(() => expect(fetchMarketPrices).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/No encontramos cotización/i)).toBeNull();
  });

  it("al seguir tipeando después de un 'no encontrado', el aviso desaparece", async () => {
    fetchMarketPrices.mockImplementation(notFound);
    render(<AssetTableAddForm onCancel={() => {}} />);

    const symbolInput = screen.getByPlaceholderText("Símbolo");
    fireEvent.change(symbolInput, { target: { value: "ACCIONFICTICIA" } });
    fireEvent.blur(symbolInput);
    await waitFor(() =>
      expect(screen.getByText(/No encontramos cotización/i)).toBeTruthy()
    );

    fireEvent.change(symbolInput, { target: { value: "ACCIONFICTICIA2" } });

    expect(screen.queryByText(/No encontramos cotización/i)).toBeNull();
  });

  it("ignora una respuesta tardía que ya no corresponde al símbolo actual (condición de carrera)", async () => {
    let resolveFirst;
    fetchMarketPrices
      .mockImplementationOnce(
        () => new Promise((resolve) => { resolveFirst = resolve; })
      )
      .mockImplementationOnce(() => found("BTC"));

    render(<AssetTableAddForm onCancel={() => {}} />);
    const symbolInput = screen.getByPlaceholderText("Símbolo");

    // Primer chequeo: símbolo inventado, pero su respuesta queda "colgada".
    fireEvent.change(symbolInput, { target: { value: "ACCIONFICTICIA" } });
    fireEvent.blur(symbolInput);

    // El usuario corrige antes de que llegue esa respuesta, y dispara un
    // segundo chequeo que sí resuelve.
    fireEvent.change(symbolInput, { target: { value: "BTC" } });
    fireEvent.blur(symbolInput);
    await waitFor(() => expect(fetchMarketPrices).toHaveBeenCalledTimes(2));

    // Ahora resolvemos la primera respuesta (tardía) con "no encontrado".
    resolveFirst(await notFound());

    // Si no hubiera guardia de carrera, esto pisaría el resultado bueno.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(screen.queryByText(/No encontramos cotización/i)).toBeNull();
  });
});
