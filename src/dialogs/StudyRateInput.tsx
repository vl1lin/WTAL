import { parseUserNumber } from "../core/formula";
import { toSI } from "../core/units";

export function parseStudyRates(ids: string[], texts: Record<string, string>) {
  const values: [string, number][] = [];
  const invalid = new Set<string>();
  for (const id of ids) {
    const text = texts[id]?.trim();
    if (!text) continue;
    const value = parseUserNumber(text);
    const rate = value === null ? 0 : toSI(value, "rate", "m3/d");
    if (rate === 0) invalid.add(id);
    else values.push([id, rate]);
  }
  return { overrides: values.length ? Object.fromEntries(values) : undefined, invalid };
}

export function StudyRateInput({ name, value, invalid, placeholder = "Авто", onChange }: {
  name: string;
  value: string;
  invalid: boolean;
  placeholder?: string;
  onChange(value: string): void;
}) {
  return (
    <input
      className="input small study-rate-input"
      aria-label={`Дебит, м³/сут — ${name}`}
      aria-invalid={invalid}
      inputMode="decimal"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
