/**
 * Расчёт площади поверхности трещин ГРП по инварианте (наклону на графике √t).
 * Повторяет методику из Excel пользователя, но все величины — в СИ.
 *
 * Схема:
 *   CalcState ──mixture()──► свойства смеси (B, μ, cₜ, ρ)
 *   + данные исследования (q, φ, m) ──fractureArea()──► A, Σx_f, x̄_f
 *
 * Формулы:
 *   B = Bн·(1−W) + Bв·W
 *   μ = μн·μв / (W·μн + (1−W)·μв)
 *   cₜ = cск + (1−W)·cн + W·cв
 *   k = K_рад / n
 *   A = 2·q·B / (√π·m) · √(μ / (cₜ·k·φ))
 *   Σx_f = A / (4·h),  x̄_f = Σx_f / n
 */
import type { CalcState, FluidProps, MixtureProperties } from "./types";
import { toSI } from "./units";

/** Коэффициенты книги: T = (Kрад / n) × 1,02·10⁻¹⁵, а Q подставляется числом в баровых единицах. */
export const EXCEL_PERMEABILITY_FACTOR = 1.02e-15 / toSI(1, "permeability", "mD");
export const EXCEL_INVARIANT_FACTOR = toSI(1, "invariant", "bar/h05") / toSI(1, "invariant", "atm/h05");

/**
 * Свойства смеси нефть+вода.
 * @param s состояние калькулятора (СИ)
 * @returns объёмный коэффициент, вязкость (Па·с), сжимаемость (1/Па), плотность (кг/м³)
 */
export function mixture(s: CalcState): FluidProps {
  const w = s.waterCut;
  const o = s.oil;
  const wa = s.water;
  const den = w * o.viscosity_Pa_s + (1 - w) * wa.viscosity_Pa_s;
  return {
    fvf: o.fvf * (1 - w) + wa.fvf * w,
    viscosity_Pa_s: den > 0 ? (o.viscosity_Pa_s * wa.viscosity_Pa_s) / den : Number.NaN,
    compressibility_1_Pa: s.rockCompressibility_1_Pa + (1 - w) * o.compressibility_1_Pa + w * wa.compressibility_1_Pa,
    density_kg_m3: o.density_kg_m3 * (1 - w) + wa.density_kg_m3 * w,
  };
}

export interface FractureResult {
  area_m2: number;
  sumHalfLength_m: number;
  meanLength_m: number;
}

/**
 * Площадь поверхности трещин и полудлины для одного исследования.
 * @param s состояние калькулятора (СИ)
 * @param rate_m3_s дебит, м³/с
 * @param porosity пористость, д.ед.
 * @param invariant_Pa_s05 инварианта m, Па/с^0.5
 * @param fluid готовые свойства смеси, при отсутствии рассчитываются из общих параметров
 * @returns A (м²), Σx_f (м), x̄_f (м); NaN при некорректных входных данных
 */
export function fractureArea(
  s: CalcState,
  rate_m3_s: number,
  porosity: number,
  invariant_Pa_s05: number,
  fluid: MixtureProperties = mixture(s),
): FractureResult {
  const k = (s.kRad_m2 / s.fractures) * EXCEL_PERMEABILITY_FACTOR;
  const invariant = invariant_Pa_s05 * EXCEL_INVARIANT_FACTOR;
  const A =
    ((2 * rate_m3_s * fluid.fvf) / (Math.sqrt(Math.PI) * invariant)) *
    Math.sqrt(fluid.viscosity_Pa_s / (fluid.compressibility_1_Pa * k * porosity));
  const sum = A / (4 * s.h_m);
  return { area_m2: A, sumHalfLength_m: sum, meanLength_m: sum / s.fractures };
}
