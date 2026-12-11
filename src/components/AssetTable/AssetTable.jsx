import { useTranslation } from "react-i18next";
import { ArrowUpRight, ArrowDownRight, Bitcoin, TrendingUp } from "lucide-react";
import { formatCurrency } from "../../utils/functions.js";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import { useCurrency } from '../../hooks/useCurrency.js';
import "./AssetTable.css";

const AssetTable = ({ title, data, type }) => {
  const { t } = useTranslation();
  const { colors } = usePortfolio();
  const { convert, currency } = useCurrency();

  const typeColor = type === "crypto" ? colors.crypto : colors.stocks;
  const TypeIcon = type === "crypto" ? Bitcoin : TrendingUp;

  return (
    <div className="asset-table-container">
      <div className="asset-table-header">
        <div
          className="asset-table-header-icon"
          style={{ backgroundColor: `${typeColor}1F`, color: typeColor }}
        >
          <TypeIcon size={16} />
        </div>
        <h3>{title}</h3>
      </div>
      <div className="asset-table">
        <table>
          <thead>
            <tr>
              <th>{t("assetTable.symbol")}</th>
              <th>{t("assetTable.name")}</th>
              <th>
                {type === "crypto"
                  ? t("assetTable.amount")
                  : t("assetTable.shares")}
              </th>
              <th>{t("assetTable.totalValue")}</th>
              <th>{t("assetTable.currentPrice")}</th>
            </tr>
          </thead>
          <tbody>
            {data.length > 0 ? (
              data.map(({ id, symbol, name, amount, currentPrice, changePercent24h }) => {
                  const convertedCurrentPrice = convert(currentPrice);
                  const currentValue = convertedCurrentPrice * amount;
                  const showChange = changePercent24h !== null && changePercent24h !== 0;

                  const isPositiveChange = changePercent24h > 0;
                  const changeColor = isPositiveChange ? colors.positive : colors.negative;
                  const ChangeIcon = isPositiveChange ? ArrowUpRight : ArrowDownRight;

                  return (
                    <tr key={id}>
                      <td className="asset-table-symbol-cell">
                        <span
                          className="asset-table-dot"
                          style={{ backgroundColor: typeColor }}
                        />
                        {symbol}
                      </td>
                      <td className="light-text">{name}</td>
                      <td>{amount}</td>
                      <td>{formatCurrency(currentValue, currency)}</td>
                      <td>
                        <div className="asset-table-price-cell">
                          <span>{formatCurrency(convertedCurrentPrice, currency)}</span>
                          {showChange && (
                            <span
                              className="asset-table-change-badge"
                              style={{ color: changeColor, backgroundColor: `${changeColor}1A` }}
                            >
                              {isPositiveChange ? "+" : ""}
                              {changePercent24h.toFixed(2)}%
                              <ChangeIcon size={11} />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }
              )
            ) : (
              <tr>
                <td colSpan="5" className="no-transactions">
                  {t("assets.noTransactions")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AssetTable;
