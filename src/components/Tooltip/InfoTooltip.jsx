// src/components/Tooltip/InfoTooltip.jsx
import { HelpCircle } from "lucide-react";
import Tooltip from "./Tooltip.jsx";
import "./InfoTooltip.css";

// Ícono "(?)" chiquito para usar al lado de una etiqueta o encabezado,
// que muestra una explicación breve al pasar el mouse. Es un envoltorio
// fino sobre el Tooltip genérico, para no repetir el ícono + estilos en
// cada lugar donde se necesite.
const InfoTooltip = ({ text, position = "bottom" }) => (
  <Tooltip text={text} position={position}>
    <HelpCircle className="info-tooltip-icon" aria-hidden="true" />
  </Tooltip>
);

export default InfoTooltip;
