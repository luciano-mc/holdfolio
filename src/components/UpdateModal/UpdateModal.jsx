import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Sparkles, X } from "lucide-react";
import { htmlToReadableText } from "../../utils/updateNotes.js";
import "./UpdateModal.css";

// A diferencia del resto de los avisos "silenciosos" de la app (precios,
// tasas de cambio), este SÍ interrumpe con un modal: instalar una
// actualización es una decisión que vale la pena que el usuario tome de
// forma consciente (implica reiniciar la app), no algo para mostrar de
// paso en una esquina.
const UpdateModal = () => {
  const { t } = useTranslation();
  const [update, setUpdate] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!window.electronAPI?.onUpdateDownloaded) return undefined;

    const unsubscribe = window.electronAPI.onUpdateDownloaded((info) => {
      setUpdate(info);
      setDismissed(false);
    });

    return unsubscribe;
  }, []);

  if (!update || dismissed) return null;

  const notes = htmlToReadableText(update.releaseNotes);

  const handleInstallNow = () => {
    setInstalling(true);
    window.electronAPI.quitAndInstall();
  };

  return (
    <div className="update-modal-overlay" role="dialog" aria-modal="true">
      <div className="update-modal">
        <div className="update-modal-header">
          <Sparkles size={20} className="update-modal-icon" />
          <h2 className="update-modal-title">
            {t("updates.modalTitle", { version: update.version })}
          </h2>
          <button
            className="update-modal-close"
            onClick={() => setDismissed(true)}
            aria-label={t("updates.dismiss")}
            disabled={installing}
          >
            <X size={16} />
          </button>
        </div>

        <div className="update-modal-body">
          {notes ? (
            <p className="update-modal-notes">{notes}</p>
          ) : (
            <p className="update-modal-notes update-modal-notes-empty">
              {t("updates.noNotes")}
            </p>
          )}
        </div>

        <div className="update-modal-actions">
          <button className="update-modal-primary" onClick={handleInstallNow} disabled={installing}>
            {installing ? t("updates.installing") : t("updates.installNow")}
          </button>
          <button
            className="update-modal-secondary"
            onClick={() => setDismissed(true)}
            disabled={installing}
          >
            {t("updates.later")}
          </button>
        </div>
        <p className="update-modal-hint">{t("updates.laterHint")}</p>
      </div>
    </div>
  );
};

export default UpdateModal;
