"use client";

import { FormEvent, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import styles from "./quant-dashboard.module.css";

type MarketPoint = {
  date: string;
  close: number;
  volume: number;
  rsi: number | null;
  stochasticK: number | null;
  stochasticD: number | null;
  bollingerUpper: number | null;
  bollingerMiddle: number | null;
  bollingerLower: number | null;
  bollingerPercentB: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  mfi: number | null;
  adx: number | null;
  plusDI: number | null;
  minusDI: number | null;
  cmf: number | null;
  quantScore: number | null;
};

type StockResponse = {
  symbol: string;
  name: string;
  currency: string | null;
  exchange: string | null;
  fetchedAt: string;
  latest: {
    close: number;
    changePct: number;
    rsi: number | null;
    stochasticK: number | null;
    stochasticD: number | null;
    bollingerPercentB: number | null;
    mfi: number | null;
    adx: number | null;
    plusDI: number | null;
    minusDI: number | null;
    cmf: number | null;
    quantScore: number | null;
    bias: string;
  };
  points: MarketPoint[];
};

const numberFormatter = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 2,
});

const compactFormatter = new Intl.NumberFormat("es-AR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const tooltipStyle = {
  backgroundColor: "rgba(6, 11, 20, 0.96)",
  border: "1px solid rgba(141, 157, 255, 0.35)",
  borderRadius: "10px",
  color: "#d9e2ff",
  fontSize: 12,
};

const formatDateTick = (value: string) => {
  const date = new Date(value);
  return date.toLocaleDateString("es-AR", { month: "short" });
};

const formatDateTooltip = (value: string) => {
  const date = new Date(value);
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <article className={styles.metricCard}>
      <span className={styles.metricLabel}>{label}</span>
      <strong className={styles.metricValue}>{value}</strong>
    </article>
  );
}

function Panel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <article className={styles.panel}>
      <header className={styles.panelHeader}>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </header>
      <div className={styles.panelBody}>{children}</div>
    </article>
  );
}

export default function QuantDashboard() {
  const [inputValue, setInputValue] = useState("AAPL");
  const [stockData, setStockData] = useState<StockResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const latest = stockData?.latest ?? null;
  const chartData = useMemo(() => stockData?.points ?? [], [stockData]);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const symbol = inputValue.trim().toUpperCase();
    if (!symbol) {
      setErrorMessage("Escribe un ticker válido.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch(`/api/stock/${encodeURIComponent(symbol)}`);
      const payload = (await response.json()) as StockResponse | { message?: string };

      if (!response.ok || !("points" in payload)) {
        const errorText = "message" in payload ? payload.message : undefined;
        setErrorMessage(errorText ?? "No se pudieron cargar datos.");
        return;
      }

      setStockData(payload);
    } catch {
      setErrorMessage("Error de red al consultar el ticker.");
    } finally {
      setIsLoading(false);
    }
  };

  const biasClassName =
    latest?.bias === "Sobrecomprada"
      ? styles.biasOverbought
      : latest?.bias === "Sobrevendida"
        ? styles.biasOversold
        : styles.biasNeutral;

  if (!stockData) {
    return (
      <section className={styles.shell}>
        <div className={styles.backgroundGlow} />
        <div className={styles.heroCenter}>
          <p className={styles.kicker}>Quant Momentum Scanner</p>
          <h1>Buscador técnico de sobrecompra y sobreventa</h1>
          <p className={styles.description}>
            Ingresa un ticker y levantamos 1 año de datos para graficar precio, RSI,
            estocástico y más paneles quant.
          </p>

          <form className={styles.searchForm} onSubmit={handleSearch}>
            <input
              type="text"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              placeholder="Ej: AAPL, MSFT, TSLA, IBIT.BA, ^GSPC"
              spellCheck={false}
            />
            <button type="submit" disabled={isLoading}>
              {isLoading ? "Cargando..." : "Analizar"}
            </button>
          </form>

          {errorMessage && <p className={styles.error}>{errorMessage}</p>}
        </div>
      </section>
    );
  }

  return (
    <section className={styles.shell}>
      <div className={styles.backgroundGlow} />

      <header className={styles.topBar}>
        <div>
          <p className={styles.kicker}>Quant Console</p>
          <h1>
            {stockData.name} <span>{stockData.symbol}</span>
          </h1>
          <p className={styles.meta}>
            {stockData.exchange ?? "Mercado desconocido"} • {stockData.currency ?? "-"} •{" "}
            actualizado {new Date(stockData.fetchedAt).toLocaleString("es-AR")}
          </p>
        </div>

        <form className={styles.searchForm} onSubmit={handleSearch}>
          <input
            type="text"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder="Buscar ticker"
            spellCheck={false}
          />
          <button type="submit" disabled={isLoading}>
            {isLoading ? "..." : "Buscar"}
          </button>
        </form>
      </header>

      <section className={styles.metricsGrid}>
        <MetricCard
          label="Último cierre"
          value={`${numberFormatter.format(latest?.close ?? 0)} ${stockData.currency ?? ""}`.trim()}
        />
        <MetricCard
          label="Variación 1Y"
          value={`${latest?.changePct ? latest.changePct.toFixed(2) : "0.00"}%`}
        />
        <MetricCard
          label="RSI / %B"
          value={`${latest?.rsi ?? "-"} / ${latest?.bollingerPercentB ?? "-"}`}
        />
        <MetricCard
          label="ADX / CMF"
          value={`${latest?.adx ?? "-"} / ${latest?.cmf ?? "-"}`}
        />
        <article className={`${styles.metricCard} ${styles.biasCard} ${biasClassName}`}>
          <span className={styles.metricLabel}>Bias técnico</span>
          <strong className={styles.metricValue}>{latest?.bias ?? "Neutra"}</strong>
        </article>
        <MetricCard label="Quant score" value={`${latest?.quantScore ?? "-"} / 100`} />
      </section>

      {errorMessage && <p className={styles.error}>{errorMessage}</p>}

      <section className={styles.chartGrid}>
        <Panel title="Precio (1 año)" subtitle="Cierre diario">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={["auto", "auto"]} width={56} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
                formatter={(value) => [numberFormatter.format(Number(value)), "Cierre"]}
              />
              <Line
                type="monotone"
                dataKey="close"
                stroke="#6bd6ff"
                dot={false}
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="RSI (14)" subtitle="Zonas: 70 / 30">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={[0, 100]} width={40} />
              <ReferenceLine y={70} stroke="#ff5f70" strokeDasharray="5 5" />
              <ReferenceLine y={30} stroke="#5af29d" strokeDasharray="5 5" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
                formatter={(value) => [numberFormatter.format(Number(value)), "RSI"]}
              />
              <Line
                type="monotone"
                dataKey="rsi"
                stroke="#ffbc52"
                dot={false}
                strokeWidth={2}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Estocástico (14,3)" subtitle="%K y %D">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={[0, 100]} width={40} />
              <ReferenceLine y={80} stroke="#ff5f70" strokeDasharray="5 5" />
              <ReferenceLine y={20} stroke="#5af29d" strokeDasharray="5 5" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
              />
              <Legend iconType="line" />
              <Line
                type="monotone"
                dataKey="stochasticK"
                name="%K"
                stroke="#97f8f0"
                dot={false}
                strokeWidth={1.8}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="stochasticD"
                name="%D"
                stroke="#d6f5c6"
                dot={false}
                strokeWidth={1.5}
                strokeDasharray="6 3"
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Volumen + Precio" subtitle="Barras + línea de cierre">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis
                yAxisId="left"
                tickFormatter={(value) => compactFormatter.format(Number(value))}
                width={46}
              />
              <YAxis yAxisId="right" orientation="right" domain={["auto", "auto"]} width={52} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
                formatter={(value, name) => {
                  if (name === "Volumen") {
                    return [compactFormatter.format(Number(value)), "Volumen"];
                  }
                  return [numberFormatter.format(Number(value)), "Cierre"];
                }}
              />
              <Bar yAxisId="left" dataKey="volume" name="Volumen" fill="#3a4a85" barSize={3} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="close"
                name="Cierre"
                stroke="#61d9ff"
                dot={false}
                strokeWidth={2}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="MACD (12,26,9)" subtitle="Momentum y cruces">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis width={46} domain={["auto", "auto"]} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.28)" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
              />
              <Legend iconType="line" />
              <Bar dataKey="macdHistogram" name="Histograma">
                {chartData.map((entry) => (
                  <Cell
                    key={`hist-${entry.date}`}
                    fill={(entry.macdHistogram ?? 0) >= 0 ? "#2ed6a1" : "#ff5f70"}
                    opacity={0.65}
                  />
                ))}
              </Bar>
              <Line
                type="monotone"
                dataKey="macd"
                name="MACD"
                stroke="#87b8ff"
                dot={false}
                strokeWidth={1.8}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="macdSignal"
                name="Señal"
                stroke="#ffd166"
                dot={false}
                strokeWidth={1.5}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="MFI + Quant Score" subtitle="Termómetro sobrecompra/sobreventa">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis yAxisId="left" domain={[0, 100]} width={40} />
              <YAxis yAxisId="right" orientation="right" domain={[-100, 100]} width={40} />
              <ReferenceLine yAxisId="left" y={80} stroke="#ff5f70" strokeDasharray="5 5" />
              <ReferenceLine yAxisId="left" y={20} stroke="#5af29d" strokeDasharray="5 5" />
              <ReferenceLine yAxisId="right" y={35} stroke="#ff8a98" strokeDasharray="4 4" />
              <ReferenceLine yAxisId="right" y={-35} stroke="#6bffbf" strokeDasharray="4 4" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
              />
              <Legend iconType="line" />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="mfi"
                name="MFI"
                stroke="#aaf683"
                dot={false}
                strokeWidth={1.8}
                connectNulls={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="quantScore"
                name="Quant Score"
                stroke="#f8a4ff"
                dot={false}
                strokeWidth={1.9}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Bollinger %B (20,2)" subtitle="Sobre 100 = breakout, bajo 0 = extremo bajista">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={[-20, 120]} width={42} />
              <ReferenceLine y={100} stroke="#ff5f70" strokeDasharray="5 5" />
              <ReferenceLine y={50} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" />
              <ReferenceLine y={0} stroke="#5af29d" strokeDasharray="5 5" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
                formatter={(value) => [numberFormatter.format(Number(value)), "%B"]}
              />
              <Line
                type="monotone"
                dataKey="bollingerPercentB"
                stroke="#93b4ff"
                dot={false}
                strokeWidth={2}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="ADX + DI (14)" subtitle="Fuerza de tendencia y direccion">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={[0, 100]} width={40} />
              <ReferenceLine y={25} stroke="rgba(255,255,255,0.26)" strokeDasharray="5 5" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
              />
              <Legend iconType="line" />
              <Line
                type="monotone"
                dataKey="adx"
                name="ADX"
                stroke="#f8a4ff"
                dot={false}
                strokeWidth={1.9}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="plusDI"
                name="+DI"
                stroke="#6bffbf"
                dot={false}
                strokeWidth={1.6}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="minusDI"
                name="-DI"
                stroke="#ff8a98"
                dot={false}
                strokeWidth={1.6}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="CMF (20)" subtitle="Flujo de dinero sobre volumen">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <CartesianGrid stroke="rgba(123, 142, 207, 0.16)" />
              <XAxis dataKey="date" tickFormatter={formatDateTick} minTickGap={24} />
              <YAxis domain={[-1, 1]} width={40} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.26)" />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(value) => formatDateTooltip(String(value))}
                formatter={(value) => [numberFormatter.format(Number(value)), "CMF"]}
              />
              <Bar dataKey="cmf" name="CMF" barSize={4}>
                {chartData.map((entry) => (
                  <Cell
                    key={`cmf-${entry.date}`}
                    fill={(entry.cmf ?? 0) >= 0 ? "#3fd7a8" : "#ff6b7a"}
                    opacity={0.72}
                  />
                ))}
              </Bar>
              <Line
                type="monotone"
                dataKey="cmf"
                stroke="#b9ccff"
                dot={false}
                strokeWidth={1.6}
                connectNulls={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </Panel>
      </section>
    </section>
  );
}
