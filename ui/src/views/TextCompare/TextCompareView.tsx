import { useState, useEffect, useRef } from "react";
import {
  FileCode2,
  Play,
  ChevronUp,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Edit3,
  Save,
  RefreshCw,
  Undo2,
  Redo2,
} from "lucide-react";
import {
  type TextDiffResult,
  diffTextFiles,
  diffTextStrings,
  copyTextHunk,
  saveTextFile,
  isTauriRuntime,
  pickPath,
} from "@/api/tauri";

export interface TextCompareViewProps {
  initialLeftPath?: string;
  initialRightPath?: string;
}

export function TextCompareView({
  initialLeftPath,
  initialRightPath,
}: TextCompareViewProps) {
  const [leftPath, setLeftPath] = useState(initialLeftPath ?? "");
  const [rightPath, setRightPath] = useState(initialRightPath ?? "");

  const [loadedLeftPath, setLoadedLeftPath] = useState("");
  const [loadedRightPath, setLoadedRightPath] = useState("");

  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreLineEndings, setIgnoreLineEndings] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<TextDiffResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editMode, setEditMode] = useState(false);
  const [leftTextContent, setLeftTextContent] = useState("");
  const [rightTextContent, setRightTextContent] = useState("");
  const [isLeftDirty, setIsLeftDirty] = useState(false);
  const [isRightDirty, setIsRightDirty] = useState(false);

  interface TextHistoryEntry {
    leftContent: string;
    rightContent: string;
  }
  const [past, setPast] = useState<TextHistoryEntry[]>([]);
  const [future, setFuture] = useState<TextHistoryEntry[]>([]);

  function pushHistory(l: string, r: string) {
    setPast((prev) => [...prev.slice(-49), { leftContent: l, rightContent: r }]);
    setFuture([]);
  }

  function handleUndo() {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);
    setFuture((prev) => [{ leftContent: leftTextContent, rightContent: rightTextContent }, ...prev]);
    setPast(newPast);
    setLeftTextContent(previous.leftContent);
    setRightTextContent(previous.rightContent);
    setIsLeftDirty(true);
    setIsRightDirty(true);
    void handleRediffStrings(previous.leftContent, previous.rightContent);
  }

  function handleRedo() {
    if (future.length === 0) return;
    const next = future[0];
    const newFuture = future.slice(1);
    setPast((prev) => [...prev, { leftContent: leftTextContent, rightContent: rightTextContent }]);
    setFuture(newFuture);
    setLeftTextContent(next.leftContent);
    setRightTextContent(next.rightContent);
    setIsLeftDirty(true);
    setIsRightDirty(true);
    void handleRediffStrings(next.leftContent, next.rightContent);
  }

  const [activeHunkIndex, setActiveHunkIndex] = useState(0);
  const hunkRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (initialLeftPath && initialRightPath) {
      void handleCompare();
    }
  }, [initialLeftPath, initialRightPath]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y") {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA") return;
          e.preventDefault();
          if (e.key.toLowerCase() === "z") {
            if (e.shiftKey) {
              handleRedo();
            } else {
              handleUndo();
            }
          } else if (e.key.toLowerCase() === "y") {
            handleRedo();
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [past, future, leftTextContent, rightTextContent, ignoreWhitespace, ignoreLineEndings, ignoreCase]);

  async function handleCompare() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await diffTextFiles(leftPath, rightPath, {
        ignoreWhitespace,
        ignoreLineEndings,
        ignoreCase,
      });
      setResult(res);
      setLoadedLeftPath(leftPath);
      setLoadedRightPath(rightPath);
      setActiveHunkIndex(0);

      const lText = res.rows
        .map((r) => r.leftText)
        .filter((t): t is string => t !== null)
        .join("\n");
      const rText = res.rows
        .map((r) => r.rightText)
        .filter((t): t is string => t !== null)
        .join("\n");
      setLeftTextContent(lText);
      setRightTextContent(rText);
      setIsLeftDirty(false);
      setIsRightDirty(false);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Text diff failed: ${msg}`);
      console.error("Text diff failed:", err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRediffStrings(lText: string, rText: string) {
    try {
      const res = await diffTextStrings(lText, rText, {
        ignoreWhitespace,
        ignoreLineEndings,
        ignoreCase,
      });
      setResult(res);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`String diff failed: ${msg}`);
      console.error("String diff failed:", err);
    }
  }

  async function handleCopyHunk(hunkId: number, direction: "leftToRight" | "rightToLeft") {
    try {
      pushHistory(leftTextContent, rightTextContent);
      const [newL, newR] = await copyTextHunk(
        leftTextContent,
        rightTextContent,
        hunkId,
        direction,
        {
          ignoreWhitespace,
          ignoreLineEndings,
          ignoreCase,
        },
      );
      setLeftTextContent(newL);
      setRightTextContent(newR);
      setIsLeftDirty(true);
      setIsRightDirty(true);
      await handleRediffStrings(newL, newR);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Copy hunk failed: ${msg}`);
      console.error("Copy hunk failed:", err);
    }
  }

  async function handleSaveLeft() {
    try {
      await saveTextFile(
        leftPath,
        leftTextContent,
        result?.leftProfile?.lineEnding || "lf",
      );
      setIsLeftDirty(false);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Save left file failed: ${msg}`);
      console.error("Save left file failed:", err);
    }
  }

  async function handleSaveRight() {
    try {
      await saveTextFile(
        rightPath,
        rightTextContent,
        result?.rightProfile?.lineEnding || "lf",
      );
      setIsRightDirty(false);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Save right file failed: ${msg}`);
      console.error("Save right file failed:", err);
    }
  }

  const hunks = result?.hunks ?? [];
  const totalHunks = hunks.length;

  function handlePrevHunk() {
    if (totalHunks === 0) return;
    const nextIdx = (activeHunkIndex - 1 + totalHunks) % totalHunks;
    setActiveHunkIndex(nextIdx);
    scrollToHunk(nextIdx);
  }

  function handleNextHunk() {
    if (totalHunks === 0) return;
    const nextIdx = (activeHunkIndex + 1) % totalHunks;
    setActiveHunkIndex(nextIdx);
    scrollToHunk(nextIdx);
  }

  function scrollToHunk(index: number) {
    const hunk = hunks[index];
    if (hunk && hunkRefs.current[hunk.startRow]) {
      hunkRefs.current[hunk.startRow]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-7xl flex-col p-6 space-y-4">
      {/* Top Header & Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileCode2 className="h-6 w-6 text-sky-400" />
            <div>
              <h1 className="text-lg font-semibold text-slate-100">Side-by-Side Text Compare</h1>
              <p className="text-xs text-slate-400">
                Compare text files with intra-line character highlighting, hunk merging, and live EOL-preserving edits.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                isTauriRuntime()
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
              }`}
            >
              {isTauriRuntime() ? "Tauri IPC Active" : "Browser Preview Mock"}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between rounded-xl border border-rose-300 bg-rose-100 px-4 py-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 shadow-sm">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded p-1 hover:bg-rose-200 dark:hover:bg-rose-900/60"
            >
              ✕
            </button>
          </div>
        )}

        {/* Path Inputs & Compare Button */}
        <div className="grid gap-3 md:grid-cols-12 items-end pt-1">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-300">Left File Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={leftPath}
                onChange={(e) => setLeftPath(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Left File");
                  if (p) setLeftPath(p);
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-300">Right File Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rightPath}
                onChange={(e) => setRightPath(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Right File");
                  if (p) setRightPath(p);
                }}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleCompare}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition"
            >
              {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Compare
            </button>
          </div>
        </div>

        {/* Options Toolbar & Hunk Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={ignoreWhitespace}
                onChange={(e) => setIgnoreWhitespace(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-sky-600 focus:ring-0"
              />
              Ignore Whitespace
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={ignoreLineEndings}
                onChange={(e) => setIgnoreLineEndings(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-sky-600 focus:ring-0"
              />
              Ignore EOL
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={ignoreCase}
                onChange={(e) => setIgnoreCase(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-sky-600 focus:ring-0"
              />
              Ignore Case
            </label>
          </div>

          <div className="flex items-center gap-3">
            {/* Hunk Navigation */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1">
              <span className="text-slate-400 font-mono">
                Hunk: {totalHunks > 0 ? `${activeHunkIndex + 1} / ${totalHunks}` : "0 / 0"}
              </span>
              <button
                type="button"
                disabled={totalHunks === 0}
                onClick={handlePrevHunk}
                className="rounded p-1 hover:bg-slate-800 text-slate-300 disabled:opacity-40"
                title="Previous Diff"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalHunks === 0}
                onClick={handleNextHunk}
                className="rounded p-1 hover:bg-slate-800 text-slate-300 disabled:opacity-40"
                title="Next Diff"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Edit Mode Toggle, Undo/Redo & Save Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={handleUndo}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="h-3.5 w-3.5" />
                Redo
              </button>

              <button
                type="button"
                onClick={() => setEditMode(!editMode)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 font-medium transition ${
                  editMode
                    ? "border-sky-500 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Mode
              </button>

              <button
                type="button"
                onClick={handleSaveLeft}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500 transition shadow"
              >
                <Save className="h-3.5 w-3.5" />
                Save Left
                {isLeftDirty && <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[9px] text-slate-950 font-bold">●</span>}
              </button>

              <button
                type="button"
                onClick={handleSaveRight}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500 transition shadow"
              >
                <Save className="h-3.5 w-3.5" />
                Save Right
                {isRightDirty && <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[9px] text-slate-950 font-bold">●</span>}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Synchronized Side-by-Side Diff Table */}
      <div className="flex-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col shadow-inner">
        <div className="grid grid-cols-[3.5rem_1fr_3.5rem_3.5rem_1fr] border-b border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-400">
          <div className="text-right pr-2">Line</div>
          <div className="pl-2 truncate">Left: {loadedLeftPath || "(no file loaded)"}</div>
          <div className="text-center">Hunk</div>
          <div className="text-right pr-2">Line</div>
          <div className="pl-2 truncate">Right: {loadedRightPath || "(no file loaded)"}</div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40 font-mono text-xs">
          {!result || result.rows.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-slate-500 font-sans">
              {result ? "Files are identical or empty." : "Click 'Compare' to compute text diff."}
            </div>
          ) : (
            result.rows.map((row, rowIndex) => {
              const matchedHunk = hunks.find(
                (h) => rowIndex >= h.startRow && rowIndex <= h.endRow,
              );
              const isHunkStart = matchedHunk && matchedHunk.startRow === rowIndex;

              const rowBg =
                row.kind === "replace"
                  ? "bg-amber-500/10"
                  : row.kind === "insert"
                  ? "bg-emerald-500/10"
                  : row.kind === "delete"
                  ? "bg-rose-500/10"
                  : "hover:bg-slate-800/30";

              return (
                <div
                  key={rowIndex}
                  ref={(el) => {
                    hunkRefs.current[rowIndex] = el;
                  }}
                  className={`grid grid-cols-[3.5rem_1fr_3.5rem_3.5rem_1fr] items-center py-1 px-3 transition text-slate-300 ${rowBg}`}
                >
                  {/* Left Line Number & Text */}
                  <div className="text-right pr-2 text-slate-500 select-none">
                    {row.leftLineNumber ?? ""}
                  </div>
                  <div className="pl-2 truncate whitespace-pre">
                    {row.leftText !== null ? (
                      row.leftInline.length > 0 ? (
                        row.leftInline.map((span, sIdx) => {
                          const slice = row.leftText?.slice(span.start, span.end) ?? "";
                          return (
                            <span
                              key={sIdx}
                              className={
                                span.changed
                                  ? "bg-amber-500/30 text-amber-200 underline decoration-amber-400"
                                  : ""
                              }
                            >
                              {slice}
                            </span>
                          );
                        })
                      ) : (
                        row.leftText
                      )
                    ) : (
                      <span className="text-slate-600 italic">—</span>
                    )}
                  </div>

                  {/* Center Hunk Copy Arrows Column */}
                  <div className="flex items-center justify-center gap-1">
                    {isHunkStart && matchedHunk && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleCopyHunk(matchedHunk.id, "leftToRight")}
                          className="rounded bg-slate-800 p-1 text-sky-400 hover:bg-slate-700 hover:text-sky-300 transition"
                          title="Copy Left Hunk → Right"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyHunk(matchedHunk.id, "rightToLeft")}
                          className="rounded bg-slate-800 p-1 text-sky-400 hover:bg-slate-700 hover:text-sky-300 transition"
                          title="Copy Right Hunk ← Left"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Line Number & Text */}
                  <div className="text-right pr-2 text-slate-500 select-none">
                    {row.rightLineNumber ?? ""}
                  </div>
                  <div className="pl-2 truncate whitespace-pre">
                    {row.rightText !== null ? (
                      row.rightInline.length > 0 ? (
                        row.rightInline.map((span, sIdx) => {
                          const slice = row.rightText?.slice(span.start, span.end) ?? "";
                          return (
                            <span
                              key={sIdx}
                              className={
                                span.changed
                                  ? "bg-amber-500/30 text-amber-200 underline decoration-amber-400"
                                  : ""
                              }
                            >
                              {slice}
                            </span>
                          );
                        })
                      ) : (
                        row.rightText
                      )
                    ) : (
                      <span className="text-slate-600 italic">—</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default TextCompareView;
