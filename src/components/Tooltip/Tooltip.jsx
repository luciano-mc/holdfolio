// src/components/Tooltip.jsx
//
// El bubble del tooltip se renderiza vía Portal directo a <body>, en vez
// de como hijo normal del trigger. Motivo: cualquier ancestro con
// overflow:hidden/auto/scroll (como el contenedor con scroll horizontal
// de una tabla) recorta a sus descendientes posicionados con
// position:absolute sin importar el z-index — es una regla de CSS, no
// algo que se pueda arreglar subiendo el z-index. Portalear a <body> y
// posicionar con `position: fixed` (coordenadas calculadas a mano a
// partir del trigger) evita ese recorte en cualquier contexto donde se
// use el tooltip, presente o futuro.
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./Tooltip.css";

const GAP = 8;

const computeCoords = (triggerEl, position) => {
  const rect = triggerEl.getBoundingClientRect();

  switch (position) {
    case "bottom":
      return {
        top: rect.bottom + GAP,
        left: rect.left + rect.width / 2,
        transform: "translateX(-50%)",
      };
    case "left":
      return {
        top: rect.top + rect.height / 2,
        left: rect.left - GAP,
        transform: "translate(-100%, -50%)",
      };
    case "right":
      return {
        top: rect.top + rect.height / 2,
        left: rect.right + GAP,
        transform: "translateY(-50%)",
      };
    case "top":
    default:
      return {
        top: rect.top - GAP,
        left: rect.left + rect.width / 2,
        transform: "translate(-50%, -100%)",
      };
  }
};

const Tooltip = ({ children, text, position = "top" }) => {
  const triggerRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState(null);

  const show = () => {
    if (triggerRef.current) {
      setCoords(computeCoords(triggerRef.current, position));
    }
    setVisible(true);
  };

  const hide = () => setVisible(false);

  return (
    <>
      <span
        ref={triggerRef}
        className="tooltip-trigger"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>
      {visible &&
        coords &&
        createPortal(
          <div
            role="tooltip"
            className="tooltip-portal-text"
            style={{ top: coords.top, left: coords.left, transform: coords.transform }}
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
};

export default Tooltip;
