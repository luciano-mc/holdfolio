import { useState, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { usePortfolio, DEFAULT_PRICE_REFRESH_MINUTES } from "../../context/PortfolioContext.jsx";
import { useToast } from "../../components/Toast/ToastContext.jsx";
import {
  Settings as IconSettings,
  Globe,
  DollarSign,
  Eye,
  Moon,
  Sun,
  Palette,
  RotateCcw,
  Download,
  Upload,
  RefreshCw,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import { currencies, languages } from "./SettingsOptions.js";
import { CUSTOMIZABLE_COLOR_KEYS, getThemeColors, applyThemeColors } from "../../styles/theme.js";
import {
  COLOR_PALETTES,
  findMatchingPaletteId,
  getPaletteColors,
  swapPaletteForTheme,
} from "../../styles/colorPalettes.js";
import { formatRelativeTimeShort, formatDateTime } from "../../utils/functions.js";
import ConfirmModal from "../../components/Modal/ConfirmModal.jsx";
import "./Settings.css";

const COLOR_FIELD_LABELS = {
  primary: "colorPrimary",
  accent: "colorAccent",
  positive: "colorPositive",
  negative: "colorNegative",
  crypto: "colorCrypto",
  stocks: "colorStocks",
};

const Settings = () => {
  const { t } = useTranslation();
  const {
    portfolioData,
    updateSettings,
    colors,
    exportPortfolio,
    importPortfolio,
    deleteAllData,
    refreshPricesNow,
    pricesLoading,
  } = usePortfolio();
  const { showToast } = useToast();
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [appVersion, setAppVersion] = useState(null);
  const [checkingUpdates, setCheckingUpdates] = useState(false);

  useEffect(() => {
    window.electronAPI?.getAppVersion?.().then(setAppVersion);
  }, []);

  const handleCheckForUpdates = async () => {
    if (!window.electronAPI?.checkForUpdates) return;
    setCheckingUpdates(true);
    try {
      const result = await window.electronAPI.checkForUpdates();
      if (!result.ok) {
        // En modo desarrollo (npm run electron:dev) esto siempre va a
        // fallar porque no existe app-update.yml; es esperable, así que se
        // avisa con tono neutral en vez de "error".
        showToast(result.error || t("settings.updates.checkError"), "info");
      } else if (result.updateInfo?.version && result.updateInfo.version !== appVersion) {
        showToast(t("settings.updates.downloading"), "info");
      } else {
        showToast(t("settings.updates.upToDate"), "success");
      }
    } finally {
      setCheckingUpdates(false);
    }
  };

  const settings = useMemo(() => {
    return portfolioData?.settings || {};
  }, [portfolioData?.settings]);

  const [newSettings, setNewSettings] = useState(settings);
  const colorsRef = useRef(colors);
  const dirtyRef = useRef(false);

  useEffect(() => {
    colorsRef.current = colors;
  }, [colors]);

  useEffect(() => {
    setNewSettings(settings);
  }, [settings]);

  // Si el usuario navega fuera de Ajustes sin guardar, se restauran los
  // colores realmente persistidos (la vista previa en vivo no debe quedar
  // aplicada). Si ya guardó, no se toca nada: los colores guardados son los
  // que deben quedar activos en el resto de la app.
  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        applyThemeColors(colorsRef.current);
      }
    };
  }, []);

  const handleSettingChange = (key, value) => {
    setNewSettings((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleColorChange = (key, value) => {
    const updatedCustomColors = { ...(newSettings.customColors || {}), [key]: value };
    const updated = { ...newSettings, customColors: updatedCustomColors };
    setNewSettings(updated);
    dirtyRef.current = true;
    // Vista previa en vivo, sin necesidad de guardar primero
    applyThemeColors(getThemeColors(updated.theme, updatedCustomColors));
  };

  const handleResetColors = () => {
    const updated = { ...newSettings, customColors: {} };
    setNewSettings(updated);
    dirtyRef.current = true;
    applyThemeColors(getThemeColors(updated.theme, {}));
  };

  // Aplica las 6 claves de color de una paleta predefinida de una sola vez.
  // "default" restablece al tema base (igual que handleResetColors); una
  // paleta real sobreescribe customColors con sus valores.
  const handlePaletteChange = (paletteId) => {
    if (paletteId === "default") {
      handleResetColors();
      return;
    }
    const palette = COLOR_PALETTES.find((p) => p.id === paletteId);
    if (!palette) return;

    const updatedCustomColors = {
      ...(newSettings.customColors || {}),
      ...getPaletteColors(palette, newSettings.theme),
    };
    const updated = { ...newSettings, customColors: updatedCustomColors };
    setNewSettings(updated);
    dirtyRef.current = true;
    applyThemeColors(getThemeColors(updated.theme, updatedCustomColors));
  };

  const handleThemeChange = (theme) => {
    setNewSettings((prev) => {
      // Si los colores actuales son los de una paleta predefinida, se pasa
      // a la variante de esa misma paleta para el tema nuevo (cada paleta
      // tiene una versión clara y una oscura). Si son colores
      // personalizados a mano, se respetan tal cual.
      const customColors = swapPaletteForTheme(
        prev.customColors,
        CUSTOMIZABLE_COLOR_KEYS,
        prev.theme,
        theme
      );
      const updated = { ...prev, theme, customColors };
      applyThemeColors(getThemeColors(theme, updated.customColors));
      return updated;
    });
    dirtyRef.current = true;
  };

  const handleSaveSettings = () => {
    updateSettings(newSettings);
    dirtyRef.current = false;
    showToast(t("settings.settingsSaved"), "success");
  };

  const handleExport = () => {
    exportPortfolio();
  };

  const handleImportClick = () => {
    setShowImportConfirm(true);
  };

  const handleImportConfirm = async () => {
    setShowImportConfirm(false);
    await importPortfolio();
  };

  const handleDeleteAllConfirm = () => {
    setShowDeleteAllConfirm(false);
    deleteAllData();
  };

  const previewColors = { ...getThemeColors(newSettings.theme, newSettings.customColors) };

  const activePaletteId = useMemo(
    () =>
      findMatchingPaletteId(
        newSettings.customColors,
        CUSTOMIZABLE_COLOR_KEYS,
        newSettings.theme
      ),
    [newSettings.customColors, newSettings.theme]
  );

  // Estado de los precios de mercado, para mostrar "última actualización"
  // (el mismo dato que ya se ve en la sidebar, pero también accesible acá).
  const marketPricesMeta = portfolioData?.settings?.marketPricesMeta;
  const hasHoldings = (portfolioData?.transactions?.length || 0) > 0;
  const lastUpdatedLabel = marketPricesMeta?.timestamp
    ? formatRelativeTimeShort(marketPricesMeta.timestamp)
    : null;
  const lastUpdatedFull = marketPricesMeta?.timestamp
    ? formatDateTime(marketPricesMeta.timestamp)
    : null;
  const marketDataIsStale =
    marketPricesMeta && (!marketPricesMeta.cryptoOk || !marketPricesMeta.stocksOk);

  return (
    <div className="settings-container fade-in-y">
      <header className="page-header">
        <div className="page-header-icon">
          <IconSettings size={22} />
        </div>
        <div>
          <h1 className="title">{t("settings.settings")}</h1>
          <p className="subtitle">{t("settings.subtitle")}</p>
        </div>
      </header>

      <div className="settings-content">
        <div className="settings-main">
          <div className="settings-row">
            <div className="settings-section">
              <div className="section-header">
                <DollarSign className="section-icon" />
                <h2>{t("settings.currency")}</h2>
              </div>
              <div className="setting-item">
                <label htmlFor="currency">{t("settings.defaultCurrency")}</label>
                <select
                  id="currency"
                  value={newSettings.currency}
                  onChange={(e) => handleSettingChange("currency", e.target.value)}
                  className="settings-select"
                >
                  {currencies.map((currency) => (
                    <option key={currency.code} value={currency.code}>
                      {currency.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Language Settings */}
            <div className="settings-section">
              <div className="section-header">
                <Globe className="section-icon" />
                <h2>{t("settings.language")}</h2>
              </div>
              <div className="setting-item">
                <label htmlFor="language">{t("settings.interfaceLanguage")}</label>
                <select
                  id="language"
                  value={newSettings.language}
                  onChange={(e) => handleSettingChange("language", e.target.value)}
                  className="settings-select"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Display Settings */}
            <div className="settings-section">
              <div className="section-header">
                <Eye className="section-icon" />
                <h2>{t("settings.display")}</h2>
              </div>
              <div className="setting-item">
                <label htmlFor="theme">{t("settings.theme")}</label>
                <div className="theme-toggle">
                  <button
                    className={`theme-btn ${
                      newSettings.theme === "light" ? "active" : ""
                    }`}
                    onClick={() => handleThemeChange("light")}
                  >
                    <Sun size={16} />
                    {t("settings.light")}
                  </button>
                  <button
                    className={`theme-btn ${
                      newSettings.theme === "dark" ? "active" : ""
                    }`}
                    onClick={() => handleThemeChange("dark")}
                  >
                    <Moon size={16} />
                    {t("settings.dark")}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Custom Colors */}
          <div className="settings-section settings-section-block">
            <div className="section-header">
              <Palette className="section-icon" />
              <h2>{t("settings.colors")}</h2>
            </div>
            <p className="settings-hint">{t("settings.customColors")}</p>

            <div className="setting-item palette-select-item">
              <label htmlFor="palette">{t("settings.paletteLabel")}</label>
              <select
                id="palette"
                className="settings-select"
                value={activePaletteId}
                onChange={(e) => handlePaletteChange(e.target.value)}
              >
                <option value="default">{t("settings.paletteDefaultOption")}</option>
                {COLOR_PALETTES.map((palette) => (
                  <option key={palette.id} value={palette.id}>
                    {t(`settings.palette.${palette.nameKey}`)}
                  </option>
                ))}
                {activePaletteId === "custom" && (
                  <option value="custom">{t("settings.paletteCustomOption")}</option>
                )}
              </select>
            </div>
            <p className="settings-hint palette-hint">{t("settings.paletteHint")}</p>

            <div className="color-grid">
              {CUSTOMIZABLE_COLOR_KEYS.filter((key) => COLOR_FIELD_LABELS[key]).map((key) => (
                <div className="color-field" key={key}>
                  <label htmlFor={`color-${key}`}>{t(`settings.${COLOR_FIELD_LABELS[key]}`)}</label>
                  <div className="color-input-row">
                    <input
                      id={`color-${key}`}
                      type="color"
                      value={previewColors[key]}
                      onChange={(e) => handleColorChange(key, e.target.value)}
                      className="color-swatch"
                    />
                    <span className="color-hex">{previewColors[key]}</span>
                  </div>
                </div>
              ))}
            </div>

            <button className="reset-colors-btn" onClick={handleResetColors}>
              <RotateCcw size={14} />
              {t("settings.resetColors")}
            </button>
          </div>

          <div className="settings-actions settings-actions-inline">
            <button className="save-btn" onClick={handleSaveSettings}>
              {t("settings.saveSettings")}
            </button>
          </div>
        </div>

        <div className="settings-side">
          {/* Backup */}
          <div className="settings-section settings-section-block">
            <div className="section-header">
              <Download className="section-icon" />
              <h2>{t("backup.title")}</h2>
            </div>
            <p className="settings-hint">{t("backup.hint")}</p>
            <div className="backup-actions">
              <button className="save-btn" onClick={handleExport}>
                <Download size={16} />
                {t("backup.export")}
              </button>
              <button className="reset-colors-btn" onClick={handleImportClick}>
                <Upload size={14} />
                {t("backup.import")}
              </button>
            </div>
          </div>

          {/* Datos de Mercado */}
          <div className="settings-section settings-section-block">
            <div className="section-header">
              <RefreshCw className="section-icon" />
              <h2>{t("settings.marketData.title")}</h2>
            </div>
            <div className="market-data-row">
              <div className="market-data-status">
                <span
                  className={`market-data-dot ${
                    marketDataIsStale ? "market-data-dot-warning" : "market-data-dot-ok"
                  }`}
                />
                <div>
                  <p className="market-data-label">
                    {t("settings.marketData.lastUpdated")}:{" "}
                    <strong>
                      {lastUpdatedLabel
                        ? `Hace ${lastUpdatedLabel}`
                        : t("settings.marketData.never")}
                    </strong>
                  </p>
                  {lastUpdatedFull && (
                    <p className="settings-hint" style={{ margin: "2px 0 0" }}>
                      {lastUpdatedFull}
                      {marketDataIsStale && ` · ${t("settings.marketData.statusWarning")}`}
                    </p>
                  )}
                </div>
              </div>
              <button
                className="market-data-refresh-btn"
                onClick={refreshPricesNow}
                disabled={pricesLoading || !hasHoldings}
              >
                <RefreshCw size={14} className={pricesLoading ? "spin-icon" : ""} />
                {pricesLoading
                  ? t("settings.marketData.refreshing")
                  : t("settings.marketData.refreshButton")}
              </button>
            </div>

            <div className="setting-item market-data-interval">
              <label htmlFor="refreshInterval">{t("settings.marketData.intervalLabel")}</label>
              <select
                id="refreshInterval"
                className="settings-select"
                value={newSettings.priceRefreshIntervalMinutes || DEFAULT_PRICE_REFRESH_MINUTES}
                onChange={(e) =>
                  handleSettingChange("priceRefreshIntervalMinutes", Number(e.target.value))
                }
              >
                <option value={1}>{t("settings.marketData.interval1")}</option>
                <option value={5}>{t("settings.marketData.interval5")}</option>
                <option value={15}>{t("settings.marketData.interval15")}</option>
                <option value={30}>{t("settings.marketData.interval30")}</option>
                <option value={60}>{t("settings.marketData.interval60")}</option>
              </select>
            </div>

            <div className="setting-item">
              <label htmlFor="coinGeckoApiKey">{t("settings.marketData.apiKeyLabel")}</label>
              <input
                id="coinGeckoApiKey"
                type="text"
                className="settings-select market-data-api-key-input"
                placeholder={t("settings.marketData.apiKeyPlaceholder")}
                value={newSettings.coinGeckoApiKey || ""}
                onChange={(e) => handleSettingChange("coinGeckoApiKey", e.target.value)}
                autoComplete="off"
                spellCheck="false"
              />
              <p className="settings-hint" style={{ margin: "0.4rem 0 0" }}>
                {t("settings.marketData.apiKeyHint")}
              </p>
            </div>
          </div>

          {/* Actualizaciones */}
          <div className="settings-section settings-section-block">
            <div className="section-header">
              <Download className="section-icon" />
              <h2>{t("settings.updates.title")}</h2>
            </div>
            <div className="market-data-row">
              <div className="market-data-status">
                <div>
                  <p className="market-data-label">
                    {t("settings.updates.versionLabel")}:{" "}
                    <strong>{appVersion ? `v${appVersion}` : "…"}</strong>
                  </p>
                </div>
              </div>
              <button
                className="market-data-refresh-btn"
                onClick={handleCheckForUpdates}
                disabled={checkingUpdates}
              >
                <RefreshCw size={14} className={checkingUpdates ? "spin-icon" : ""} />
                {checkingUpdates
                  ? t("settings.updates.checking")
                  : t("settings.updates.checkButton")}
              </button>
            </div>
            <p className="settings-hint" style={{ margin: "0.6rem 0 0" }}>
              {t("settings.updates.hint")}
            </p>
          </div>

          {/* Zona de Peligro */}
          <div className="settings-section settings-section-block danger-zone">
            <div className="section-header danger-zone-header">
              <AlertTriangle className="section-icon danger-zone-icon" />
              <h2>{t("settings.dangerZone.title")}</h2>
            </div>
            <p className="settings-hint">{t("settings.dangerZone.hint")}</p>
            <button
              className="danger-zone-btn"
              onClick={() => setShowDeleteAllConfirm(true)}
            >
              <Trash2 size={14} />
              {t("settings.dangerZone.deleteButton")}
            </button>
          </div>
        </div>
      </div>

      {showImportConfirm && (
        <ConfirmModal
          title={t("backup.importConfirmTitle")}
          message={t("backup.importConfirmMessage")}
          onConfirm={handleImportConfirm}
          onCancel={() => setShowImportConfirm(false)}
        />
      )}

      {showDeleteAllConfirm && (
        <ConfirmModal
          title={t("settings.dangerZone.confirmTitle")}
          message={`${t("settings.dangerZone.confirmMessage")} ${t("settings.dangerZone.confirmHint")}`}
          requireTypedConfirmation={t("settings.dangerZone.confirmWord")}
          confirmLabel={t("settings.dangerZone.deleteButton")}
          onConfirm={handleDeleteAllConfirm}
          onCancel={() => setShowDeleteAllConfirm(false)}
        />
      )}
    </div>
  );
};

export default Settings;
