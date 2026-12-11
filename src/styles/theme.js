// src/styles/theme.js
//
// Paleta por defecto pensada para transmitir calma: verdes salvia y azules
// suaves como base, con un terracota apagado (en vez de rojo puro) para las
// pérdidas y un lavanda apagado para los totales. Todos los tonos están
// desaturados a propósito, evitando colores puros/neón.

import { hexToHsl, hslToHex } from "../utils/color.js";

export const lightColors = {
  primary: "#6B8F82", // salvia principal
  secondary: "#A3B8AE", // salvia suave
  accent: "#C9A66B", // dorado apagado, para detalles puntuales
  background: "#F4F6F5", // fondo general, blanco con tinte salvia
  cardBg: "#FFFFFF",
  sidebarBg: "#FFFFFF",
  text: "#33403A", // carbón cálido, más suave que el negro puro
  lightText: "#74827C",
  border: "#E3E9E5",
  positive: "#5E9C82", // verde salvia para ganancias
  neutral: "#A3B8AE",
  crypto: "#5B84A6", // azul acero suave
  stocks: "#5E9C82", // mismo verde que "positive": crecimiento
  total: "#8577A8", // lavanda apagado
  negative: "#C08552", // terracota, en vez de rojo/naranja puro
  // Fijo, NO entra en CUSTOMIZABLE_COLOR_KEYS: "negative" es el color de
  // pérdida financiera (deliberadamente discreto, nunca rojo puro — ver
  // comentario de arriba) y algunas paletas lo definen en tonos cálidos
  // suaves (ej. "Olive" lo tiene en un clay/naranja bastante alegre). Para
  // una acción destructiva (borrar una transacción, un activo, "Zona de
  // Peligro") hace falta un color que SIEMPRE alarme, sin importar qué
  // paleta haya elegido el usuario — por eso es un color aparte, no una
  // de las 6 claves personalizables.
  danger: "#C0392B",
};

// Fondo principal más claro que el negro puro (evita la sensación
// "agujero negro"), con la barra lateral en un tono MÁS OSCURO que el
// contenido — al revés de un card genérico. La idea: el contenido
// principal es donde está la información, así que se trae un poco "hacia
// adelante" (más claro); la barra de navegación se deja atrás. cardBg
// (usado por modales/tooltips/menús) queda más claro que el fondo, para
// que esas superficies floten por encima — es la convención habitual en
// interfaces oscuras, ya que ahí no se puede apoyar tanto en sombras.
export const darkColors = {
  primary: "#7FA898",
  secondary: "#6D8079",
  accent: "#D3B784",
  background: "#242C28", // contenido principal
  cardBg: "#2E3833", // modales/tooltips: más claro, quedan "elevados"
  sidebarBg: "#161B19", // barra lateral: más oscura, retrocede
  text: "#E5EAE7",
  lightText: "#9FAEA8",
  border: "#3A453F",
  positive: "#7FB89C",
  neutral: "#8FA69C",
  crypto: "#7AA8C8",
  stocks: "#7FB89C",
  total: "#A497C9",
  negative: "#D19A72",
  danger: "#E0695C", // más claro que el de modo claro, para contrastar contra la tarjeta oscura
};

// Claves de color que el usuario puede personalizar desde Ajustes
export const CUSTOMIZABLE_COLOR_KEYS = [
  "primary",
  "accent",
  "positive",
  "negative",
  "crypto",
  "stocks",
];

// Saturación/luminosidad de las superficies (fondo, tarjetas, sidebar,
// bordes) para cada tema — el MATIZ (hue) se toma del color primario
// elegido, pero estos rangos de luminosidad se mantienen fijos para que el
// modo oscuro siga siendo oscuro y el claro siga siendo claro sin importar
// qué paleta esté activa.
//
// La saturación es lo que hace que una paleta "se sienta" distinta en toda
// la pantalla y no solo en los botones: con valores muy bajos (16-28%, lo
// que había antes) cualquier matiz producía un fondo casi gris y todas las
// paletas se veían casi iguales entre sí. Estos valores solo se aplican
// cuando hay un primario personalizado (una paleta o un color elegido a
// mano) — el tema por defecto usa colores de superficie fijos
// (lightColors/darkColors) y no pasa por acá, así que su aspecto no cambia.
// Las tarjetas (donde se lee el contenido) se mantienen casi neutras a
// propósito; el tinte fuerte va al fondo y a la sidebar.
const SURFACE_TONE = {
  light: {
    background: { s: 50, l: 93 },
    cardBg: { s: 26, l: 99 },
    sidebarBg: { s: 40, l: 96 },
    border: { s: 34, l: 86 },
  },
  dark: {
    background: { s: 28, l: 16 },
    cardBg: { s: 26, l: 21 },
    sidebarBg: { s: 34, l: 11 },
    border: { s: 26, l: 29 },
  },
};

// Deriva fondo/tarjetas/sidebar/borde a partir del matiz del color
// primario, para que cambiar de paleta se note en toda la pantalla — no
// solo en un puñado de botones. Se recalcula siempre desde `theme` (no se
// guardan valores fijos por paleta), así que pasar de claro a oscuro nunca
// deja un fondo con el rango de luminosidad equivocado.
export const deriveSurfaceColors = (theme, primaryHex) => {
  const { h } = hexToHsl(primaryHex);
  const tones = theme === "dark" ? SURFACE_TONE.dark : SURFACE_TONE.light;

  return Object.fromEntries(
    Object.entries(tones).map(([key, { s, l }]) => [key, hslToHex(h, s, l)])
  );
};

export const getThemeColors = (theme = "light", customColors = {}) => {
  const base = theme === "dark" ? darkColors : lightColors;
  const merged = { ...base, ...customColors };

  // Si hay un primario personalizado (de una paleta o editado a mano), el
  // fondo se tiñe levemente hacia ese mismo matiz. Si no, se usan los
  // colores de superficie fijos del tema (comportamiento sin cambios).
  if (customColors?.primary) {
    return { ...merged, ...deriveSurfaceColors(theme, customColors.primary) };
  }

  return merged;
};

export const applyThemeColors = (colors) => {
  const root = document.documentElement;

  Object.entries(colors).forEach(([key, value]) => {
    root.style.setProperty(`--${key}`, value);
  });
};
