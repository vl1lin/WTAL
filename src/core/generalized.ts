import type { BaseData } from "./welltest";

interface GeneralizedPoint {
  time_s: number;
  normalizedPressure: number;
  row: number;
}

type GeneralizedResult = { points: GeneralizedPoint[]; error?: never } | { points?: never; error: string };

/** Сшить режимы одного исследования, накапливая время и (p − p₀) / q. Все входы в СИ. */
export function generalizedPoints(base: BaseData, rateBeforeM3s: number, overrideM3s?: number): GeneralizedResult {
  if (overrideM3s !== undefined && (!Number.isFinite(overrideM3s) || overrideM3s === 0)) {
    return { error: "Укажите ненулевой дебит в параметрах графика." };
  }
  if (overrideM3s === undefined && base.warning) return { error: base.warning };
  if (base.rows.length < 2) return { error: "Нужны хотя бы две строки времени и давления." };

  const order = base.rows.map((_, i) => i);
  if (base.hist_s.some((time, i) => i > 0 && time < base.hist_s[i - 1]!)) {
    order.sort((a, b) => base.hist_s[a]! - base.hist_s[b]!);
  }
  if (overrideM3s !== undefined) {
    const first = order[0]!;
    return {
      points: order.map((i) => ({
        time_s: base.hist_s[i]! - base.hist_s[first]!,
        normalizedPressure: (base.p_Pa[i]! - base.p_Pa[first]!) / overrideM3s,
        row: base.rows[i]!,
      })),
    };
  }
  const points: GeneralizedPoint[] = [];
  let rateIndex = 0;
  let previousActiveRate = Number.isFinite(rateBeforeM3s) ? rateBeforeM3s : 0;
  let currentRate = previousActiveRate || undefined;
  let regime = 0;
  let previousRegime = -1;
  let startTime = 0;
  let startPressure = 0;
  let offsetTime = 0;
  let offsetPressure = 0;

  const changeRate = (rate: number): void => {
    if (rate === currentRate) return;
    currentRate = rate;
    if (rate !== 0) previousActiveRate = rate;
    regime++;
  };

  for (const i of order) {
    const time = base.hist_s[i]!;
    const pressure = base.p_Pa[i]!;
    if (base.rates) {
      while (rateIndex < base.rates.length && base.rates[rateIndex]!.t_s <= time + 1e-9) {
        changeRate(base.rates[rateIndex++]!.q_m3_s);
      }
    } else {
      const rowRate = base.q_m3_s[i];
      if (rowRate !== undefined && Number.isFinite(rowRate)) changeRate(rowRate);
    }
    // Для остановки берём последний ненулевой дебит до неё.
    if (previousActiveRate === 0) {
      return { error: `Не задан ненулевой дебит для строки ${base.rows[i]! + 1}. Проверьте таблицу дебитов и настройки исследования.` };
    }
    if (regime !== previousRegime) {
      const last = points[points.length - 1];
      offsetTime = last?.time_s ?? 0;
      offsetPressure = last?.normalizedPressure ?? 0;
      startTime = time;
      startPressure = pressure;
      previousRegime = regime;
    }
    points.push({
      time_s: offsetTime + (time - startTime),
      normalizedPressure: offsetPressure + (pressure - startPressure) / previousActiveRate,
      row: base.rows[i]!,
    });
  }
  return { points };
}

/** Обнулить одну серию по первой точке. X — MR Sup(√Δt) в √ч, Y — давление в атм. */
export function relativeCombinedPoints<T extends { x: number; y: number }>(points: T[], rateM3d: number): T[] {
  const first = points[0];
  if (!first || !Number.isFinite(rateM3d) || rateM3d === 0) return [];
  const normalizedStart = first.y / rateM3d;
  return points.map((p) => ({ ...p, x: p.x - first.x, y: p.y / rateM3d - normalizedStart }));
}
