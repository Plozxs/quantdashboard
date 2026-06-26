export type CandlePoint = {
  timestamp: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type MarketPoint = CandlePoint & {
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
  quantBias: "overbought" | "oversold" | "neutral" | null;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const round = (value: number | null, decimals = 2): number | null => {
  if (value === null || Number.isNaN(value) || !Number.isFinite(value)) {
    return null;
  }

  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

function computeRsi(closes: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(closes.length).fill(null);

  if (closes.length <= period) {
    return result;
  }

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i += 1) {
    const delta = closes[i] - closes[i - 1];
    avgGain += delta > 0 ? delta : 0;
    avgLoss += delta < 0 ? -delta : 0;
  }

  avgGain /= period;
  avgLoss /= period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i += 1) {
    const delta = closes[i] - closes[i - 1];
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? -delta : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }

  return result;
}

function computeStochastic(
  points: CandlePoint[],
  period = 14,
  signalPeriod = 3
): { k: Array<number | null>; d: Array<number | null> } {
  const k: Array<number | null> = new Array(points.length).fill(null);
  const d: Array<number | null> = new Array(points.length).fill(null);

  for (let i = period - 1; i < points.length; i += 1) {
    let rollingLow = Number.POSITIVE_INFINITY;
    let rollingHigh = Number.NEGATIVE_INFINITY;

    for (let j = i - period + 1; j <= i; j += 1) {
      rollingLow = Math.min(rollingLow, points[j].low);
      rollingHigh = Math.max(rollingHigh, points[j].high);
    }

    if (rollingHigh === rollingLow) {
      k[i] = 50;
    } else {
      k[i] = ((points[i].close - rollingLow) / (rollingHigh - rollingLow)) * 100;
    }
  }

  for (let i = period - 1 + signalPeriod - 1; i < points.length; i += 1) {
    let acc = 0;
    let valid = 0;

    for (let j = i - signalPeriod + 1; j <= i; j += 1) {
      if (k[j] !== null) {
        acc += k[j] as number;
        valid += 1;
      }
    }

    d[i] = valid === signalPeriod ? acc / signalPeriod : null;
  }

  return { k, d };
}

function computeEma(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);

  if (values.length < period) {
    return result;
  }

  const multiplier = 2 / (period + 1);
  let seed = 0;

  for (let i = 0; i < period; i += 1) {
    seed += values[i];
  }

  let prev = seed / period;
  result[period - 1] = prev;

  for (let i = period; i < values.length; i += 1) {
    prev = (values[i] - prev) * multiplier + prev;
    result[i] = prev;
  }

  return result;
}

function computeMacd(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): {
  macd: Array<number | null>;
  signal: Array<number | null>;
  histogram: Array<number | null>;
} {
  const fast = computeEma(closes, fastPeriod);
  const slow = computeEma(closes, slowPeriod);

  const macd: Array<number | null> = closes.map((_, index) => {
    if (fast[index] === null || slow[index] === null) {
      return null;
    }

    return (fast[index] as number) - (slow[index] as number);
  });

  const signal: Array<number | null> = new Array(closes.length).fill(null);
  const histogram: Array<number | null> = new Array(closes.length).fill(null);
  const compactMacd = macd
    .map((value, index) => ({ value, index }))
    .filter((entry): entry is { value: number; index: number } => entry.value !== null);

  if (compactMacd.length >= signalPeriod) {
    const multiplier = 2 / (signalPeriod + 1);
    const seed = compactMacd
      .slice(0, signalPeriod)
      .reduce((acc, entry) => acc + entry.value, 0);

    let prev = seed / signalPeriod;
    signal[compactMacd[signalPeriod - 1].index] = prev;

    for (let i = signalPeriod; i < compactMacd.length; i += 1) {
      prev = (compactMacd[i].value - prev) * multiplier + prev;
      signal[compactMacd[i].index] = prev;
    }
  }

  for (let i = 0; i < closes.length; i += 1) {
    if (macd[i] !== null && signal[i] !== null) {
      histogram[i] = (macd[i] as number) - (signal[i] as number);
    }
  }

  return { macd, signal, histogram };
}

function computeMfi(points: CandlePoint[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(points.length).fill(null);

  if (points.length <= period) {
    return result;
  }

  const typicalPrices = points.map(
    (point) => (point.high + point.low + point.close) / 3
  );
  const positiveFlow = new Array(points.length).fill(0);
  const negativeFlow = new Array(points.length).fill(0);

  for (let i = 1; i < points.length; i += 1) {
    const rawFlow = typicalPrices[i] * points[i].volume;

    if (typicalPrices[i] > typicalPrices[i - 1]) {
      positiveFlow[i] = rawFlow;
    } else if (typicalPrices[i] < typicalPrices[i - 1]) {
      negativeFlow[i] = rawFlow;
    }
  }

  let rollingPositive = 0;
  let rollingNegative = 0;

  for (let i = 1; i < points.length; i += 1) {
    rollingPositive += positiveFlow[i];
    rollingNegative += negativeFlow[i];

    if (i > period) {
      rollingPositive -= positiveFlow[i - period];
      rollingNegative -= negativeFlow[i - period];
    }

    if (i >= period) {
      if (rollingNegative === 0) {
        result[i] = 100;
      } else {
        const moneyRatio = rollingPositive / rollingNegative;
        result[i] = 100 - 100 / (1 + moneyRatio);
      }
    }
  }

  return result;
}

function computeBollinger(
  closes: number[],
  period = 20,
  stdDevMultiplier = 2
): {
  upper: Array<number | null>;
  middle: Array<number | null>;
  lower: Array<number | null>;
  percentB: Array<number | null>;
} {
  const upper: Array<number | null> = new Array(closes.length).fill(null);
  const middle: Array<number | null> = new Array(closes.length).fill(null);
  const lower: Array<number | null> = new Array(closes.length).fill(null);
  const percentB: Array<number | null> = new Array(closes.length).fill(null);

  if (closes.length < period) {
    return { upper, middle, lower, percentB };
  }

  for (let i = period - 1; i < closes.length; i += 1) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j += 1) {
      sum += closes[j];
    }

    const mean = sum / period;
    let variance = 0;

    for (let j = i - period + 1; j <= i; j += 1) {
      variance += (closes[j] - mean) ** 2;
    }

    variance /= period;
    const stdDev = Math.sqrt(variance);
    const up = mean + stdDevMultiplier * stdDev;
    const low = mean - stdDevMultiplier * stdDev;

    upper[i] = up;
    middle[i] = mean;
    lower[i] = low;

    percentB[i] = up === low ? 50 : ((closes[i] - low) / (up - low)) * 100;
  }

  return { upper, middle, lower, percentB };
}

function computeAdx(
  points: CandlePoint[],
  period = 14
): {
  adx: Array<number | null>;
  plusDI: Array<number | null>;
  minusDI: Array<number | null>;
} {
  const length = points.length;
  const adx: Array<number | null> = new Array(length).fill(null);
  const plusDI: Array<number | null> = new Array(length).fill(null);
  const minusDI: Array<number | null> = new Array(length).fill(null);

  if (length <= period * 2) {
    return { adx, plusDI, minusDI };
  }

  const tr = new Array(length).fill(0);
  const plusDM = new Array(length).fill(0);
  const minusDM = new Array(length).fill(0);
  const dx = new Array(length).fill(0);

  for (let i = 1; i < length; i += 1) {
    const current = points[i];
    const previous = points[i - 1];

    const upMove = current.high - previous.high;
    const downMove = previous.low - current.low;

    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0;

    const trueRange = Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close)
    );
    tr[i] = trueRange;
  }

  let trSmooth = 0;
  let plusDMSmooth = 0;
  let minusDMSmooth = 0;

  for (let i = 1; i <= period; i += 1) {
    trSmooth += tr[i];
    plusDMSmooth += plusDM[i];
    minusDMSmooth += minusDM[i];
  }

  if (trSmooth !== 0) {
    plusDI[period] = (plusDMSmooth / trSmooth) * 100;
    minusDI[period] = (minusDMSmooth / trSmooth) * 100;
    const denom = (plusDI[period] as number) + (minusDI[period] as number);
    dx[period] =
      denom === 0
        ? 0
        : (Math.abs((plusDI[period] as number) - (minusDI[period] as number)) / denom) * 100;
  }

  for (let i = period + 1; i < length; i += 1) {
    trSmooth = trSmooth - trSmooth / period + tr[i];
    plusDMSmooth = plusDMSmooth - plusDMSmooth / period + plusDM[i];
    minusDMSmooth = minusDMSmooth - minusDMSmooth / period + minusDM[i];

    if (trSmooth === 0) {
      continue;
    }

    plusDI[i] = (plusDMSmooth / trSmooth) * 100;
    minusDI[i] = (minusDMSmooth / trSmooth) * 100;

    const denom = (plusDI[i] as number) + (minusDI[i] as number);
    dx[i] =
      denom === 0
        ? 0
        : (Math.abs((plusDI[i] as number) - (minusDI[i] as number)) / denom) * 100;
  }

  const firstAdxIndex = period * 2 - 1;
  let seed = 0;
  let seedCount = 0;

  for (let i = period; i <= firstAdxIndex; i += 1) {
    seed += dx[i];
    seedCount += 1;
  }

  if (seedCount === period) {
    adx[firstAdxIndex] = seed / period;

    for (let i = firstAdxIndex + 1; i < length; i += 1) {
      adx[i] = ((adx[i - 1] as number) * (period - 1) + dx[i]) / period;
    }
  }

  return { adx, plusDI, minusDI };
}

function computeCmf(points: CandlePoint[], period = 20): Array<number | null> {
  const result: Array<number | null> = new Array(points.length).fill(null);
  const moneyFlowVolume = new Array(points.length).fill(0);

  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const spread = point.high - point.low;
    const multiplier =
      spread === 0
        ? 0
        : ((point.close - point.low) - (point.high - point.close)) / spread;
    moneyFlowVolume[i] = multiplier * point.volume;
  }

  let rollingFlow = 0;
  let rollingVolume = 0;

  for (let i = 0; i < points.length; i += 1) {
    rollingFlow += moneyFlowVolume[i];
    rollingVolume += points[i].volume;

    if (i >= period) {
      rollingFlow -= moneyFlowVolume[i - period];
      rollingVolume -= points[i - period].volume;
    }

    if (i >= period - 1 && rollingVolume !== 0) {
      result[i] = rollingFlow / rollingVolume;
    }
  }

  return result;
}

export function classifyBias(
  quantScore: number | null
): "overbought" | "oversold" | "neutral" | null {
  if (quantScore === null) {
    return null;
  }

  if (quantScore >= 35) {
    return "overbought";
  }

  if (quantScore <= -35) {
    return "oversold";
  }

  return "neutral";
}

export function enrichWithIndicators(points: CandlePoint[]): MarketPoint[] {
  const closes = points.map((point) => point.close);
  const rsi = computeRsi(closes);
  const stochastic = computeStochastic(points);
  const bollinger = computeBollinger(closes);
  const macd = computeMacd(closes);
  const mfi = computeMfi(points);
  const adxData = computeAdx(points);
  const cmf = computeCmf(points);

  return points.map((point, index) => {
    const scoreInputs: number[] = [];

    if (rsi[index] !== null) {
      scoreInputs.push(((rsi[index] as number) - 50) * 2);
    }

    if (stochastic.k[index] !== null && stochastic.d[index] !== null) {
      const stochMid = ((stochastic.k[index] as number) + (stochastic.d[index] as number)) / 2;
      scoreInputs.push((stochMid - 50) * 2);
    }

    if (mfi[index] !== null) {
      scoreInputs.push(((mfi[index] as number) - 50) * 2);
    }

    if (bollinger.percentB[index] !== null) {
      scoreInputs.push(((bollinger.percentB[index] as number) - 50) * 2);
    }

    if (cmf[index] !== null) {
      scoreInputs.push((cmf[index] as number) * 100);
    }

    const quantScoreRaw =
      scoreInputs.length === 0
        ? null
        : clamp(
            scoreInputs.reduce((acc, value) => acc + value, 0) / scoreInputs.length,
            -100,
            100
          );
    const quantScore = round(quantScoreRaw, 2);

    return {
      ...point,
      rsi: round(rsi[index]),
      stochasticK: round(stochastic.k[index]),
      stochasticD: round(stochastic.d[index]),
      bollingerUpper: round(bollinger.upper[index], 4),
      bollingerMiddle: round(bollinger.middle[index], 4),
      bollingerLower: round(bollinger.lower[index], 4),
      bollingerPercentB: round(bollinger.percentB[index], 2),
      macd: round(macd.macd[index], 4),
      macdSignal: round(macd.signal[index], 4),
      macdHistogram: round(macd.histogram[index], 4),
      mfi: round(mfi[index]),
      adx: round(adxData.adx[index], 2),
      plusDI: round(adxData.plusDI[index], 2),
      minusDI: round(adxData.minusDI[index], 2),
      cmf: round(cmf[index], 4),
      quantScore,
      quantBias: classifyBias(quantScore),
    };
  });
}
