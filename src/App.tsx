/**
 * Корневой компонент.
 *
 * Схема экрана:
 *   TopBar (вид, проект, загрузка, вкладки исследований)
 *   ├─ Sidebar (инструменты) — в видах «Таблица + графики» и «Только графики»
 *   ├─ view = split  : DataTable | разделитель | ChartArea (+ LineInfo)
 *   ├─ view = charts : ChartGrid (+ LineInfo)
 *   ├─ view = calc   : Calculator
 *   ├─ view = builder: BuilderView (построитель графиков по загруженным данным)
 *   ├─ StatusBar
 *   └─ активный диалог (store.dialog)
 */
import { useRef, useState } from "react";
import { useApp } from "./store";
import { useCursor } from "./charts/cursor";
import { TopBar } from "./ui/TopBar";
import { Sidebar } from "./ui/Sidebar";
import { DataTable } from "./table/DataTable";
import { ChartArea, ChartGrid } from "./charts/ChartHost";
import { LineInfo } from "./charts/LineInfo";
import { Calculator } from "./calc/Calculator";
import { ImportDialog } from "./dialogs/ImportDialog";
import { ChartSettingsDialog, ColumnsChartDialog, FlexDialog, PointStyleDialog, TrendDialog } from "./dialogs/ChartDialogs";
import { ColumnPropsDialog, NewColumnDialog, StudyDialog } from "./dialogs/ColumnDialogs";
import { CombinedChartDialog } from "./dialogs/CombinedChartDialog";
import { CreateStudyDialog } from "./dialogs/CreateStudyDialog";
import { BuilderCombinedDialog } from "./builder/BuilderCombinedDialog";
import { BuilderView } from "./builder/BuilderView";
import { BuilderImportDialog, BuilderRenameDialog, OverlayDialog } from "./builder/BuilderDialogs";

const TOOL_NAMES: Record<string, string> = {
  pan: "Рука — перетаскивание графика",
  zoom: "Приблизить — выделите область рамкой (двойной клик — по умолчанию)",
  rect: "Выделение прямоугольником",
  lasso: "Выделение лассо",
  click: "Выделение по точкам (Shift — добавить)",
  line2: "Отрезок по двум точкам — два клика (с Ctrl — прямая на весь график)",
  curve: "Кривая через точки — клики по узлам; двойной клик, Enter или ПКМ — завершить, Esc — отменить",
  pickline: "Выбор прямой — клик по прямой",
  info: "Информация о прямой — клик по прямой",
  editline: "Изменить — Ctrl: по горизонтали, Shift: по вертикали, Alt + узел: длина",
};

/** Координаты курсора над графиком (вместо подписи на самом графике). */
function StatusCursor() {
  const c = useCursor((s) => s.cursor);
  return (
    <span className="status-cursor mono" aria-live="off">
      {c ? `${c.xLabel} = ${c.x}   ${c.yLabel} = ${c.y}` : ""}
    </span>
  );
}

function Dialogs() {
  const d = useApp((s) => s.dialog);
  if (!d) return null;
  switch (d.kind) {
    case "import":
      return <ImportDialog initialPart={d.part ?? "p"} />;
    case "flex":
      return <FlexDialog rows={d.rows} />;
    case "columnsChart":
      return <ColumnsChartDialog />;
    case "combinedChart":
      return <CombinedChartDialog initialStudyIds={d.studyIds} />;
    case "newColumn":
      return <NewColumnDialog />;
    case "columnProps":
      return <ColumnPropsDialog columnId={d.columnId} part={d.part} />;
    case "chartSettings":
      return <ChartSettingsDialog chartId={d.chartId} />;
    case "trend":
      return <TrendDialog chartId={d.chartId} />;
    case "study":
      return <StudyDialog studyId={d.studyId} />;
    case "createStudy":
      return <CreateStudyDialog />;
    case "pointStyle":
      return <PointStyleDialog chartId={d.chartId} />;
    case "builderImport":
      return <BuilderImportDialog chartId={d.chartId} />;
    case "overlay":
      return <OverlayDialog />;
    case "builderCombined":
      return <BuilderCombinedDialog />;
    case "builderRename":
      return <BuilderRenameDialog key={d.studyId} studyId={d.studyId} />;
  }
}

function Welcome() {
  const st = useApp.getState();
  return (
    <div className="welcome">
      <h1>Анализ ГДИС в браузере</h1>
      <p>Загрузите данные исследования из буфера обмена или файла — или посмотрите на демо-данных, как всё работает.</p>
      <div className="row gap">
        <button type="button" className="btn primary big" onClick={() => st.setDialog({ kind: "import" })}>Загрузить данные</button>
        <button type="button" className="btn big" onClick={() => st.loadDemo()}>Открыть демо-исследования</button>
      </div>
      <p className="muted small">Проект сохраняется в этом браузере автоматически. Чтобы перенести на другой компьютер — «Проект → Сохранить в файл».</p>
    </div>
  );
}

export function App() {
  const view = useApp((s) => s.view);
  const tool = useApp((s) => s.tool);
  const studyId = useApp((s) => s.activeStudyId);
  const study = useApp((s) => s.project.studies.find((x) => x.id === s.activeStudyId));
  const sel = useApp((s) => (s.activeStudyId ? (s.selection[s.activeStudyId]?.length ?? 0) : 0));
  const tablePart = useApp((s) => s.tablePart);
  const [tableW, setTableW] = useState(360);
  const [showTable, setShowTable] = useState(true);
  const drag = useRef<{ x: number; w: number } | null>(null);

  return (
    <div className="app">
      <TopBar />
      <div className="body">
        {view !== "calc" && <Sidebar />}
        {view === "calc" ? (
          <Calculator />
        ) : view === "builder" ? (
          <BuilderView />
        ) : !study || !studyId ? (
          view === "charts" ? <ChartGrid /> : <Welcome />
        ) : view === "split" ? (
          <>
            {!showTable ? (
              <button type="button" className="side-tab" onClick={() => setShowTable(true)} title="Показать таблицу">
                Таблица ⟩
              </button>
            ) : (
            <>
            <div className="table-wrap" style={{ width: tableW }}>
              <DataTable study={study} part={tablePart} />
              <button type="button" className="icon-btn table-hide" aria-label="Скрыть таблицу" title="Скрыть таблицу — больше места для графиков" onClick={() => setShowTable(false)}>
                ⟨
              </button>
            </div>
            <div
              className="splitter"
              role="separator"
              aria-orientation="vertical"
              onPointerDown={(e) => {
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, w: tableW };
              }}
              onPointerMove={(e) => {
                if (drag.current) setTableW(Math.max(240, Math.min(window.innerWidth - 500, drag.current.w + e.clientX - drag.current.x)));
              }}
              onPointerUp={() => (drag.current = null)}
            />
            </>
            )}
            <main className="main-charts">
              <ChartArea studyId={studyId} />
              <LineInfo />
            </main>
          </>
        ) : (
          <main className="main-charts">
            <ChartGrid />
            <LineInfo />
          </main>
        )}
      </div>
      <footer className="statusbar">
        {view !== "calc" && <span className="status-tool">Инструмент: <b>{TOOL_NAMES[tool]}</b></span>}
        {sel > 0 && <span>Выделено строк: <b>{sel}</b></span>}
        <span className="grow" />
        <StatusCursor />
        <span className="muted">Колесо — масштаб · средняя кнопка — сдвиг · ПКМ — параметры</span>
      </footer>
      <Dialogs />
    </div>
  );
}
