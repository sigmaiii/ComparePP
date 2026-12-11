import { describe, expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import {
  computeSideDiffLayout,
  mapAnchorsThroughChanges,
  normalizeAnchors,
  removeAnchorAtLine,
  upsertAnchor,
} from "./anchorUtils";
import type { AlignedRow, DiffHunk } from "@/api/tauri";

describe("anchorUtils", () => {
  it("normalizes out-of-bounds, unsorted, and crossing anchors", () => {
    const result = normalizeAnchors(
      [
        { leftLine: 0, rightLine: 1 },
        { leftLine: 5, rightLine: 2 },
        { leftLine: 2, rightLine: 4 },
        { leftLine: 1, rightLine: 1 },
        { leftLine: 3, rightLine: 3 },
        { leftLine: 20, rightLine: 20 },
      ],
      10,
      10,
    );

    expect(result).toEqual([
      { leftLine: 1, rightLine: 1 },
      { leftLine: 2, rightLine: 4 },
    ]);
  });

  it("replaces crossing or duplicate-line anchors on upsertAnchor", () => {
    const initial = [
      { leftLine: 2, rightLine: 2 },
      { leftLine: 5, rightLine: 6 },
    ];
    // Adding (4, 8) crosses (5, 6), so (5, 6) should be replaced cleanly.
    const next = upsertAnchor(initial, { leftLine: 4, rightLine: 8 }, 10, 10);
    expect(next).toEqual([
      { leftLine: 2, rightLine: 2 },
      { leftLine: 4, rightLine: 8 },
    ]);
  });

  it("removes anchor by side and line number", () => {
    const anchors = [
      { leftLine: 2, rightLine: 3 },
      { leftLine: 5, rightLine: 7 },
    ];
    expect(removeAnchorAtLine(anchors, "left", 2)).toEqual([{ leftLine: 5, rightLine: 7 }]);
    expect(removeAnchorAtLine(anchors, "right", 7)).toEqual([{ leftLine: 2, rightLine: 3 }]);
  });

  it("shifts anchors downward when lines are inserted above them", () => {
    const startState = EditorState.create({ doc: "L1\nL2\nL3\nL4\nL5" });
    const tr = startState.update({
      changes: { from: 0, insert: "NEW1\nNEW2\n" },
    });

    const mapped = mapAnchorsThroughChanges(
      [{ leftLine: 3, rightLine: 4 }],
      "left",
      startState.doc,
      tr.state.doc,
      tr.changes,
    );

    expect(mapped).toEqual([{ leftLine: 5, rightLine: 4 }]);
  });

  it("shifts anchors upward when lines above are deleted", () => {
    const startState = EditorState.create({ doc: "L1\nL2\nL3\nL4\nL5" });
    // Delete "L1\nL2\n" (chars 0..6)
    const tr = startState.update({
      changes: { from: 0, to: 6 },
    });

    const mapped = mapAnchorsThroughChanges(
      [{ leftLine: 4, rightLine: 5 }],
      "left",
      startState.doc,
      tr.state.doc,
      tr.changes,
    );

    expect(mapped).toEqual([{ leftLine: 2, rightLine: 5 }]);
  });

  it("removes an anchor when its pinned line is deleted", () => {
    const startState = EditorState.create({ doc: "L1\nL2\nL3" });
    const line2 = startState.doc.line(2);
    // Delete line 2 including its trailing newline
    const tr = startState.update({
      changes: { from: line2.from, to: line2.to + 1 },
    });

    const mapped = mapAnchorsThroughChanges(
      [{ leftLine: 2, rightLine: 2 }],
      "left",
      startState.doc,
      tr.state.doc,
      tr.changes,
    );

    expect(mapped).toEqual([]);
  });

  it("keeps an anchor when text is edited inline on the pinned line", () => {
    const startState = EditorState.create({ doc: "L1\nhello\nL3" });
    const line2 = startState.doc.line(2);
    const tr = startState.update({
      changes: { from: line2.from, to: line2.to, insert: "hello world" },
    });

    const mapped = mapAnchorsThroughChanges(
      [{ leftLine: 2, rightLine: 5 }],
      "left",
      startState.doc,
      tr.state.doc,
      tr.changes,
    );

    expect(mapped).toEqual([{ leftLine: 2, rightLine: 5 }]);
  });

  it("computes leading and middle spacer blocks, anchor flags, inline spans, and hunk markers", () => {
    const rows: AlignedRow[] = [
      {
        kind: "insert",
        leftLineNumber: null,
        rightLineNumber: 1,
        leftText: null,
        rightText: "added top",
        leftInline: [],
        rightInline: [],
        isAnchor: false,
      },
      {
        kind: "equal",
        leftLineNumber: 1,
        rightLineNumber: 2,
        leftText: "same",
        rightText: "same",
        leftInline: [],
        rightInline: [],
        isAnchor: true,
      },
      {
        kind: "replace",
        leftLineNumber: 2,
        rightLineNumber: 3,
        leftText: "foo",
        rightText: "bar",
        leftInline: [{ start: 0, end: 3, changed: true }],
        rightInline: [{ start: 0, end: 3, changed: true }],
        isAnchor: false,
      },
      {
        kind: "delete",
        leftLineNumber: 3,
        rightLineNumber: null,
        leftText: "only left 1",
        rightText: null,
        leftInline: [],
        rightInline: [],
        isAnchor: false,
      },
      {
        kind: "delete",
        leftLineNumber: 4,
        rightLineNumber: null,
        leftText: "only left 2",
        rightText: null,
        leftInline: [],
        rightInline: [],
        isAnchor: false,
      },
    ];

    const hunks: DiffHunk[] = [
      { id: 0, kind: "insert", startRow: 0, endRow: 0 },
      { id: 1, kind: "equal", startRow: 1, endRow: 1 },
      { id: 2, kind: "replace", startRow: 2, endRow: 2 },
      { id: 3, kind: "delete", startRow: 3, endRow: 4 },
    ];

    const leftLayout = computeSideDiffLayout(rows, hunks, "left");
    expect(leftLayout.spacers).toEqual([{ afterLine: 0, count: 1 }]);
    expect(leftLayout.anchorLines.has(1)).toBe(true);
    expect(leftLayout.lineKinds.get(2)).toBe("replace");
    expect(leftLayout.inlineSpans.get(2)).toEqual([{ start: 0, end: 3, changed: true }]);
    expect(leftLayout.hunkLineMap.get(2)).toEqual({ hunkId: 2, kind: "replace" });
    expect(leftLayout.hunkLineMap.get(3)).toEqual({ hunkId: 3, kind: "delete" });

    const rightLayout = computeSideDiffLayout(rows, hunks, "right");
    expect(rightLayout.spacers).toEqual([{ afterLine: 3, count: 2 }]);
    expect(rightLayout.anchorLines.has(2)).toBe(true);
    expect(rightLayout.hunkLineMap.get(1)).toEqual({ hunkId: 0, kind: "insert" });
    expect(rightLayout.hunkLineMap.get(3)).toEqual({ hunkId: 2, kind: "replace" });
  });
});
