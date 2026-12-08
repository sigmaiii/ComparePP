import { useState, useEffect, useRef } from "react";
import {
  GitMerge,
  Play,
  ChevronUp,
  ChevronDown,
  Save,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  type MergeResult,
  type ConflictChoice,
  mergeTextFiles,
  resolveMergeConflict,
  saveTextFile,
  isTauriRuntime,
  pickPath,
} from "@/api/tauri";

export interface MergeCompareViewProps {
  initialBasePath?: string;
  initialLeftPath?: string;
  initialRightPath?: string;
  initialOutputPath?: string;
}

export function MergeCompareView({
  initialBasePath,
  initialLeftPath,
  initialRightPath,
  initialOutputPath,
}: MergeCompareViewProps) {
  const [basePath, setBasePath] = useState(
    initialBasePath || "C:/Projects/ComparePP/base/src/lib.rs",
  );
  const [leftPath, setLeftPath] = useState(
    initialLeftPath || "C:/Projects/ComparePP/left/src/lib.rs",
  );
  const [rightPath, setRightPath] = useState(
    initialRightPath || "C:/Projects/ComparePP/right/src/lib.rs",
  );
  const [outputPath, setOutputPath] = useState(
    initialOutputPath || "C:/Projects/ComparePP/merged/src/lib.rs",
  );

  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<MergeResult | null>(null);
  const [mergedTextContent, setMergedTextContent] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeConflictIndex, setActiveConflictIndex] = useState(0);
  const conflictRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    void handleMerge();
  }, [initialBasePath, initialLeftPath, initialRightPath]);

  async function handleMerge() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await mergeTextFiles(basePath, leftPath, rightPath);
      setResult(res);
      setMergedTextContent(res.mergedText);
      setIsDirty(false);
      setActiveConflictIndex(0);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`3-way merge failed: ${msg}`);
      console.error("3-way merge failed:", err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResolve(regionId: number, choice: ConflictChoice) {
    if (!result) return;
    setError(null);
    try {
      const updated = await resolveMergeConflict(result, regionId, choice);
      setResult(updated);
      setMergedTextContent(updated.mergedText);
      setIsDirty(true);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Resolve conflict failed: ${msg}`);
      console.error("Resolve conflict failed:", err);
    }
  }

  async function handleSaveOutput() {
    setError(null);
    try {
      await saveTextFile(
        outputPath,
        mergedTextContent,
        result?.baseLineEnding || "lf",
      );
      setIsDirty(false);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Save output file failed: ${msg}`);
      console.error("Save output file failed:", err);
    }
  }

  const conflictRegions = result?.regions.filter((r) => r.resolution === "conflict") ?? [];
  const totalConflicts = conflictRegions.length;

  function handlePrevConflict() {
    if (totalConflicts === 0) return;
    const nextIdx = (activeConflictIndex - 1 + totalConflicts) % totalConflicts;
    setActiveConflictIndex(nextIdx);
    scrollToConflict(nextIdx);
  }

  function handleNextConflict() {
    if (totalConflicts === 0) return;
    const nextIdx = (activeConflictIndex + 1) % totalConflicts;
    setActiveConflictIndex(nextIdx);
    scrollToConflict(nextIdx);
  }

  function scrollToConflict(index: number) {
    const region = conflictRegions[index];
    if (region && conflictRefs.current[region.id]) {
      conflictRefs.current[region.id]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-7xl flex-col p-6 space-y-4">
      {/* Top Header & Path Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <GitMerge className="h-6 w-6 text-sky-500 dark:text-sky-400" />
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">3-Way Merge &amp; Conflict Resolution</h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Resolve conflicts across Base, Left (Local), and Right (Remote) files into a unified output.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                isTauriRuntime()
                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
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

        {/* Path Inputs Grid */}
        <div className="grid gap-4 md:grid-cols-12 items-end pt-1">
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Base File Path</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={basePath}
                onChange={(e) => setBasePath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Base File");
                  if (p) setBasePath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Left File (Local)</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={leftPath}
                onChange={(e) => setLeftPath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Left File");
                  if (p) setLeftPath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Right File (Remote)</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={rightPath}
                onChange={(e) => setRightPath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Right File");
                  if (p) setRightPath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleMerge}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition shadow"
            >
              {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Merge
            </button>
          </div>
        </div>

        {/* Output Path & Merge Actions Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">Output:</label>
            <div className="flex gap-1.5 w-full">
              <input
                type="text"
                value={outputPath}
                onChange={(e) => setOutputPath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Output File");
                  if (p) setOutputPath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Conflict Counter Badge */}
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium border ${
                totalConflicts > 0
                  ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30"
                  : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
              }`}
            >
              {totalConflicts > 0 ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {totalConflicts} conflict{totalConflicts === 1 ? "" : "s"} remaining
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Clean (0 conflicts)
                </>
              )}
            </div>

            {/* Conflict Navigation */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-1">
              <button
                type="button"
                disabled={totalConflicts === 0}
                onClick={handlePrevConflict}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                title="Previous Conflict"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalConflicts === 0}
                onClick={handleNextConflict}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                title="Next Conflict"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Save Output Button */}
            <button
              type="button"
              onClick={handleSaveOutput}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 font-medium text-white hover:bg-emerald-500 transition shadow"
            >
              <Save className="h-3.5 w-3.5" />
              Save Output
              {isDirty && <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[9px] text-slate-950 font-bold">●</span>}
            </button>
          </div>
        </div>
      </div>

      {/* Top Half: 3-Column Synchronized Region List */}
      <div className="h-72 overflow-hidden rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/40 flex flex-col shadow-inner">
        <div className="grid grid-cols-12 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-400">
          <div className="col-span-3 pl-2">Left (Local)</div>
          <div className="col-span-3 pl-2">Base</div>
          <div className="col-span-3 pl-2">Right (Remote)</div>
          <div className="col-span-3 pl-2 text-center">Resolution &amp; Actions</div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/40 font-mono text-xs">
          {!result || result.regions.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-slate-500 font-sans">
              {result ? "No merge regions." : "Click 'Merge' to compute 3-way merge."}
            </div>
          ) : (
            result.regions.map((region) => {
              const isConflict = region.resolution === "conflict";
              const rowBg =
                region.resolution === "conflict"
                  ? "bg-rose-500/10 border-l-4 border-rose-500"
                  : region.resolution === "takeLeft"
                  ? "bg-sky-500/10 border-l-4 border-sky-500"
                  : region.resolution === "takeRight"
                  ? "bg-indigo-500/10 border-l-4 border-indigo-500"
                  : "hover:bg-slate-100 dark:hover:bg-slate-800/30";

              return (
                <div
                  key={region.id}
                  ref={(el) => {
                    conflictRefs.current[region.id] = el;
                  }}
                  className={`grid grid-cols-12 items-center py-2 px-3 transition text-slate-800 dark:text-slate-300 ${rowBg}`}
                >
                  <div className="col-span-3 pl-2 truncate whitespace-pre text-sky-600 dark:text-sky-300">
                    {region.leftLines.join("\n") || <span className="text-slate-400 dark:text-slate-600 italic">—</span>}
                  </div>
                  <div className="col-span-3 pl-2 truncate whitespace-pre text-slate-600 dark:text-slate-400">
                    {region.baseLines.join("\n") || <span className="text-slate-400 dark:text-slate-600 italic">—</span>}
                  </div>
                  <div className="col-span-3 pl-2 truncate whitespace-pre text-indigo-600 dark:text-indigo-300">
                    {region.rightLines.join("\n") || <span className="text-slate-400 dark:text-slate-600 italic">—</span>}
                  </div>
                  <div className="col-span-3 pl-2 flex flex-wrap items-center justify-center gap-1">
                    {isConflict ? (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => handleResolve(region.id, "takeLeft")}
                          className="rounded bg-sky-600/30 px-2 py-0.5 text-[10px] font-medium text-sky-800 dark:text-sky-200 hover:bg-sky-600/50 transition border border-sky-500/30"
                        >
                          Take Left
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(region.id, "takeRight")}
                          className="rounded bg-indigo-600/30 px-2 py-0.5 text-[10px] font-medium text-indigo-800 dark:text-indigo-200 hover:bg-indigo-600/50 transition border border-indigo-500/30"
                        >
                          Take Right
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(region.id, "takeBothLeftFirst")}
                          className="rounded bg-emerald-600/30 px-2 py-0.5 text-[10px] font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/50 transition border border-emerald-500/30"
                        >
                          Take Both
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(region.id, "takeBase")}
                          className="rounded bg-slate-200 dark:bg-slate-700/50 px-2 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition border border-slate-300 dark:border-slate-600/30"
                        >
                          Take Base
                        </button>
                      </div>
                    ) : (
                      <span className="rounded bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                        {region.resolution}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom Half: Editable Merged Output Pane */}
      <div className="flex-1 overflow-hidden rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col shadow-inner">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
          <span>Merged Output Result (Editable)</span>
          <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
            Line Ending: {result?.baseLineEnding?.toUpperCase() || "LF"}
          </span>
        </div>
        <div className="flex-1 p-2">
          <textarea
            value={mergedTextContent}
            onChange={(e) => {
              setMergedTextContent(e.target.value);
              setIsDirty(true);
            }}
            className="h-full w-full resize-none rounded-lg border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
            placeholder="Merged output text..."
          />
        </div>
      </div>
    </div>
  );
}

export default MergeCompareView;
