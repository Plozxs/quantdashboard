import { NextResponse } from "next/server";
import { enrichWithIndicators, type CandlePoint } from "@/lib/indicators";

type YahooChartResponse = {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        currency?: string;
        shortName?: string;
        longName?: string;
        exchangeName?: string;
        fullExchangeName?: string;
      };
      timestamp?: Array<number | null>;
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: {
      code?: string;
      description?: string;
    };
  };
};

const MAX_SYMBOL_LENGTH = 20;
const SYMBOL_REGEX = /^[A-Za-z0-9.^=\-/_]+$/;

const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const biasToSpanish = (bias: "overbought" | "oversold" | "neutral" | null): string => {
  if (bias === "overbought") {
    return "Sobrecomprada";
  }

  if (bias === "oversold") {
    return "Sobrevendida";
  }

  return "Neutra";
};

export async function GET(
  _request: Request,
  { params }: { params: { symbol: string } }
) {
  const rawSymbol = decodeURIComponent(params.symbol ?? "");
  const symbol = rawSymbol.trim().toUpperCase();

  if (!symbol) {
    return NextResponse.json(
      { message: "Ingresa un ticker, por ejemplo AAPL o MSFT." },
      { status: 400 }
    );
  }

  if (symbol.length > MAX_SYMBOL_LENGTH || !SYMBOL_REGEX.test(symbol)) {
    return NextResponse.json(
      { message: "Ticker inválido. Usa letras, números, ., -, ^ o _." },
      { status: 400 }
    );
  }

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1d&range=1y&events=history&includeAdjustedClose=true`;

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { message: `No se pudo descargar ${symbol}. (HTTP ${response.status})` },
        { status: response.status }
      );
    }

    const payload = (await response.json()) as YahooChartResponse;
    const result = payload.chart?.result?.[0];

    if (!result) {
      const remoteError = payload.chart?.error?.description;
      return NextResponse.json(
        {
          message:
            remoteError ??
            `No encontré datos de ${symbol}. Revisa si el ticker existe en Yahoo Finance.`,
        },
        { status: 404 }
      );
    }

    const quote = result.indicators?.quote?.[0];
    const timestamps = result.timestamp ?? [];

    if (!quote || timestamps.length === 0) {
      return NextResponse.json(
        { message: `Yahoo no devolvió histórico válido para ${symbol}.` },
        { status: 404 }
      );
    }

    const points: CandlePoint[] = [];

    for (let i = 0; i < timestamps.length; i += 1) {
      const ts = timestamps[i];
      const open = quote.open?.[i];
      const high = quote.high?.[i];
      const low = quote.low?.[i];
      const close = quote.close?.[i];
      const volume = quote.volume?.[i];

      if (
        typeof ts !== "number" ||
        typeof open !== "number" ||
        typeof high !== "number" ||
        typeof low !== "number" ||
        typeof close !== "number" ||
        typeof volume !== "number"
      ) {
        continue;
      }

      if (
        !Number.isFinite(ts) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        !Number.isFinite(volume)
      ) {
        continue;
      }

      points.push({
        timestamp: ts,
        date: new Date(ts * 1000).toISOString().slice(0, 10),
        open,
        high,
        low,
        close,
        volume,
      });
    }

    if (points.length < 30) {
      return NextResponse.json(
        { message: `Hay muy pocos datos para ${symbol}.` },
        { status: 422 }
      );
    }

    const enriched = enrichWithIndicators(points);
    const latest = enriched[enriched.length - 1];
    const first = enriched[0];
    const changePct = ((latest.close - first.close) / first.close) * 100;

    return NextResponse.json({
      symbol: result.meta?.symbol ?? symbol,
      name: result.meta?.longName ?? result.meta?.shortName ?? symbol,
      currency: result.meta?.currency ?? null,
      exchange: result.meta?.fullExchangeName ?? result.meta?.exchangeName ?? null,
      points: enriched,
      latest: {
        close: round(latest.close),
        changePct: round(changePct),
        rsi: latest.rsi,
        stochasticK: latest.stochasticK,
        stochasticD: latest.stochasticD,
        bollingerPercentB: latest.bollingerPercentB,
        mfi: latest.mfi,
        adx: latest.adx,
        plusDI: latest.plusDI,
        minusDI: latest.minusDI,
        cmf: latest.cmf,
        quantScore: latest.quantScore,
        bias: biasToSpanish(latest.quantBias),
      },
      fetchedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { message: "Error al consultar Yahoo Finance. Intenta de nuevo en unos segundos." },
      { status: 500 }
    );
  }
}
