// src/components/Sidebar/AppIcon.jsx
//
// Versión vectorial del ícono de la app para uso DENTRO de la interfaz
// (sidebar). A diferencia del ícono de la app a nivel de sistema operativo
// (taskbar/dock/instalador, en build-resources/icon.*), que es un bitmap
// fijo por una limitación real de los sistemas operativos (no se puede
// re-temear en vivo), este SVG usa `var(--primary)` y `var(--accent)` —
// así combina automáticamente con la paleta de colores que el usuario
// elija en Configuración, sin necesidad de generar ni cambiar ningún
// archivo. Mismo monograma ("P" geométrica) que build-resources/icon.*,
// para que el ícono de la app y el logo del sidebar sean la misma marca
// vista en dos formatos distintos, no dos diseños que coinciden por
// casualidad.
const AppIcon = ({ size = 32, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    className={className}
    role="img"
    aria-label="Portafolio"
  >
    <rect width="100" height="100" rx="22" fill="var(--primary)" />

    {/* Panza de la "P": rectángulo redondeado grande */}
    <rect x="29" y="25" width="39" height="29" rx="9" fill="#F6F1E7" />
    {/* Asta: tapa el borde izquierdo de la panza (lo deja recto) y sigue hacia abajo */}
    <rect x="29" y="25" width="11" height="50" rx="3" fill="#F6F1E7" />
    {/* Contraforma (hueco) de la panza, en el color de fondo */}
    <rect x="43" y="29" width="21.5" height="21.5" rx="6" fill="var(--primary)" />

    {/* Acento de marca */}
    <circle cx="46.5" cy="72.5" r="3.3" fill="var(--accent)" />
  </svg>
);

export default AppIcon;
