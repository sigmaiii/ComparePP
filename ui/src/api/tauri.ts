import { invoke } from "@tauri-apps/api/core";

/** Mirrors `comparepp_core::AppInfo` (camelCase via Serde). */
export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  capabilities: string[];
}

export type SessionKind = "folder" | "text" | "binary" | "merge";
export type ContentKind = "text" | "binary";
export type LineEnding = "lf" | "crlf" | "cr" | "mixed" | "none";
export type Endianness = "little" | "big";
export type ThemeMode = "dark" | "light" | "system";

export interface SavedSession {
  id: string;
  name: string;
  kind: SessionKind;
  leftPath: string;
  rightPath: string;
  basePath?: string;
}

export interface UserPreferences {
  theme: ThemeMode;
  savedSessions: SavedSession[];
  recentSessions: SavedSession[];
}

export type ResyncDiffOp =
  | { kind: "equal"; leftOffset: number; rightOffset: number; length: number }
  | { kind: "insert"; rightOffset: number; length: number }
  | { kind: "delete"; leftOffset: number; length: number }
  | { kind: "replace"; leftOffset: number; rightOffset: number; leftLen: number; rightLen: number };

export interface PingResponse {
  message: string;
  callCount: number;
}

export interface SniffResponse {
  contentKind: ContentKind;
  lineEnding: LineEnding;
  byteLength: number;
}

export interface ByteInspection {
  u8Val: number | null;
  i8Val: number | null;
  u16Val: number | null;
  i16Val: number | null;
  u32Val: number | null;
  i32Val: number | null;
  u64Val: number | null;
  i64Val: number | null;
  f32Val: number | null;
  f64Val: number | null;
}

/** Detects whether the UI is currently running inside the Tauri desktop WebView. */
export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return {
      name: "CompareApp (Browser Preview)",
      version: "0.1.0",
      platform: "web",
      arch: "browser",
      capabilities: [
        "folder-compare",
        "text-diff",
        "binary-hex-diff",
        "three-way-merge",
      ],
    };
  }
  return invoke<AppInfo>("get_app_info");
}

export async function pingEngine(name: string): Promise<PingResponse> {
  if (!isTauriRuntime()) {
    return {
      message: `Hello, ${name || "CompareApp"}! (Browser preview mock — launch via Tauri for live Rust IPC.)`,
      callCount: 0,
    };
  }
  return invoke<PingResponse>("ping_engine", { name });
}

export async function sniffSample(bytes: number[]): Promise<SniffResponse> {
  if (!isTauriRuntime()) {
    const hasNul = bytes.includes(0);
    return {
      contentKind: hasNul ? "binary" : "text",
      lineEnding: "none",
      byteLength: bytes.length,
    };
  }
  return invoke<SniffResponse>("sniff_sample", { bytes });
}

export async function inspectSampleBytes(
  bytes: number[],
  endianness: Endianness,
): Promise<ByteInspection> {
  if (!isTauriRuntime()) {
    return {
      u8Val: bytes[0] ?? null,
      i8Val: null,
      u16Val: null,
      i16Val: null,
      u32Val: null,
      i32Val: null,
      u64Val: null,
      i64Val: null,
      f32Val: null,
      f64Val: null,
    };
  }
  return invoke<ByteInspection>("inspect_sample_bytes", { bytes, endianness });
}

export type CompareRule = "metadata" | "crc32" | "blake3" | "binaryByteByByte";

export type EntryStatus =
  | "identical"
  | "different"
  | "leftOnly"
  | "rightOnly"
  | "typeMismatch"
  | "error";

export interface SideMetadata {
  size: number;
  modifiedUnixSecs: number | null;
  isDir: boolean;
}

export interface FolderEntry {
  relativePath: string;
  status: EntryStatus;
  left: SideMetadata | null;
  right: SideMetadata | null;
}

export interface FolderCompareSummary {
  identical: number;
  different: number;
  leftOnly: number;
  rightOnly: number;
  typeMismatch: number;
  errors: number;
}

export interface FolderCompareOptions {
  rule: CompareRule;
  timestampToleranceSecs: number;
  includeGlobs: string[];
  excludeGlobs: string[];
  caseSensitive: boolean;
}

export interface FolderCompareResult {
  entries: FolderEntry[];
  summary: FolderCompareSummary;
  leftRoot: string;
  rightRoot: string;
  cancelled: boolean;
}

export type SyncPreset =
  | "updateLeftToRight"
  | "updateRightToLeft"
  | "mirrorLeftToRight"
  | "mirrorRightToLeft";

export type SyncActionKind =
  | "copyLeftToRight"
  | "copyRightToLeft"
  | "overwriteLeftToRight"
  | "overwriteRightToLeft"
  | "deleteLeft"
  | "deleteRight"
  | "createDirLeft"
  | "createDirRight";

export interface SyncAction {
  relativePath: string;
  kind: SyncActionKind;
  size: number | null;
}

export interface SyncPlan {
  preset: SyncPreset;
  actions: SyncAction[];
  totalBytes: number;
}

export interface SyncExecutionReport {
  succeeded: number;
  failed: [string, string][];
}

export async function compareFolders(
  leftRoot: string,
  rightRoot: string,
  options?: Partial<FolderCompareOptions>,
): Promise<FolderCompareResult> {
  if (!isTauriRuntime()) {
    return {
      leftRoot: leftRoot || "C:/LeftFolder",
      rightRoot: rightRoot || "C:/RightFolder",
      cancelled: false,
      entries: [
        { relativePath: "src/main.rs", status: "identical", left: { size: 1240, modifiedUnixSecs: 1700000000, isDir: false }, right: { size: 1240, modifiedUnixSecs: 1700000000, isDir: false } },
        { relativePath: "src/lib.rs", status: "different", left: { size: 3420, modifiedUnixSecs: 1700000100, isDir: false }, right: { size: 3100, modifiedUnixSecs: 1700000050, isDir: false } },
        { relativePath: "README.md", status: "leftOnly", left: { size: 512, modifiedUnixSecs: 1700000000, isDir: false }, right: null },
        { relativePath: "target", status: "rightOnly", left: null, right: { size: 0, modifiedUnixSecs: 1700000000, isDir: true } },
        { relativePath: "Cargo.lock", status: "typeMismatch", left: { size: 1500, modifiedUnixSecs: 1700000000, isDir: false }, right: { size: 0, modifiedUnixSecs: 1700000000, isDir: true } },
      ],
      summary: {
        identical: 1,
        different: 1,
        leftOnly: 1,
        rightOnly: 1,
        typeMismatch: 1,
        errors: 0,
      },
    };
  }
  return invoke<FolderCompareResult>("compare_folders_cmd", {
    leftRoot,
    rightRoot,
    options,
  });
}

export async function cancelFolderScan(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  return invoke<void>("cancel_folder_scan");
}

export async function planFolderSync(
  result: FolderCompareResult,
  preset: SyncPreset,
): Promise<SyncPlan> {
  if (!isTauriRuntime()) {
    const actions: SyncAction[] = [];
    let totalBytes = 0;
    for (const entry of result.entries) {
      const lIsDir = entry.left?.isDir ?? false;
      const rIsDir = entry.right?.isDir ?? false;
      switch (preset) {
        case "updateLeftToRight":
          if (entry.status === "leftOnly") {
            if (lIsDir) {
              actions.push({ relativePath: entry.relativePath, kind: "createDirRight", size: null });
            } else if (entry.left) {
              totalBytes += entry.left.size;
              actions.push({ relativePath: entry.relativePath, kind: "copyLeftToRight", size: entry.left.size });
            }
          } else if (entry.status === "different" && !lIsDir && !rIsDir) {
            if (entry.left) {
              totalBytes += entry.left.size;
              actions.push({ relativePath: entry.relativePath, kind: "overwriteLeftToRight", size: entry.left.size });
            }
          }
          break;
        case "updateRightToLeft":
          if (entry.status === "rightOnly") {
            if (rIsDir) {
              actions.push({ relativePath: entry.relativePath, kind: "createDirLeft", size: null });
            } else if (entry.right) {
              totalBytes += entry.right.size;
              actions.push({ relativePath: entry.relativePath, kind: "copyRightToLeft", size: entry.right.size });
            }
          } else if (entry.status === "different" && !lIsDir && !rIsDir) {
            if (entry.right) {
              totalBytes += entry.right.size;
              actions.push({ relativePath: entry.relativePath, kind: "overwriteRightToLeft", size: entry.right.size });
            }
          }
          break;
        case "mirrorLeftToRight":
          if (entry.status === "leftOnly") {
            if (lIsDir) {
              actions.push({ relativePath: entry.relativePath, kind: "createDirRight", size: null });
            } else if (entry.left) {
              totalBytes += entry.left.size;
              actions.push({ relativePath: entry.relativePath, kind: "copyLeftToRight", size: entry.left.size });
            }
          } else if (entry.status === "different" && !lIsDir && !rIsDir) {
            if (entry.left) {
              totalBytes += entry.left.size;
              actions.push({ relativePath: entry.relativePath, kind: "overwriteLeftToRight", size: entry.left.size });
            }
          } else if (entry.status === "rightOnly") {
            actions.push({ relativePath: entry.relativePath, kind: "deleteRight", size: entry.right?.size ?? null });
          }
          break;
        case "mirrorRightToLeft":
          if (entry.status === "rightOnly") {
            if (rIsDir) {
              actions.push({ relativePath: entry.relativePath, kind: "createDirLeft", size: null });
            } else if (entry.right) {
              totalBytes += entry.right.size;
              actions.push({ relativePath: entry.relativePath, kind: "copyRightToLeft", size: entry.right.size });
            }
          } else if (entry.status === "different" && !lIsDir && !rIsDir) {
            if (entry.right) {
              totalBytes += entry.right.size;
              actions.push({ relativePath: entry.relativePath, kind: "overwriteRightToLeft", size: entry.right.size });
            }
          } else if (entry.status === "leftOnly") {
            actions.push({ relativePath: entry.relativePath, kind: "deleteLeft", size: entry.left?.size ?? null });
          }
          break;
      }
    }
    return { preset, actions, totalBytes };
  }
  return invoke<SyncPlan>("plan_folder_sync", { result, preset });
}

export async function executeFolderSync(
  leftRoot: string,
  rightRoot: string,
  plan: SyncPlan,
  useTrash: boolean,
): Promise<SyncExecutionReport> {
  if (!isTauriRuntime()) {
    return {
      succeeded: plan.actions.length,
      failed: [],
    };
  }
  return invoke<SyncExecutionReport>("execute_folder_sync", {
    leftRoot,
    rightRoot,
    plan,
    useTrash,
  });
}

export interface DocumentProfile {
  contentKind: ContentKind;
  lineEnding: LineEnding;
}

export type DiffHunkKind = "equal" | "insert" | "delete" | "replace";

export interface AlignmentAnchor {
  leftLine: number;
  rightLine: number;
}

export interface TextDiffOptions {
  ignoreWhitespace: boolean;
  ignoreLineEndings: boolean;
  ignoreCase: boolean;
  anchors?: AlignmentAnchor[];
  preserveTrailingEmptyLine?: boolean;
}

export interface InlineSpan {
  start: number;
  end: number;
  changed: boolean;
}

export interface AlignedRow {
  kind: DiffHunkKind;
  leftLineNumber: number | null;
  rightLineNumber: number | null;
  leftText: string | null;
  rightText: string | null;
  leftInline: InlineSpan[];
  rightInline: InlineSpan[];
  isAnchor?: boolean;
}

export interface DiffHunk {
  id: number;
  kind: DiffHunkKind;
  startRow: number;
  endRow: number;
}

export type CopyDirection = "leftToRight" | "rightToLeft";

export interface TextDiffResult {
  rows: AlignedRow[];
  hunks: DiffHunk[];
  leftProfile: DocumentProfile;
  rightProfile: DocumentProfile;
  leftEncoding: string;
  rightEncoding: string;
  equalLines: number;
  changedHunks: number;
}

export async function diffTextFiles(
  leftPath: string,
  rightPath: string,
  options?: Partial<TextDiffOptions>,
): Promise<TextDiffResult> {
  if (!isTauriRuntime()) {
    return diffTextStrings(
      `fn main() {\n    println!("Hello from Left (${leftPath})");\n    let x = 42;\n}\n`,
      `fn main() {\n    println!("Hello from Right (${rightPath})");\n    let x = 100;\n}\n`,
      options,
    );
  }
  return invoke<TextDiffResult>("diff_text_files_cmd", {
    leftPath,
    rightPath,
    options,
  });
}

function splitPreviewLines(text: string, preserveTrailingEmptyLine: boolean): string[] {
  if (text.length === 0) return [];
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (preserveTrailingEmptyLine) {
    return normalized.split("\n");
  }
  const stripped = normalized.endsWith("\n") ? normalized.slice(0, -1) : normalized;
  return stripped.length === 0 ? [] : stripped.split("\n");
}

function transformPreviewLine(line: string, options?: Partial<TextDiffOptions>): string {
  let s = line;
  if (options?.ignoreWhitespace) s = s.trim();
  if (options?.ignoreCase) s = s.toLowerCase();
  return s;
}

function normalizePreviewAnchors(
  anchors: AlignmentAnchor[] | undefined,
  leftLen: number,
  rightLen: number,
): AlignmentAnchor[] {
  if (!anchors || anchors.length === 0) return [];
  const valid = anchors
    .filter(
      (a) =>
        a.leftLine >= 1 &&
        a.leftLine <= leftLen &&
        a.rightLine >= 1 &&
        a.rightLine <= rightLen,
    )
    .sort((a, b) => a.leftLine - b.leftLine || a.rightLine - b.rightLine);

  const result: AlignmentAnchor[] = [];
  for (const a of valid) {
    const prev = result[result.length - 1];
    if (!prev || (a.leftLine > prev.leftLine && a.rightLine > prev.rightLine)) {
      result.push(a);
    }
  }
  return result;
}

function computePreviewInlineSpans(
  leftLine: string,
  rightLine: string,
): [InlineSpan[], InlineSpan[]] {
  let prefix = 0;
  const minLen = Math.min(leftLine.length, rightLine.length);
  while (prefix < minLen && leftLine[prefix] === rightLine[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    leftLine[leftLine.length - 1 - suffix] === rightLine[rightLine.length - 1 - suffix]
  ) {
    suffix++;
  }
  const leftSpans: InlineSpan[] = [];
  const rightSpans: InlineSpan[] = [];
  if (prefix > 0) {
    leftSpans.push({ start: 0, end: prefix, changed: false });
    rightSpans.push({ start: 0, end: prefix, changed: false });
  }
  const leftChangedEnd = leftLine.length - suffix;
  if (leftChangedEnd > prefix) {
    leftSpans.push({ start: prefix, end: leftChangedEnd, changed: true });
  }
  const rightChangedEnd = rightLine.length - suffix;
  if (rightChangedEnd > prefix) {
    rightSpans.push({ start: prefix, end: rightChangedEnd, changed: true });
  }
  if (suffix > 0) {
    leftSpans.push({ start: leftChangedEnd, end: leftLine.length, changed: false });
    rightSpans.push({ start: rightChangedEnd, end: rightLine.length, changed: false });
  }
  return [leftSpans, rightSpans];
}

function diffPreviewSegment(
  leftLines: string[],
  rightLines: string[],
  leftKeys: string[],
  rightKeys: string[],
  lStart: number,
  lEnd: number,
  rStart: number,
  rEnd: number,
  pushRow: (row: AlignedRow) => void,
) {
  const n = lEnd - lStart;
  const m = rEnd - rStart;
  if (n <= 0 && m <= 0) return;

  // Use DP LCS for segments up to 400x400; fall back to linear pairing on huge segments.
  if (n * m <= 160_000) {
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        if (leftKeys[lStart + i] === rightKeys[rStart + j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && leftKeys[lStart + i] === rightKeys[rStart + j]) {
        pushRow({
          kind: "equal",
          leftLineNumber: lStart + i + 1,
          rightLineNumber: rStart + j + 1,
          leftText: leftLines[lStart + i],
          rightText: rightLines[rStart + j],
          leftInline: [],
          rightInline: [],
          isAnchor: false,
        });
        i++;
        j++;
      } else {
        const delIndices: number[] = [];
        const insIndices: number[] = [];
        while (
          (i < n || j < m) &&
          !(i < n && j < m && leftKeys[lStart + i] === rightKeys[rStart + j])
        ) {
          if (i < n && (j >= m || dp[i + 1][j] >= dp[i][j + 1])) {
            delIndices.push(lStart + i);
            i++;
          } else if (j < m) {
            insIndices.push(rStart + j);
            j++;
          }
        }
        if (delIndices.length > 0 && insIndices.length > 0) {
          const maxLen = Math.max(delIndices.length, insIndices.length);
          for (let k = 0; k < maxLen; k++) {
            const li = delIndices[k];
            const ri = insIndices[k];
            if (li !== undefined && ri !== undefined) {
              const [lSpans, rSpans] = computePreviewInlineSpans(leftLines[li], rightLines[ri]);
              pushRow({
                kind: "replace",
                leftLineNumber: li + 1,
                rightLineNumber: ri + 1,
                leftText: leftLines[li],
                rightText: rightLines[ri],
                leftInline: lSpans,
                rightInline: rSpans,
                isAnchor: false,
              });
            } else if (li !== undefined) {
              pushRow({
                kind: "replace",
                leftLineNumber: li + 1,
                rightLineNumber: null,
                leftText: leftLines[li],
                rightText: null,
                leftInline: [],
                rightInline: [],
                isAnchor: false,
              });
            } else if (ri !== undefined) {
              pushRow({
                kind: "replace",
                leftLineNumber: null,
                rightLineNumber: ri + 1,
                leftText: null,
                rightText: rightLines[ri],
                leftInline: [],
                rightInline: [],
                isAnchor: false,
              });
            }
          }
        } else {
          for (const li of delIndices) {
            pushRow({
              kind: "delete",
              leftLineNumber: li + 1,
              rightLineNumber: null,
              leftText: leftLines[li],
              rightText: null,
              leftInline: [],
              rightInline: [],
              isAnchor: false,
            });
          }
          for (const ri of insIndices) {
            pushRow({
              kind: "insert",
              leftLineNumber: null,
              rightLineNumber: ri + 1,
              leftText: null,
              rightText: rightLines[ri],
              leftInline: [],
              rightInline: [],
              isAnchor: false,
            });
          }
        }
      }
    }
    return;
  }

  const maxLen = Math.max(n, m);
  for (let k = 0; k < maxLen; k++) {
    const li = k < n ? lStart + k : undefined;
    const ri = k < m ? rStart + k : undefined;
    if (li !== undefined && ri !== undefined) {
      if (leftKeys[li] === rightKeys[ri]) {
        pushRow({
          kind: "equal",
          leftLineNumber: li + 1,
          rightLineNumber: ri + 1,
          leftText: leftLines[li],
          rightText: rightLines[ri],
          leftInline: [],
          rightInline: [],
          isAnchor: false,
        });
      } else {
        const [lSpans, rSpans] = computePreviewInlineSpans(leftLines[li], rightLines[ri]);
        pushRow({
          kind: "replace",
          leftLineNumber: li + 1,
          rightLineNumber: ri + 1,
          leftText: leftLines[li],
          rightText: rightLines[ri],
          leftInline: lSpans,
          rightInline: rSpans,
          isAnchor: false,
        });
      }
    } else if (li !== undefined) {
      pushRow({
        kind: "delete",
        leftLineNumber: li + 1,
        rightLineNumber: null,
        leftText: leftLines[li],
        rightText: null,
        leftInline: [],
        rightInline: [],
        isAnchor: false,
      });
    } else if (ri !== undefined) {
      pushRow({
        kind: "insert",
        leftLineNumber: null,
        rightLineNumber: ri + 1,
        leftText: null,
        rightText: rightLines[ri],
        leftInline: [],
        rightInline: [],
        isAnchor: false,
      });
    }
  }
}

export async function diffTextStrings(
  leftText: string,
  rightText: string,
  options?: Partial<TextDiffOptions>,
): Promise<TextDiffResult> {
  if (!isTauriRuntime()) {
    const preserve = Boolean(options?.preserveTrailingEmptyLine);
    const leftLines = splitPreviewLines(leftText, preserve);
    const rightLines = splitPreviewLines(rightText, preserve);
    const leftKeys = leftLines.map((l) => transformPreviewLine(l, options));
    const rightKeys = rightLines.map((r) => transformPreviewLine(r, options));
    const anchors = normalizePreviewAnchors(options?.anchors, leftLines.length, rightLines.length);

    const rows: AlignedRow[] = [];
    const hunks: DiffHunk[] = [];
    let equalLines = 0;
    let changedHunks = 0;
    let currentHunkStart = 0;
    let currentHunkKind: DiffHunkKind | null = null;

    const pushRow = (row: AlignedRow) => {
      const rowIdx = rows.length;
      if (row.kind === "equal") equalLines++;
      if (currentHunkKind !== null) {
        if (currentHunkKind !== row.kind) {
          hunks.push({
            id: hunks.length,
            kind: currentHunkKind,
            startRow: currentHunkStart,
            endRow: rowIdx - 1,
          });
          if (currentHunkKind !== "equal") changedHunks++;
          currentHunkStart = rowIdx;
          currentHunkKind = row.kind;
        }
      } else {
        currentHunkStart = rowIdx;
        currentHunkKind = row.kind;
      }
      rows.push(row);
    };

    let prevL = 0;
    let prevR = 0;
    for (const anchor of anchors) {
      const lIdx = anchor.leftLine - 1;
      const rIdx = anchor.rightLine - 1;
      diffPreviewSegment(leftLines, rightLines, leftKeys, rightKeys, prevL, lIdx, prevR, rIdx, pushRow);

      if (leftKeys[lIdx] === rightKeys[rIdx]) {
        pushRow({
          kind: "equal",
          leftLineNumber: anchor.leftLine,
          rightLineNumber: anchor.rightLine,
          leftText: leftLines[lIdx],
          rightText: rightLines[rIdx],
          leftInline: [],
          rightInline: [],
          isAnchor: true,
        });
      } else {
        const [lSpans, rSpans] = computePreviewInlineSpans(leftLines[lIdx], rightLines[rIdx]);
        pushRow({
          kind: "replace",
          leftLineNumber: anchor.leftLine,
          rightLineNumber: anchor.rightLine,
          leftText: leftLines[lIdx],
          rightText: rightLines[rIdx],
          leftInline: lSpans,
          rightInline: rSpans,
          isAnchor: true,
        });
      }
      prevL = lIdx + 1;
      prevR = rIdx + 1;
    }

    diffPreviewSegment(
      leftLines,
      rightLines,
      leftKeys,
      rightKeys,
      prevL,
      leftLines.length,
      prevR,
      rightLines.length,
      pushRow,
    );

    if (rows.length > 0 && currentHunkKind !== null) {
      hunks.push({
        id: hunks.length,
        kind: currentHunkKind,
        startRow: currentHunkStart,
        endRow: rows.length - 1,
      });
      if (currentHunkKind !== "equal") changedHunks++;
    }

    return {
      rows,
      hunks,
      leftProfile: { contentKind: "text", lineEnding: "lf" },
      rightProfile: { contentKind: "text", lineEnding: "lf" },
      leftEncoding: "utf-8",
      rightEncoding: "utf-8",
      equalLines,
      changedHunks,
    };
  }
  return invoke<TextDiffResult>("diff_text_strings_cmd", {
    leftText,
    rightText,
    options,
  });
}

export async function copyTextHunk(
  leftText: string,
  rightText: string,
  hunkId: number,
  direction: CopyDirection,
  options?: Partial<TextDiffOptions>,
): Promise<[string, string]> {
  if (!isTauriRuntime()) {
    const diff = await diffTextStrings(leftText, rightText, options);
    const hunk = diff.hunks.find((h) => h.id === hunkId);
    if (!hunk) return [leftText, rightText];
    const rows = diff.rows.map((r) => ({ ...r }));
    for (let i = hunk.startRow; i <= hunk.endRow && i < rows.length; i++) {
      if (direction === "leftToRight") {
        rows[i].rightText = rows[i].leftText;
      } else {
        rows[i].leftText = rows[i].rightText;
      }
    }
    const newLeft = rows
      .filter((r) => r.leftText !== null)
      .map((r) => r.leftText as string)
      .join("\n");
    const newRight = rows
      .filter((r) => r.rightText !== null)
      .map((r) => r.rightText as string)
      .join("\n");
    return [newLeft, newRight];
  }
  return invoke<[string, string]>("copy_text_hunk_cmd", {
    leftText,
    rightText,
    hunkId,
    direction,
    options,
  });
}

export async function saveTextFile(
  path: string,
  content: string,
  lineEnding: LineEnding,
): Promise<void> {
  if (!isTauriRuntime()) {
    console.log(`[Browser Preview Mock] Saved text file ${path} with line ending ${lineEnding}`);
    return;
  }
  return invoke<void>("save_text_file_cmd", {
    path,
    content,
    lineEnding,
  });
}

export interface ByteRange {
  start: number;
  end: number;
}

export interface BinaryPageRequest {
  offset: number;
  length: number;
}

export interface BinaryPage {
  offset: number;
  leftBytes: number[];
  rightBytes: number[];
  diffIndices: number[];
}

export interface BinaryDiffSummary {
  leftLength: number;
  rightLength: number;
  totalDiffBytes: number;
  diffRanges: ByteRange[];
  cancelled: boolean;
}

export async function scanBinaryDiff(
  leftPath: string,
  rightPath: string,
): Promise<BinaryDiffSummary> {
  if (!isTauriRuntime()) {
    return {
      leftLength: 1024,
      rightLength: 1024,
      totalDiffBytes: 32,
      diffRanges: [
        { start: 64, end: 96 },
        { start: 200, end: 204 },
      ],
      cancelled: false,
    };
  }
  return invoke<BinaryDiffSummary>("scan_binary_diff_cmd", {
    leftPath,
    rightPath,
  });
}

export async function cancelBinaryScan(): Promise<void> {
  if (!isTauriRuntime()) {
    return;
  }
  return invoke<void>("cancel_binary_scan");
}

export async function readBinaryPage(
  leftPath: string,
  rightPath: string,
  offset: number,
  length: number,
): Promise<BinaryPage> {
  if (!isTauriRuntime()) {
    const leftBytes: number[] = [];
    const rightBytes: number[] = [];
    const diffIndices: number[] = [];
    for (let i = 0; i < length; i++) {
      const pos = offset + i;
      const lByte = pos < 1024 ? pos % 256 : 0;
      let rByte = lByte;
      if ((pos >= 64 && pos < 96) || (pos >= 200 && pos < 204)) {
        rByte = (lByte + 1) & 0xff;
        diffIndices.push(i);
      }
      leftBytes.push(lByte);
      rightBytes.push(rByte);
    }
    return {
      offset,
      leftBytes,
      rightBytes,
      diffIndices,
    };
  }
  return invoke<BinaryPage>("read_binary_page_cmd", {
    leftPath,
    rightPath,
    offset,
    length,
  });
}

export async function copyBinaryRange(
  srcPath: string,
  dstPath: string,
  range: ByteRange,
): Promise<void> {
  if (!isTauriRuntime()) {
    console.log(`[Browser Preview Mock] Copied binary range ${range.start}-${range.end} from ${srcPath} to ${dstPath}`);
    return;
  }
  return invoke<void>("copy_binary_range_cmd", {
    srcPath,
    dstPath,
    range,
  });
}

export type MergeResolution =
  | "unchanged"
  | "takeLeft"
  | "takeRight"
  | "bothIdentical"
  | "conflict";

export type ConflictChoice =
  | "takeLeft"
  | "takeRight"
  | "takeBothLeftFirst"
  | "takeBothRightFirst"
  | "takeBase";

export interface MergeRegion {
  id: number;
  resolution: MergeResolution;
  baseLines: string[];
  leftLines: string[];
  rightLines: string[];
  mergedLines: string[];
}

export interface MergeResult {
  regions: MergeRegion[];
  conflictCount: number;
  mergedText: string;
  baseLineEnding: LineEnding;
}

export async function mergeTextFiles(
  basePath: string,
  leftPath: string,
  rightPath: string,
): Promise<MergeResult> {
  if (!isTauriRuntime()) {
    return mergeTextStrings(
      `fn main() {\n    let x = 42;\n}\n`,
      `fn main() {\n    let x = 100;\n}\n`,
      `fn main() {\n    let x = 200;\n}\n`,
    );
  }
  return invoke<MergeResult>("merge_text_files_cmd", {
    basePath,
    leftPath,
    rightPath,
  });
}

export async function mergeTextStrings(
  baseText: string,
  leftText: string,
  rightText: string,
): Promise<MergeResult> {
  if (!isTauriRuntime()) {
    const baseLines = baseText.split(/\r?\n/);
    const leftLines = leftText.split(/\r?\n/);
    const rightLines = rightText.split(/\r?\n/);

    if (baseText === leftText && baseText === rightText) {
      return {
        regions: [
          {
            id: 0,
            resolution: "unchanged",
            baseLines,
            leftLines,
            rightLines,
            mergedLines: baseLines,
          },
        ],
        conflictCount: 0,
        mergedText: baseText,
        baseLineEnding: "lf",
      };
    }

    const maxLen = Math.max(baseLines.length, leftLines.length, rightLines.length);
    const regions: MergeRegion[] = [];
    let conflictCount = 0;

    for (let i = 0; i < maxLen; i++) {
      const b = baseLines[i] ?? "";
      const l = leftLines[i] ?? "";
      const r = rightLines[i] ?? "";

      let resolution: MergeResolution = "unchanged";
      let mergedLines: string[] = [b];

      if (l === r && l !== b) {
        resolution = "bothIdentical";
        mergedLines = [l];
      } else if (l !== b && r === b) {
        resolution = "takeLeft";
        mergedLines = [l];
      } else if (l === b && r !== b) {
        resolution = "takeRight";
        mergedLines = [r];
      } else if (l !== b && r !== b && l === r) {
        resolution = "bothIdentical";
        mergedLines = [l];
      } else if (l !== b && r !== b && l !== r) {
        resolution = "conflict";
        conflictCount++;
        mergedLines = ["<<<<<<< LOCAL", l, "=======", r, ">>>>>>> REMOTE"];
      } else {
        resolution = "unchanged";
        mergedLines = [b];
      }

      regions.push({
        id: i,
        resolution,
        baseLines: [b],
        leftLines: [l],
        rightLines: [r],
        mergedLines,
      });
    }

    const mergedText = regions.map((r) => r.mergedLines.join("\n")).join("\n");
    return {
      regions,
      conflictCount,
      mergedText,
      baseLineEnding: "lf",
    };
  }
  return invoke<MergeResult>("merge_text_strings_cmd", {
    baseText,
    leftText,
    rightText,
  });
}

export async function resolveMergeConflict(
  result: MergeResult,
  regionId: number,
  choice: ConflictChoice,
): Promise<MergeResult> {
  if (!isTauriRuntime()) {
    const newRegions = result.regions.map((reg) => {
      if (reg.id !== regionId) return reg;
      let newMergedLines = reg.mergedLines;
      let newRes = reg.resolution;

      switch (choice) {
        case "takeLeft":
          newMergedLines = reg.leftLines;
          newRes = "takeLeft";
          break;
        case "takeRight":
          newMergedLines = reg.rightLines;
          newRes = "takeRight";
          break;
        case "takeBothLeftFirst":
          newMergedLines = [...reg.leftLines, ...reg.rightLines];
          newRes = "takeLeft";
          break;
        case "takeBothRightFirst":
          newMergedLines = [...reg.rightLines, ...reg.leftLines];
          newRes = "takeRight";
          break;
        case "takeBase":
          newMergedLines = reg.baseLines;
          newRes = "unchanged";
          break;
      }

      return {
        ...reg,
        resolution: newRes,
        mergedLines: newMergedLines,
      };
    });

    const conflictCount = newRegions.filter((r) => r.resolution === "conflict").length;
    const mergedText = newRegions.map((r) => r.mergedLines.join("\n")).join("\n");

    return {
      ...result,
      regions: newRegions,
      conflictCount,
      mergedText,
    };
  }
  return invoke<MergeResult>("resolve_merge_conflict_cmd", {
    result,
    regionId,
    choice,
  });
}

let mockPreviewPreferences: UserPreferences = {
  theme: "dark",
  savedSessions: [],
  recentSessions: [],
};

export async function loadPreferences(): Promise<UserPreferences> {
  if (!isTauriRuntime()) {
    try {
      const raw = localStorage.getItem("comparepp_preferences");
      if (raw) {
        return JSON.parse(raw) as UserPreferences;
      }
    } catch {
      // ignore
    }
    return mockPreviewPreferences;
  }
  return invoke<UserPreferences>("load_preferences_cmd");
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  if (!isTauriRuntime()) {
    mockPreviewPreferences = JSON.parse(JSON.stringify(prefs));
    try {
      localStorage.setItem("comparepp_preferences", JSON.stringify(prefs));
    } catch {
      // ignore
    }
    return;
  }
  return invoke<void>("save_preferences_cmd", { prefs });
}

export async function resyncBinarySample(
  left: number[],
  right: number[],
  windowSize = 16,
  minMatch = 3,
): Promise<ResyncDiffOp[]> {
  if (!isTauriRuntime()) {
    const ops: ResyncDiffOp[] = [];
    const minLen = Math.min(left.length, right.length);
    let i = 0;
    while (i < minLen) {
      if (left[i] === right[i]) {
        let start = i;
        while (i < minLen && left[i] === right[i]) {
          i++;
        }
        ops.push({
          kind: "equal",
          leftOffset: start,
          rightOffset: start,
          length: i - start,
        });
      } else {
        let start = i;
        while (i < minLen && left[i] !== right[i]) {
          i++;
        }
        ops.push({
          kind: "replace",
          leftOffset: start,
          rightOffset: start,
          leftLen: i - start,
          rightLen: i - start,
        });
      }
    }
    if (left.length > minLen) {
      ops.push({
        kind: "delete",
        leftOffset: minLen,
        length: left.length - minLen,
      });
    } else if (right.length > minLen) {
      ops.push({
        kind: "insert",
        rightOffset: minLen,
        length: right.length - minLen,
      });
    }
    if (ops.length === 0) {
      ops.push({
        kind: "equal",
        leftOffset: 0,
        rightOffset: 0,
        length: 0,
      });
    }
    return ops;
  }
  return invoke<ResyncDiffOp[]>("resync_binary_sample_cmd", {
    left,
    right,
    windowSize,
    minMatch,
  });
}

export async function pickPath(
  kind: "file" | "folder",
  title?: string,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<string | null>("pick_path_cmd", { kind, title });
}

export async function pickSavePath(
  title?: string,
  defaultName?: string,
): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<string | null>("pick_save_path_cmd", { title, defaultName });
}
