import { useState } from "react";
import { CHART_NAMES, newChart } from "../core/factory";
import { useApp } from "../store";
import { Modal } from "./common";
import { parseStudyRates, StudyRateInput } from "./StudyRateInput";

export function CombinedChartDialog() {
  const studies = useApp((s) => s.project.studies);
  const activeStudyId = useApp((s) => s.activeStudyId);
  const available = studies.filter((s) => !s.isMain && !s.isBuilder);
  const [picked, setPicked] = useState(() => available.filter((s) => s.id === activeStudyId).map((s) => s.id));
  const [rateTexts, setRateTexts] = useState<Record<string, string>>({});
  const order = picked.filter((id) => available.some((s) => s.id === id));
  const { overrides, invalid } = parseStudyRates(order, rateTexts);
  const st = useApp.getState();
  const close = (): void => st.setDialog(null);
  const create = (): void => {
    const [first, ...rest] = order;
    if (!first || rest.length === 0 || invalid.size > 0) return;
    st.setActiveStudy(first);
    if (st.view === "charts" && st.chartsFilter && !st.chartsFilter.includes(first)) {
      st.setChartsFilter([...st.chartsFilter, first]);
    }
    st.addChart(newChart("combined", first, { continuationStudyIds: rest, rateOverridesM3s: overrides }));
    close();
  };

  return (
    <Modal title={CHART_NAMES.combined} width={500} onClose={close} footer={
      <>
        <button type="button" className="btn" onClick={close}>Отмена</button>
        <button type="button" className="btn primary" disabled={order.length < 2 || invalid.size > 0} onClick={create}>Построить</button>
      </>
    }>
      <div className="col gap">
        <p className="muted small">Отметьте хотя бы два исследования в порядке сшивки. Номер показывает место исследования на графике.</p>
        <fieldset>
          <legend>Исследования и дебиты</legend>
          <div className="study-rate-row small muted">
            <span>Исследование</span><span>Дебит, м³/сут</span>
          </div>
          {available.map((s) => {
            const position = order.indexOf(s.id);
            return (
              <div key={s.id} className="study-rate-row">
                <label className="check-row">
                  <input type="checkbox" checked={position >= 0} onChange={(e) => {
                    setPicked(e.target.checked ? [...order, s.id] : order.filter((id) => id !== s.id));
                  }} />
                  {s.name}
                  {position >= 0 && <span className="muted small">№ {position + 1}</span>}
                </label>
                <StudyRateInput name={s.name} value={rateTexts[s.id] ?? ""} invalid={invalid.has(s.id)}
                  onChange={(text) => setRateTexts((prev) => ({ ...prev, [s.id]: text }))} />
              </div>
            );
          })}
        </fieldset>
        <span className="small muted">Введённый дебит применяется ко всему исследованию. Пустое поле берёт дебит из данных исследования.</span>
        {invalid.size > 0 && <div className="banner warn small" role="alert">Введите ненулевой дебит или оставьте поле пустым.</div>}
      </div>
    </Modal>
  );
}
