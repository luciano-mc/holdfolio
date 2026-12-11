import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

const ICONS = {
  success: CheckCircle2,
  error: AlertTriangle,
  warning: AlertTriangle,
  info: Info,
};

const Toast = ({ message, type = "success", onClose }) => {
  const Icon = ICONS[type] || Info;

  return (
    <div className={`toast toast-${type}`} role="status">
      <Icon size={18} className="toast-icon" />
      <span className="toast-message">{message}</span>
      <button className="toast-close" onClick={onClose} aria-label="Cerrar">
        <X size={14} />
      </button>
    </div>
  );
};

export default Toast;
