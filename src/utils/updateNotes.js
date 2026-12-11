// Convierte el HTML que llega desde GitHub (el cuerpo de la Release, ya
// renderizado a HTML a partir del Markdown original) a texto plano legible,
// preservando saltos de línea entre párrafos e ítems de lista.
//
// Deliberadamente NO se usa dangerouslySetInnerHTML en ningún lado de la
// app para mostrar esto: el contenido llega de una fuente externa (aunque
// sea tu propio repo) y nunca se inyecta directo como HTML en el DOM.
// `DOMParser` arma un documento aislado (no insertado en la página), así
// que ni ejecuta scripts ni carga imágenes — solo se usa acá para extraer
// el texto de forma segura.
export const htmlToReadableText = (html) => {
  if (!html) return "";
  try {
    const withLineBreaks = html
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/(p|h[1-6]|div)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n");
    const doc = new DOMParser().parseFromString(withLineBreaks, "text/html");
    const text = doc.body?.textContent || "";
    return text.replace(/\n{3,}/g, "\n\n").trim();
  } catch {
    return "";
  }
};
