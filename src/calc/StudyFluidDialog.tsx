import { useId, useState } from "react";
import { parseUserNumber } from "../core/formula";
import type { MixtureProperties } from "../core/types";
import { fromSI, toSI } from "../core/units";
import { Modal } from "../dialogs/common";

const FIELDS = [
  ["fvf", "Объёмный коэффициент B, м³/м³", "fvf", "m3/m3"],
  ["viscosity_Pa_s", "Вязкость μ, сПз", "viscosity", "cP"],
  ["compressibility_1_Pa", "Общая сжимаемость Ct, 1/бар", "compressibility", "1/bar"],
] as const;

export function StudyFluidDialog({ studyName, values, hasOverride, onClose, onSave }: {
  studyName: string;
  values: MixtureProperties;
  hasOverride: boolean;
  onClose(): void;
  onSave(fluid?: MixtureProperties): void;
}) {
  const formId = useId();
  const [texts, setTexts] = useState(() => Object.fromEntries(
    FIELDS.map(([key, , dim, unit]) => [key, String(fromSI(values[key], dim, unit)).replace(".", ",")]),
  ));
  const [fvf, viscosity, compressibility] = FIELDS.map(([key]) => parseUserNumber(texts[key] ?? ""));
  const valid = fvf != null && fvf > 0 && viscosity != null && viscosity > 0 && compressibility != null && compressibility > 0;

  return (
    <Modal title="Свойства смеси исследования" sub={studyName} width={460} onClose={onClose} footer={
      <>
        {hasOverride && <button type="button" className="btn" onClick={() => onSave()}>Вернуть общие</button>}
        <span className="grow" />
        <button type="button" className="btn" onClick={onClose}>Отмена</button>
        <button type="submit" form={formId} className="btn primary" disabled={!valid}>Сохранить</button>
      </>
    }>
      <form className="col gap" id={formId} onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSave({
          fvf,
          viscosity_Pa_s: toSI(viscosity, "viscosity", "cP"),
          compressibility_1_Pa: toSI(compressibility, "compressibility", "1/bar"),
        });
      }}>
        <span className="small muted">Введите готовые значения из столбцов N:P листа «Расчёт площадей».</span>
        {FIELDS.map(([key, label]) => (
          <label key={key} className="lbl">
            {label}
            <input className="input mono" inputMode="decimal" value={texts[key]} onChange={(e) => setTexts({ ...texts, [key]: e.target.value })} />
          </label>
        ))}
        {!valid && <span className="small muted">Все три значения должны быть больше нуля.</span>}
      </form>
    </Modal>
  );
}
