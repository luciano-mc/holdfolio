// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../i18n.js";
import UpdateModal from "./UpdateModal.jsx";

const renderModal = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <UpdateModal />
    </I18nextProvider>
  );

describe("UpdateModal", () => {
  let updateCallback;
  let unsubscribeSpy;
  let quitAndInstallSpy;

  beforeEach(() => {
    cleanup();
    unsubscribeSpy = vi.fn();
    quitAndInstallSpy = vi.fn();

    window.electronAPI = {
      onUpdateDownloaded: (callback) => {
        updateCallback = callback;
        return unsubscribeSpy;
      },
      quitAndInstall: quitAndInstallSpy,
    };
  });

  afterEach(() => {
    delete window.electronAPI;
    delete window.__pwned;
  });

  it("no muestra nada mientras no llegó ningún evento de actualización", () => {
    renderModal();
    expect(document.querySelector(".update-modal-overlay")).toBeNull();
  });

  it("no rompe si electronAPI no está disponible", () => {
    delete window.electronAPI;
    expect(() => renderModal()).not.toThrow();
    expect(document.querySelector(".update-modal-overlay")).toBeNull();
  });

  it("muestra la versión y las notas de la nueva release", () => {
    renderModal();
    act(() =>
      updateCallback({
        version: "1.2.0",
        releaseNotes: "<ul><li>Nueva función X</li></ul>",
      })
    );

    expect(screen.getByText(/1\.2\.0/)).toBeTruthy();
    expect(screen.getByText(/Nueva función X/)).toBeTruthy();
  });

  it("muestra un mensaje por defecto si la release no tiene notas", () => {
    renderModal();
    act(() => updateCallback({ version: "1.2.0", releaseNotes: "" }));

    expect(screen.getByText(i18n.t("updates.noNotes"))).toBeTruthy();
  });

  it("llama a quitAndInstall al hacer click en 'Actualizar ahora'", () => {
    renderModal();
    act(() => updateCallback({ version: "1.2.0", releaseNotes: "" }));

    fireEvent.click(screen.getByText(i18n.t("updates.installNow")));
    expect(quitAndInstallSpy).toHaveBeenCalledTimes(1);
  });

  it("con 'Más tarde' cierra el modal sin instalar nada", () => {
    renderModal();
    act(() => updateCallback({ version: "1.2.0", releaseNotes: "" }));

    fireEvent.click(screen.getByText(i18n.t("updates.later")));

    expect(document.querySelector(".update-modal-overlay")).toBeNull();
    expect(quitAndInstallSpy).not.toHaveBeenCalled();
  });

  it("el botón de cerrar (X) tiene el mismo efecto que 'Más tarde'", () => {
    renderModal();
    act(() => updateCallback({ version: "1.2.0", releaseNotes: "" }));

    fireEvent.click(screen.getByLabelText(i18n.t("updates.dismiss")));

    expect(document.querySelector(".update-modal-overlay")).toBeNull();
    expect(quitAndInstallSpy).not.toHaveBeenCalled();
  });

  it("se des-suscribe del evento al desmontar", () => {
    const { unmount } = renderModal();
    unmount();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });
});
