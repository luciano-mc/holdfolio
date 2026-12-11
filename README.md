# Portafolio — App de escritorio local

Aplicación de escritorio para llevar tu portafolio personal de inversiones
(acciones y criptomonedas). **Todos los datos se guardan localmente en tu
equipo** (IndexedDB, dentro de la carpeta de datos de la app). Las únicas
llamadas de red que hace la aplicación son para obtener:

- Precios de criptomonedas (CoinGecko, gratis, sin API key).
- Precios de acciones (Stooq, gratis, sin API key).
- Tasas de cambio de divisas (open.er-api.com, gratis, sin API key).

No se envía ningún dato de tu portafolio a ningún servidor: esas llamadas
solo *leen* precios de mercado con el símbolo del activo, nada más.

## Tecnologías

- React 19 + Vite
- Electron (empaquetado de escritorio para Windows/macOS/Linux)
- IndexedDB (persistencia 100% local)
- i18next (español / inglés)
- Recharts (gráficos)

## Desarrollo

Instala las dependencias:

```bash
npm install
```

### Tests

```bash
npm run test        # corre la suite una vez
npm run test:watch  # modo watch, para desarrollo
```

La suite cubre la lógica de cálculo financiero (costo promedio y ganancia
realizada FIFO), el reducer del portafolio y la validación de copias de
seguridad — la lógica con más impacto si se rompe silenciosamente.

### Opción A — Solo en el navegador (rápido, para iterar en la interfaz)

```bash
npm run dev
```

Abre `http://localhost:5173`. En este modo, las llamadas a las APIs de
precios pasan por un proxy de Vite (configurado en `vite.config.js`) para
evitar problemas de CORS del navegador.

### Opción B — Como app de escritorio (Electron), en modo desarrollo

```bash
npm run electron:dev
```

Esto levanta Vite y abre una ventana de Electron apuntando a él, con
DevTools abiertas. En este modo las llamadas de red las hace el proceso
principal de Electron (sin restricciones de CORS).

## Empaquetar la app de escritorio (instalador)

```bash
npm run electron:build
```

Genera el instalador para tu sistema operativo en la carpeta `release/`
(`.exe` en Windows, `.dmg` en macOS, `.AppImage` en Linux). Ejecuta este
comando en cada sistema operativo para el que quieras generar el instalador
correspondiente (electron-builder no hace *cross-compiling* completo entre
todos los sistemas sin configuración adicional).

En Windows, el instalador es de tipo **wizard clásico** (no "one-click"):
te va a preguntar la carpeta de instalación y va a crear accesos directos
en el Escritorio y el Menú Inicio — usá ese acceso directo para abrir la
app después, no el instalador (`Portafolio Setup x.x.x.exe`), que solo se
usa una vez.

Si solo quieres probar el empaquetado sin generar el instalador final:

```bash
npm run electron:build:dir
```

## Releases (auto-actualización)

Cada push a **`main`** dispara `.github/workflows/release.yml`: corre lint +
tests y, si pasan, compila el instalador de Windows y lo publica como GitHub
Release. No hace falta subir ningún número de versión a mano.

- **Versión automática:** `MAJOR.MINOR` salen de `"version"` en `package.json`
  (hoy `1.0`) y el último número es el de corrida del workflow, que sube solo
  (`1.0.1`, `1.0.2`, ...). Para marcar un salto grande, cambiá a mano el
  `package.json` a `1.1.0`: las próximas serán `1.1.N`. El `package.json` del
  repo no se modifica automáticamente.
- **Notas de la versión:** se arman con los títulos de los commits desde la
  release anterior. Es lo que la app muestra en el modal de novedades, así que
  conviene escribir commits descriptivos.
- **Docs no publican:** un push que solo toca archivos `.md` no genera release.
- **En la app instalada:** al abrirse (a los ~10 s) consulta si hay una
  versión nueva, la descarga y muestra un modal con las novedades y dos
  opciones: **Actualizar ahora** (instala en silencio y reabre la app) o
  **Más tarde** (vuelve a preguntar la próxima vez que se abra). También se
  puede forzar desde **Configuración → Actualizaciones**.
- **Rama `dev`:** cada push corre solo lint + tests (`ci.yml`), nunca publica.
  Es opcional: se puede trabajar directo en `main`.

### Configuración necesaria (una sola vez)

- **El repo de GitHub debe ser público.** La app instalada consulta las
  releases de forma anónima; con un repo privado haría falta embeber un token
  en la app. No hay secretos en el código (la clave de CoinGecko la carga cada
  usuario en Configuración).
- **Permisos de Actions:** `Settings → Actions → General → Workflow
  permissions` → **"Read and write permissions"**. Sin esto, la publicación
  falla por permisos.
- **Usuario/repo:** no se configuran en `package.json`; `electron-builder` los
  toma del remoto `origin` del repo.
- **SmartScreen:** el instalador no está firmado digitalmente, así que Windows
  muestra un aviso en la primera instalación ("Más información" → "Ejecutar de
  todas formas"). Las actualizaciones posteriores funcionan igual.

## Copia de seguridad

En **Preferencias → Copia de seguridad** podés exportar todos tus datos
(transacciones y configuración) a un archivo `.json`, o importar una copia
anterior. Es la única forma de "salida" de datos de la app y es 100% local:
usa los diálogos nativos del sistema operativo, sin tocar la red. Importar
un archivo **reemplaza por completo** los datos actuales (se pide
confirmación antes de hacerlo).

## Estructura relevante

```
electron/
  main.cjs      → proceso principal: crea la ventana y gestiona las
                  peticiones de red hacia las APIs de precios
  preload.cjs   → puente seguro entre el proceso principal y la interfaz
src/
  api/api.js             → única capa que llama a APIs externas
  utils/http.js          → detecta si corre en Electron o en navegador; retry con backoff
  utils/db.js            → persistencia local (IndexedDB) + migraciones de esquema
  utils/backup.js        → exportar/importar copia de seguridad (JSON)
  utils/updateNotes.js   → convierte el changelog de una release (HTML) a texto plano
  context/
    portfolioMetrics.js  → cálculos puros: FIFO, XIRR, PRICE_SOURCE (live/manual/stale)
    portfolioReducer.js  → reducer del estado global
  styles/colorPalettes.js → paletas de color predefinidas (ver comentarios sobre
                             legibilidad en modo claro/oscuro antes de agregar una nueva)
  components/
    AssetTable/ManualPriceCell.jsx → badge + edición inline del precio manual
    StalePriceBadge/               → aviso en los totales con activos sin precio en vivo
    UpdateModal/                   → modal de "nueva versión disponible"
  pages/Settings/        → configuración: moneda, idioma, tema, colores, backup, updates
```

## Seguridad

- El proceso renderer corre con `contextIsolation`, `sandbox` y sin
  `nodeIntegration`; nunca hace `fetch` directo a internet. Todas las
  llamadas de red pasan por el proceso principal, que valida el host contra
  una whitelist explícita antes de cada request.
- Content-Security-Policy aplicada a nivel de sesión, restringida a los
  mismos hosts de la whitelist de red.
- Sin ventanas emergentes ni navegación fuera del propio contenido de la
  app.

## Notas sobre los precios

- Las acciones se consultan primero en Stooq, asumiendo mercado de EE. UU.
  (sufijo `.us`) si el símbolo no trae ya uno (por ejemplo, `AAPL` →
  `aapl.us`). Para tickers de otros mercados podés escribir el símbolo
  completo tal como lo usa Stooq (ej. `SAN.MC`). Si Stooq no resuelve un
  símbolo (o falla por completo), se prueba como respaldo el endpoint
  público de Yahoo Finance — sin necesitar ninguna clave.
- Las criptomonedas se resuelven por símbolo usando el buscador de
  CoinGecko, priorizando la moneda de mayor capitalización de mercado con
  ese ticker (evita elegir por error una moneda muerta o irrelevante que
  comparta símbolo con una conocida).
- Los precios se refrescan automáticamente cada 5 minutos mientras la app
  está abierta, y cada vez que agregás o eliminás una transacción. Si no
  hay conexión, se sigue mostrando el último precio conocido guardado
  localmente, y un indicador en la barra lateral avisa que los precios
  están desactualizados (incluyendo detección inmediata de "sin conexión"
  a nivel de sistema operativo, no solo cuando falla el próximo intento).
- **Si un símbolo no tiene cotización en ningún proveedor** (ticker sin
  cobertura, o escrito mal), la app nunca lo muestra en silencio como si
  fuera un precio en vivo: se marca con un badge ("Manual" o "Sin
  cotización", según corresponda) en la tabla de Activos, con un tooltip
  explicando qué significa, y un lápiz para cargar el precio a mano. Los
  totales agregados (Valor Total, Ganancia Latente Total) muestran un
  aviso compacto cuando incluyen algún activo en ese estado, con un
  tooltip que lista cuáles. Al perder el foco del campo Símbolo en el
  formulario de alta, además, se verifica en el momento si tiene
  cotización, para detectar un typo o avisar de la falta de cobertura
  antes de guardar la transacción.
- CoinGecko y los proveedores de acciones cachean en IndexedDB los
  símbolos que no resuelven (24hs para acciones, 1 día para cripto), para
  no volver a pedirlos en cada ciclo de refresh. Un símbolo solo se marca
  como "no encontrado" cuando el proveedor respondió explícitamente que no
  lo tiene — nunca por una falla de red, que podría bloquear un ticker
  válido por un corte de conexión momentáneo.

## Personalización visual

En **Configuración → Apariencia** se puede elegir tema claro/oscuro y una
paleta de color entre 4 predefinidas (Olive, Golden, Sand, Twilight) o
personalizar cada una de las 6 claves de color por separado (`primary`,
`accent`, `positive`, `negative`, `crypto`, `stocks`).

- **Cada paleta tiene una variante clara y una oscura.** Al alternar el
  tema, si los colores actuales son los de una paleta predefinida, se
  pasa automáticamente a la variante de esa paleta para el tema nuevo; si
  fueron personalizados a mano, se respetan tal cual.
- El matiz de `primary` también tiñe el fondo, las tarjetas y la barra
  lateral (ver `deriveSurfaceColors` en `src/styles/theme.js`), que es lo
  que hace que cada paleta se sienta distinta en toda la pantalla y no
  solo en los botones. El tema por defecto no pasa por esta derivación.
- `danger` (rojo de alarma, para borrar datos, la Zona de Peligro y los
  toasts de error) es un color **fijo, separado de `negative`**: `negative`
  es el color de pérdida financiera y algunas paletas lo definen en tonos
  cálidos suaves a propósito, mientras que una acción destructiva siempre
  tiene que alarmar sin importar la paleta elegida.
- Ver los comentarios en `src/styles/colorPalettes.js` antes de agregar o
  editar una paleta: explican las restricciones de legibilidad (los
  colores se usan como fondo de botones con texto blanco y como texto
  sobre tarjetas claras y oscuras) y hay tests automáticos que las
  verifican para cada paleta en ambos temas.

## Tablas

Las tablas de **Activos** y de **Transacciones** se pueden ordenar
haciendo click en el encabezado de cualquier columna (un segundo click
invierte el orden).

## Notas sobre la moneda

- El precio que cargás en una transacción se interpreta siempre en la
  moneda que tengas seleccionada en Preferencias **en ese momento**, y se
  guarda de forma normalizada internamente. Si más adelante cambiás de
  moneda predeterminada, todo se recalcula automáticamente para mostrarse
  de forma consistente.
- Los precios de mercado (acciones y cripto) llegan en dólares desde las
  APIs de origen y se convierten a tu moneda elegida usando la tasa de
  cambio más reciente disponible.
