import { useState } from "react";
import { CHART_NAMES } from "../core/factory";
import { UNITS } from "../core/units";
import { Modal, UnitSelect } from "../dialogs/common";
import { parseStudyRates, StudyRateInput } from "../dialogs/StudyRateInput";
import { useApp } from "../store";
import { SERIES_COLORS, splitHeader } from "./BuilderDialogs";
import { combineBuilderSeries } from "./combinedChart";

const inputUnit = (name: string, dimension: "time" | "pressure"): string => {
  const raw = splitHeader(name).unit.toLowerCase();
  const hint = dimension === "time"
    ? (name.match(/(?:[(,])\s*(?:√\s*)?(hr|h|ч|min|мин|s|sec|с|d|сут)(?=\s*(?:\*\*|\^|[),]|$))/i)?.[1]?.toLowerCase() ?? raw)
    : raw;
  return (UNITS[dimension].find((u) => [u.key.toLowerCase(), u.label.toLowerCase()].includes(hint === "hr" ? "h" : hint === "sec" ? "s" : hint)) ?? UNITS[dimension][0])!.key;
};

export function BuilderCombinedDialog() {
  const study = useApp((s) => s.project.studies.find((x) => x.id === s.activeStudyId && x.isBuilder));
  const charts = useApp((s) => s.project.charts);
  const [picked, setPicked] = useState<string[]>([]);
  const [rateTexts, setRateTexts] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, { time?: string; pressure?: string }>>({});
  const [error, setError] = useState("");
  const st = useApp.getState();

  const columns = new Map(study?.columns.map((c) => [c.id, c]));
  const series = charts.filter((c) => c.studyId === study?.id && c.kind === "columns").flatMap((c) =>
    (c.yColumns ?? []).flatMap((y, i) => {
      const xColumn = columns.get(y.xColumnId ?? c.xColumn ?? "");
      const yColumn = columns.get(y.columnId);
      if (!xColumn || !yColumn || xColumn.id === yColumn.id) return [];
      const id = `${c.id}:${i}`;
      return [{
        id, name: `${c.name} · ${splitHeader(yColumn.name).name}`, xColumn, yColumn,
        timeUnit: units[id]?.time ?? inputUnit(xColumn.name, "time"),
        pressureUnit: units[id]?.pressure ?? inputUnit(yColumn.name, "pressure"),
      }];
    }),
  );
  const byId = new Map(series.map((s) => [s.id, s]));
  const order = picked.filter((id) => byId.has(id));
  const { overrides, invalid } = parseStudyRates(order, rateTexts);
  const canBuild = order.length >= 2 && order.every((id) => overrides?.[id] !== undefined);
  const close = (): void => st.setDialog(null);
  const build = (): void => {
    if (!study || !overrides || !canBuild) return;
    const result = combineBuilderSeries(study, order.map((id, i) => ({
      ...byId.get(id)!,
      rateM3s: overrides[id]!,
      color: SERIES_COLORS[i % SERIES_COLORS.length]!,
    })));
    if ("error" in result) {
      setError(result.error);
      return;
    }
    st.builderAddData(study.id, result.columns, result.chart);
    close();
  };
  const setUnit = (id: string, dimension: "time" | "pressure", value: string): void => {
    setError("");
    setUnits((prev) => ({ ...prev, [id]: { ...prev[id], [dimension]: value } }));
  };

  return (
    <Modal title={CHART_NAMES.combined} width={730} onClose={close} footer={
      <>
        <button type="button" className="btn" onClick={close}>Отмена</button>
        <button type="button" className="btn primary" disabled={!canBuild} onClick={build}>Построить</button>
      </>
    }>
      <div className="col gap">
        {series.length < 2 ? (
          <p className="banner warn small">Загрузите в этот набор хотя бы две серии со столбцами MR Sup[sqrt(dTime)] и давления.</p>
        ) : (
          <p className="muted small">Выберите серии с готовой абсциссой MR Sup[sqrt(dTime)] и давлением. Для каждой задайте единицы и дебит.</p>
        )}
        {series.length > 0 && (
          <fieldset>
            <legend>Серии текущего набора</legend>
            <div className="builder-combined-row small muted">
              <span>График и серия</span><span>MR Sup (X)</span><span>Давление (Y)</span><span>Дебит, м³/сут</span>
            </div>
            {series.map((s) => {
              const position = order.indexOf(s.id);
              return (
                <div key={s.id} className="builder-combined-row">
                  <label className="check-row">
                    <input type="checkbox" checked={position >= 0} onChange={(e) => {
                      setError("");
                      setPicked(e.target.checked ? [...order, s.id] : order.filter((id) => id !== s.id));
                    }} />
                    <span>{s.name}</span>
                    {position >= 0 && <span className="muted small">№ {position + 1}</span>}
                  </label>
                  <select className="input small" aria-label={`Единицы MR Sup — ${s.name}`} value={s.timeUnit} onChange={(e) => setUnit(s.id, "time", e.target.value)}>
                    {UNITS.time.map((u) => <option key={u.key} value={u.key}>√{u.label}</option>)}
                  </select>
                  <UnitSelect dim="pressure" value={s.pressureUnit} label={`давление — ${s.name}`} small onChange={(v) => setUnit(s.id, "pressure", v)} />
                  <StudyRateInput name={s.name} value={rateTexts[s.id] ?? ""} invalid={invalid.has(s.id)} placeholder="—"
                    onChange={(value) => {
                      setError("");
                      setRateTexts((prev) => ({ ...prev, [s.id]: value }));
                    }} />
                </div>
              );
            })}
          </fieldset>
        )}
        {invalid.size > 0 && <div className="banner warn small" role="alert">Дебит должен быть числом, отличным от нуля.</div>}
        {error && <div className="banner warn small" role="alert">{error}</div>}
      </div>
    </Modal>
  );
}
