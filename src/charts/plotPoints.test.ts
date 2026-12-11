import { describe, expect, it } from "vitest";
import { indexPlotPoints, plotRange, visitLinePoints } from "./plotPoints";

describe("chart point index", () => {
  it("uses axis coordinates and includes duplicate points at the selection boundaries", () => {
    const indexed = indexPlotPoints([
      { x: 10, y: 100, row: 9 }, { x: 100, y: 1, row: 5 },
      { x: 0, y: 1, row: 1 }, { x: 10, y: 10, row: 7 }, { x: 1, y: 1, row: 4 },
    ], true, true);
    expect(indexed.monotone).toBe(false);
    expect(indexed.points.map((p) => p.row)).toEqual([9, 5, 7, 4]);
    const [from, to] = plotRange(indexed.byX, 1, 1);
    expect(indexed.byX.slice(from, to).map((p) => [p.row, p.y])).toEqual([[9, 2], [7, 1]]);
    expect(plotRange(indexed.byX, 3, 4)).toEqual([4, 4]);
  });

  it("keeps extrema in input order and starts a new path after missing data", () => {
    const indexed = indexPlotPoints(
      [1, 12, 4, -8, 2, NaN, 2, 3].map((y, row) => ({ x: 10 - row, y, row })), false, false,
    );
    expect(indexed.descending).toBe(true);
    const result: [number, boolean][] = [];
    visitLinePoints(indexed.points, 0, indexed.points.length, () => 0, (p, startsPath) => {
      result.push([p.row, startsPath]);
    });
    expect(result).toEqual([[0, true], [1, false], [3, false], [4, false], [6, true], [7, false]]);
  });
});
