import { useEffect, useState } from "react";
import './ConfirmModal.css';

export default function ConfirmModal({
  title,
  message,
  onConfirm,
  onCancel,
  // Si se pasa, el botón de confirmar queda deshabilitado hasta que el
  // usuario tipee EXACTAMENTE este texto — para acciones irreversibles
  // donde un solo click accidental sería costoso (ej. borrar todo).
  requireTypedConfirmation,
  confirmLabel = "Aceptar",
  cancelLabel = "Cancelar",
}) {
  const [typedValue, setTypedValue] = useState("");

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  const handleOverlayClick = (e) => {
    if (e.target.classList.contains("modal-overlay")) {
      onCancel();
    }
  };

  const isConfirmDisabled =
    Boolean(requireTypedConfirmation) && typedValue !== requireTypedConfirmation;

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal">
        <h2 className="modal-title">{title}</h2>
        {message && <p className="modal-message">{message}</p>}
        {requireTypedConfirmation && (
          <input
            type="text"
            className="modal-typed-confirmation-input"
            value={typedValue}
            onChange={(e) => setTypedValue(e.target.value)}
            placeholder={requireTypedConfirmation}
            autoFocus
            autoComplete="off"
            spellCheck="false"
          />
        )}
        <div className="modal-actions">
          <button
            className="accept-button"
            onClick={onConfirm}
            disabled={isConfirmDisabled}
          >
            {confirmLabel}
          </button>
          <button className="cancel-button" onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
