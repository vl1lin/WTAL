import { useState } from "react";
import { CHART_NAMES, newChart } from "../core/factory";
import { useApp } from "../store";
import { Modal } from "./common";

export function CombinedChartDialog() {
  const studies = useApp((s) => s.project.studies);
  const activeStudyId = useApp((s) => s.activeStudyId);
  const available = studies.filter((s) => !s.isMain && !s.isBuilder);
  const [picked, setPicked] = useState(() => available.filter((s) => s.id === activeStudyId).map((s) => s.id));
  const order = picked.filter((id) => available.some((s) => s.id === id));
  const st = useApp.getState();
  const close = (): void => st.setDialog(null);
  const create = (): void => {
    const [first, ...rest] = order;
    if (!first || rest.length === 0) return;
    st.setActiveStudy(first);
    if (st.view === "charts" && st.chartsFilter && !st.chartsFilter.includes(first)) {
      st.setChartsFilter([...st.chartsFilter, first]);
    }
    st.addChart(newChart("combined", first, { continuationStudyIds: rest }));
    close();
  };

  return (
    <Modal title={CHART_NAMES.combined} width={500} onClose={close} footer={
      <>
        <button type="button" className="btn" onClick={close}>Отмена</button>
        <button type="button" className="btn primary" disabled={order.length < 2} onClick={create}>Построить</button>
      </>
    }>
      <div className="col gap">
        <p className="muted small">Отметьте хотя бы два исследования в порядке сшивки. Номер показывает место исследования на графике.</p>
        <fieldset>
          <legend>Исследования</legend>
          {available.map((s) => {
            const position = order.indexOf(s.id);
            return (
              <label key={s.id} className="check-row">
                <input type="checkbox" checked={position >= 0} onChange={(e) => {
                  setPicked(e.target.checked ? [...order, s.id] : order.filter((id) => id !== s.id));
                }} />
                {s.name}
                {position >= 0 && <span className="muted small">№ {position + 1}</span>}
              </label>
            );
          })}
        </fieldset>
      </div>
    </Modal>
  );
}
