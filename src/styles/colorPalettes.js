// src/styles/colorPalettes.js
//
// Paletas predefinidas para las claves de color personalizables
// (CUSTOMIZABLE_COLOR_KEYS en theme.js). Todas siguen el mismo criterio que
// la paleta por defecto de la app: tonos desaturados, sin colores puros/neón,
// y "positive"/"negative" se mantienen en la familia verde/tierra en todas
// las paletas (convención financiera: verde = ganancia), evitando
// deliberadamente cualquier rojo fuerte incluso para "negative".
//
// Dentro de cada paleta, las 6 claves usan matices (hues) DELIBERADAMENTE
// distintos entre sí — nada de repetir el mismo tono en "stocks" y
// "positive", o en "crypto" y "primary" — para que cada paleta se sienta
// como un conjunto de colores completo, no dos o tres tonos repetidos.
//
// CADA PALETA TIENE DOS VARIANTES: `colors.light` y `colors.dark`. Los
// colores personalizables se aplican tal cual (getThemeColors en theme.js
// no ajusta brillo por tema), así que el ajuste se hace acá, a mano:
//  - Modo claro: la tarjeta es casi blanca (L≈99%) → los colores tienen
//    que ser medios/oscuros para contrastar; un pastel (L>75%) se pierde.
//  - Modo oscuro: la tarjeta ronda L≈20% → los colores tienen que ser
//    medios/claros; un azul marino (L<20%) se funde con el fondo.
// Esto permite acercarse bastante más a los colores de referencia que con
// un único valor "de compromiso" que quedaba tibio en los dos temas.
//
// Restricción importante: primary, positive, negative y crypto se usan
// como FONDO de botones con texto blanco (Guardar, Compra/Venta/Dividendo),
// así que no pueden ser demasiado claros ni siquiera en modo oscuro
// (límite práctico L≈55%, contraste con blanco ≳3:1). accent y stocks solo
// se usan como color de texto/ícono/gráfico, por eso ahí sí pueden irse a
// tonos bastante más claros en oscuro.
//
// Además, el matiz de `primary` tiñe el fondo, las tarjetas y la sidebar
// (ver deriveSurfaceColors en theme.js) — es lo que hace que cada paleta
// "se sienta" distinta en toda la pantalla y no solo en los botones, así
// que el matiz de primary se elige también con eso en mente (ej. Golden
// va hacia el dorado y no hacia el verde salvia, para no parecerse a Olive).
export const COLOR_PALETTES = [
  {
    // "Olive" (olive-leaf/black-forest/cornsilk/sunlit-clay/copperwood):
    // bosque de olivos y barro cocido. Literales donde ya funcionaban:
    // olive-leaf (primary) y copperwood (accent) en modo claro. El resto
    // se reconstruye conservando el matiz de origen: black-forest (L=15%)
    // y cornsilk (L=94%) no sirven tal cual en ningún tema, pero su matiz
    // se usa para "positive" y "stocks". Esta combinación no traía ningún
    // tono frío, así que "crypto" es un azul pizarra sumado a propósito.
    id: "olive",
    nameKey: "olive",
    colors: {
      light: {
        primary: "#606C38", // olive-leaf, literal
        accent: "#BC6C25", // copperwood, literal
        positive: "#31723C", // verde profundo, bien separado del olivo del primary
        negative: "#B28A38", // arcilla tostada (matiz de sunlit-clay, más oscura para sostener texto blanco)
        crypto: "#3F6C8D", // azul pizarra — contraste frío deliberado
        stocks: "#928A1C", // mostaza oliva (matiz de cornsilk, oscurecido)
      },
      dark: {
        primary: "#889D43", // olive-leaf aclarado hasta donde aguanta texto blanco encima
        accent: "#D27641", // copperwood aclarado
        positive: "#48994F",
        negative: "#B28A38", // sunlit-clay, oscurecido para sostener el texto blanco del botón de Venta
        crypto: "#5C94BC",
        stocks: "#E4DB58", // acá sí: un crema-dorado claro, como el cornsilk original
      },
    },
  },
  {
    // "Golden" (tea-green/beige/cornsilk/papaya-whip/light-bronze): hora
    // dorada. Casi todos los tonos de origen son pasteles de L 76-94%,
    // pensados como fondo y no como color de ícono, así que se
    // reconstruyen conservando matiz. light-bronze (L=64%) es el único
    // que sirve literal — y solo en modo oscuro; sobre la tarjeta casi
    // blanca del modo claro le faltaba contraste (2.2:1), se oscurece ahí.
    // El "primary" va hacia el dorado (no el verde salvia de tea-green)
    // para que las superficies derivadas salgan crema-doradas y esta
    // paleta no se parezca a Olive.
    id: "golden",
    nameKey: "golden",
    colors: {
      light: {
        primary: "#8D7B35", // dorado apagado
        accent: "#BF8040", // light-bronze, oscurecido para contrastar sobre tarjeta clara
        positive: "#568240", // verde salvia (matiz de tea-green)
        negative: "#AC5C39", // terracota (matiz de papaya-whip)
        crypto: "#5378A2", // azul contraste (no había tonos fríos)
        stocks: "#4F876B", // verde té/teal, separado del positive
      },
      dark: {
        primary: "#B0983B",
        accent: "#D4A373", // light-bronze, literal
        positive: "#66A249",
        negative: "#C7714D",
        crypto: "#6991BF",
        stocks: "#74B494",
      },
    },
  },
  {
    // "Sand" (parchment/dust-grey/linen/powder-petal/almond-silk): los
    // cinco tonos de origen son neutros muy pálidos (L 76-92%) y caen
    // todos en un rango de matiz angosto (22°-31°). No hay ninguno
    // utilizable literal como color de ícono, así que se reconstruyen
    // conservando esa familia cálida y se separan entre sí más por
    // luminosidad/saturación que por matiz. No traía verde ni azul: se
    // suman "positive" y "crypto" como contraste deliberado.
    id: "sand",
    nameKey: "sand",
    colors: {
      light: {
        primary: "#854B32", // terracota profundo (matiz de almond-silk)
        accent: "#AC785D", // arena rosada (matiz de powder-petal)
        positive: "#5D814B", // verde salvia
        negative: "#A64C3A", // arcilla rojiza, sin cruzar a rojo puro
        crypto: "#597A91", // azul polvo
        stocks: "#B68920", // caramelo dorado (matiz de linen), el más saturado del conjunto
      },
      dark: {
        primary: "#AB6E3F",
        accent: "#CBA886", // acá sí, cerca de dust-grey/almond-silk originales
        positive: "#6A9852",
        negative: "#C2695B",
        crypto: "#7499B4",
        stocks: "#D2A456",
      },
    },
  },
  {
    // "Twilight" (ink-black/prussian-blue/regal-navy/school-bus-yellow/
    // gold): noche cerrada y luces doradas. En modo claro, regal-navy
    // (#003566) sirve LITERAL como primary (L=20% contra tarjeta casi
    // blanca: contraste 12:1). En modo oscuro esos mismos azules se
    // funden con el fondo (L 4-20% contra una tarjeta que ronda L=20%),
    // así que ahí se usa una variante clara del mismo matiz, y
    // school-bus-yellow (#FFC300) pasa a ser el accent literal. school-bus-
    // yellow y gold eran casi el mismo matiz (4° de diferencia): se usa
    // uno y "stocks" es un cobre cálido en vez de un segundo dorado.
    id: "twilight",
    nameKey: "twilight",
    colors: {
      light: {
        primary: "#003566", // regal-navy, literal
        accent: "#C28800", // school-bus-yellow oscurecido (el amarillo puro no contrasta sobre fondo claro)
        positive: "#34795C", // esmeralda apagado (no había verde)
        negative: "#855932", // bronce apagado
        crypto: "#277E9B", // azul cielo profundo
        stocks: "#BE5937", // cobre
      },
      dark: {
        primary: "#4385D0", // matiz de regal-navy, aclarado
        accent: "#FFC300", // school-bus-yellow, literal
        positive: "#469B77",
        negative: "#A4773D",
        crypto: "#37A1A4", // cian profundo — separado del azul del primary
        stocks: "#D86F5A",
      },
    },
  },
];

// Colores de una paleta para un tema dado (cada paleta tiene una variante
// clara y una oscura — ver el comentario de arriba sobre por qué).
export const getPaletteColors = (palette, theme = "light") =>
  palette.colors[theme === "dark" ? "dark" : "light"];


// Detecta qué paleta predefinida (si alguna) coincide EXACTAMENTE con los
// colores actuales para el tema dado. Devuelve "default" si no hay colores
// personalizados, "custom" si hay colores que no coinciden con ninguna
// paleta (ej. el usuario ajustó uno a mano).
export const findMatchingPaletteId = (customColors, paletteKeys, theme = "light") => {
  if (!customColors || Object.keys(customColors).length === 0) return "default";

  const normalize = (hex) => (hex || "").toLowerCase();

  const match = COLOR_PALETTES.find((palette) => {
    const variant = getPaletteColors(palette, theme);
    return paletteKeys.every(
      (key) => normalize(customColors[key]) === normalize(variant[key])
    );
  });

  return match ? match.id : "custom";
};

// Al cambiar de tema claro↔oscuro: si los colores actuales son EXACTAMENTE
// los de una paleta predefinida (en el tema de origen), se reemplazan por
// la variante de esa misma paleta para el tema nuevo — si no, el usuario
// pasaría a modo oscuro con los colores pensados para modo claro. Si los
// colores son personalizados (no coinciden con ninguna paleta), se dejan
// tal cual: fueron una decisión explícita del usuario y no se pisan.
export const swapPaletteForTheme = (customColors, paletteKeys, fromTheme, toTheme) => {
  const id = findMatchingPaletteId(customColors, paletteKeys, fromTheme);
  if (id === "default" || id === "custom") return customColors;

  const palette = COLOR_PALETTES.find((p) => p.id === id);
  return { ...customColors, ...getPaletteColors(palette, toTheme) };
};
