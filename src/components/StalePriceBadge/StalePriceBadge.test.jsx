// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n.js";
import StalePriceBadge from "./StalePriceBadge.jsx";

const renderBadge = (symbols) =>
  render(
    <I18nextProvider i18n={i18n}>
      <StalePriceBadge symbols={symbols} />
    </I18nextProvider>
  );

describe("StalePriceBadge", () => {
  it("no renderiza nada si no hay símbolos afectados", () => {
    const { container } = renderBadge([]);
    expect(container.querySelector(".stale-price-summary-badge")).toBeNull();
  });

  it("no renderiza nada si symbols es undefined", () => {
    const { container } = renderBadge(undefined);
    expect(container.querySelector(".stale-price-summary-badge")).toBeNull();
  });

  it("muestra la cantidad de símbolos afectados", () => {
    renderBadge(["AAPL", "MONEDAFICTICIA"]);
    expect(screen.getByText(/2/)).toBeTruthy();
  });

  it("el tooltip lista los símbolos afectados por su nombre al pasar el mouse", () => {
    renderBadge(["AAPL", "MONEDAFICTICIA"]);

    fireEvent.mouseEnter(document.querySelector(".tooltip-trigger"));

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip.textContent).toContain("AAPL");
    expect(tooltip.textContent).toContain("MONEDAFICTICIA");
  });
});
