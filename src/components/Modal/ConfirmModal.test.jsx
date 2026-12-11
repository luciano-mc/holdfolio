// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ConfirmModal from "./ConfirmModal.jsx";

describe("ConfirmModal", () => {
  it("sin requireTypedConfirmation: el botón de aceptar está habilitado de entrada", () => {
    render(
      <ConfirmModal title="¿Confirmar?" onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(screen.getByText("Aceptar")).not.toBeDisabled();
  });

  it("con requireTypedConfirmation: el botón de aceptar arranca deshabilitado", () => {
    render(
      <ConfirmModal
        title="Borrar todo"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        requireTypedConfirmation="BORRAR"
      />
    );
    expect(screen.getByText("Aceptar")).toBeDisabled();
  });

  it("se habilita solo cuando el texto tipeado coincide EXACTAMENTE", () => {
    render(
      <ConfirmModal
        title="Borrar todo"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        requireTypedConfirmation="BORRAR"
      />
    );
    const input = screen.getByPlaceholderText("BORRAR");
    const button = screen.getByText("Aceptar");

    fireEvent.change(input, { target: { value: "borrar" } }); // minúsculas: no cuenta
    expect(button).toBeDisabled();

    fireEvent.change(input, { target: { value: "BORRA" } }); // incompleto
    expect(button).toBeDisabled();

    fireEvent.change(input, { target: { value: "BORRAR" } });
    expect(button).not.toBeDisabled();
  });

  it("no llama a onConfirm si se hace click estando deshabilitado", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmModal
        title="Borrar todo"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        requireTypedConfirmation="BORRAR"
      />
    );
    fireEvent.click(screen.getByText("Aceptar"));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("llama a onConfirm al hacer click una vez habilitado", () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmModal
        title="Borrar todo"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        requireTypedConfirmation="BORRAR"
      />
    );
    fireEvent.change(screen.getByPlaceholderText("BORRAR"), {
      target: { value: "BORRAR" },
    });
    fireEvent.click(screen.getByText("Aceptar"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("la tecla Escape llama a onCancel", () => {
    const onCancel = vi.fn();
    render(<ConfirmModal title="¿Confirmar?" onConfirm={vi.fn()} onCancel={onCancel} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
