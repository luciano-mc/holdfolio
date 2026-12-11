import { useMemo } from "react";
import { usePortfolio } from "../../context/PortfolioContext.jsx";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from "recharts";
import "./Roa.css";

function Roa({ assets }) {
  const { colors } = usePortfolio();

  const data = useMemo(() => {
    return assets.map((asset) => {
      const rendimiento =
        asset.averagePurchasePrice > 0
          ? ((asset.currentPrice - asset.averagePurchasePrice) /
              asset.averagePurchasePrice) *
            100
          : 0;

      return {
        nombre: asset.name,
        rendimiento: parseFloat(rendimiento.toFixed(2)),
      };
    });
  }, [assets]);

  return (
    <div className="card roa-card">
      <h2 className="title-h3 roa-title">Rentabilidad por Activo (%)</h2>
      {data.length === 0 ? (
        <p className="roa-empty">No hay activos para mostrar.</p>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke={colors.border} />
            <XAxis dataKey="nombre" stroke={colors.lightText} fontSize={12} />
            <YAxis stroke={colors.lightText} fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: colors.cardBg,
                border: `1px solid ${colors.border}`,
                borderRadius: 8,
                color: colors.text,
                fontSize: 13,
              }}
              labelStyle={{ color: colors.text }}
              itemStyle={{ color: colors.text }}
            />
            <Bar dataKey="rendimiento" radius={[4, 4, 0, 0]}>
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.rendimiento >= 0 ? colors.positive : colors.negative}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

export default Roa;
