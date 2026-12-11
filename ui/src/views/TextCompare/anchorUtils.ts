import type { ChangeDesc, Text } from "@codemirror/state";
import type {
  AlignedRow,
  AlignmentAnchor,
  DiffHunk,
  DiffHunkKind,
  InlineSpan,
} from "@/api/tauri";

export type PaneSide = "left" | "right";

export interface SpacerBlock {
  /** 1-based line number after which to place phantom spacer lines, or 0 for before line 1. */
  afterLine: number;
  /** Number of visual phantom lines to reserve. */
  count: number;
}

export interface HunkGutterMarker {
  hunkId: number;
  kind: DiffHunkKind;
}

export interface SideDiffLayout {
  lineKinds: Map<number, DiffHunkKind>;
  anchorLines: Set<number>;
  inlineSpans: Map<number, InlineSpan[]>;
  spacers: SpacerBlock[];
  hunkLineMap: Map<number, HunkGutterMarker>;
}

/**
 * Filters out-of-bounds anchors, sorts them, and keeps only strictly monotonic
 * non-crossing pairs (mirroring Rust `comparepp_diff::normalize_anchors`).
 */
export function normalizeAnchors(
  anchors: AlignmentAnchor[],
  leftLineCount: number,
  rightLineCount: number,
): AlignmentAnchor[] {
  const valid = anchors
    .filter(
      (a) =>
        a.leftLine >= 1 &&
        a.leftLine <= leftLineCount &&
        a.rightLine >= 1 &&
        a.rightLine <= rightLineCount,
    )
    .sort((a, b) => a.leftLine - b.leftLine || a.rightLine - b.rightLine);

  const result: AlignmentAnchor[] = [];
  for (const anchor of valid) {
    const prev = result[result.length - 1];
    if (!prev || (anchor.leftLine > prev.leftLine && anchor.rightLine > prev.rightLine)) {
      result.push(anchor);
    }
  }
  return result;
}

/**
 * Inserts a new alignment anchor, automatically dropping any existing anchor
 * that shares a line with or crosses `next`, then sorts monotonically.
 */
export function upsertAnchor(
  anchors: AlignmentAnchor[],
  next: AlignmentAnchor,
  leftLineCount: number,
  rightLineCount: number,
): AlignmentAnchor[] {
  if (
    next.leftLine < 1 ||
    next.leftLine > leftLineCount ||
    next.rightLine < 1 ||
    next.rightLine > rightLineCount
  ) {
    return normalizeAnchors(anchors, leftLineCount, rightLineCount);
  }

  const compatible = anchors.filter((existing) => {
    if (existing.leftLine === next.leftLine || existing.rightLine === next.rightLine) {
      return false;
    }
    const crosses =
      (existing.leftLine < next.leftLine && existing.rightLine > next.rightLine) ||
      (existing.leftLine > next.leftLine && existing.rightLine < next.rightLine);
    return !crosses;
  });

  return normalizeAnchors([...compatible, next], leftLineCount, rightLineCount);
}

/** Removes any anchor pinned on the given side's 1-based line number. */
export function removeAnchorAtLine(
  anchors: AlignmentAnchor[],
  side: PaneSide,
  lineNumber: number,
): AlignmentAnchor[] {
  return anchors.filter((a) =>
    side === "left" ? a.leftLine !== lineNumber : a.rightLine !== lineNumber,
  );
}

/**
 * Maps alignment anchors across a CodeMirror document ChangeDesc on `side`.
 * - Lines inserted/deleted above an anchor shift its line number automatically.
 * - If an anchor's full line is deleted (with no replacement text), the anchor is removed.
 */
export function mapAnchorsThroughChanges(
  anchors: AlignmentAnchor[],
  side: PaneSide,
  startDoc: Text,
  newDoc: Text,
  changes: ChangeDesc,
): AlignmentAnchor[] {
  if (anchors.length === 0) return anchors;

  const updated: AlignmentAnchor[] = [];

  for (const anchor of anchors) {
    const oldLineNum = side === "left" ? anchor.leftLine : anchor.rightLine;
    if (oldLineNum < 1 || oldLineNum > startDoc.lines) {
      continue;
    }

    const lineInfo = startDoc.line(oldLineNum);
    let lineDeleted = false;

    changes.iterChangedRanges((fromA, toA, fromB, toB) => {
      if (lineDeleted) return;
      const insertedLen = toB - fromB;
      if (insertedLen > 0) return;

      const coversWithTrailingBreak =
        fromA <= lineInfo.from &&
        lineInfo.to < startDoc.length &&
        toA >= lineInfo.to + 1;
      const coversWithLeadingBreak =
        oldLineNum > 1 &&
        fromA <= lineInfo.from - 1 &&
        toA >= lineInfo.to;
      const coversSoleLine =
        startDoc.lines === 1 &&
        fromA <= 0 &&
        toA >= startDoc.length &&
        startDoc.length > 0;

      if (coversWithTrailingBreak || coversWithLeadingBreak || coversSoleLine) {
        lineDeleted = true;
      }
    });

    if (lineDeleted) {
      continue;
    }

    const mappedPos = Math.max(0, Math.min(newDoc.length, changes.mapPos(lineInfo.from, 1)));
    const newLineNum = newDoc.lineAt(mappedPos).number;

    updated.push(
      side === "left"
        ? { leftLine: newLineNum, rightLine: anchor.rightLine }
        : { leftLine: anchor.leftLine, rightLine: newLineNum },
    );
  }

  // Enforce strict monotonic non-crossing order after mapping.
  updated.sort((a, b) => a.leftLine - b.leftLine || a.rightLine - b.rightLine);
  const deduped: AlignmentAnchor[] = [];
  for (const a of updated) {
    const prev = deduped[deduped.length - 1];
    if (!prev || (a.leftLine > prev.leftLine && a.rightLine > prev.rightLine)) {
      deduped.push(a);
    }
  }
  return deduped;
}

/**
 * Converts aligned diff rows + hunks into per-side CodeMirror 6 decorations:
 * line background classes, anchor pins, inline spans, phantom spacer blocks,
 * and per-hunk copy-gutter markers.
 */
export function computeSideDiffLayout(
  rows: AlignedRow[],
  hunks: DiffHunk[],
  side: PaneSide,
): SideDiffLayout {
  const lineKinds = new Map<number, DiffHunkKind>();
  const anchorLines = new Set<number>();
  const inlineSpans = new Map<number, InlineSpan[]>();
  const spacers: SpacerBlock[] = [];
  const hunkLineMap = new Map<number, HunkGutterMarker>();

  let lastRealLine = 0;

  for (const row of rows) {
    const lineNum = side === "left" ? row.leftLineNumber : row.rightLineNumber;
    const spans = side === "left" ? row.leftInline : row.rightInline;

    if (lineNum !== null) {
      lineKinds.set(lineNum, row.kind);
      if (row.isAnchor) {
        anchorLines.add(lineNum);
      }
      if (spans.length > 0) {
        inlineSpans.set(lineNum, spans);
      }
      lastRealLine = lineNum;
    } else {
      const prevSpacer = spacers[spacers.length - 1];
      if (prevSpacer && prevSpacer.afterLine === lastRealLine) {
        prevSpacer.count += 1;
      } else {
        spacers.push({ afterLine: lastRealLine, count: 1 });
      }
    }
  }

  for (const hunk of hunks) {
    if (hunk.kind === "equal") continue;

    let markerLine: number | null = null;
    for (let r = hunk.startRow; r <= hunk.endRow && r < rows.length; r++) {
      const candidate = side === "left" ? rows[r].leftLineNumber : rows[r].rightLineNumber;
      if (candidate !== null) {
        markerLine = candidate;
        break;
      }
    }

    // If this hunk only has phantom lines on `side` (e.g., pure insert on right),
    // anchor the gutter button to the nearest real line on `side` so it's still actionable.
    if (markerLine === null) {
      for (let r = hunk.startRow - 1; r >= 0; r--) {
        const prev = side === "left" ? rows[r].leftLineNumber : rows[r].rightLineNumber;
        if (prev !== null) {
          markerLine = prev;
          break;
        }
      }
      if (markerLine === null && rows.length > 0) {
        for (let r = hunk.endRow + 1; r < rows.length; r++) {
          const next = side === "left" ? rows[r].leftLineNumber : rows[r].rightLineNumber;
          if (next !== null) {
            markerLine = next;
            break;
          }
        }
      }
    }

    if (markerLine !== null && !hunkLineMap.has(markerLine)) {
      hunkLineMap.set(markerLine, { hunkId: hunk.id, kind: hunk.kind });
    }
  }

  return {
    lineKinds,
    anchorLines,
    inlineSpans,
    spacers,
    hunkLineMap,
  };
}
