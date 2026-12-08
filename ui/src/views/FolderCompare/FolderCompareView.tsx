import { useState, useEffect } from "react";
import {
  FolderGit2,
  Play,
  Square,
  Search,
  Filter,
  RefreshCw,
  ArrowRightLeft,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Trash2,
  ShieldAlert,
  FileCode2,
  Binary,
} from "lucide-react";
import {
  type CompareRule,
  type FolderCompareResult,
  type SyncPreset,
  type SyncPlan,
  type SyncExecutionReport,
  compareFolders,
  cancelFolderScan,
  planFolderSync,
  executeFolderSync,
  isTauriRuntime,
  pickPath,
} from "@/api/tauri";
import { useWorkspaceStore } from "@/store/workspaceStore";

export interface FolderCompareViewProps {
  initialLeftPath?: string;
  initialRightPath?: string;
}

export function FolderCompareView({
  initialLeftPath,
  initialRightPath,
}: FolderCompareViewProps) {
  const [leftRoot, setLeftRoot] = useState(initialLeftPath ?? "");
  const [rightRoot, setRightRoot] = useState(initialRightPath ?? "");
  const [compareRule, setCompareRule] = useState<CompareRule>("metadata");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<FolderCompareResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<"all" | "diffs" | "same" | "orphans">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [syncPreset, setSyncPreset] = useState<SyncPreset>("mirrorLeftToRight");
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncPlan, setSyncPlan] = useState<SyncPlan | null>(null);
  const [useTrash, setUseTrash] = useState(true);
  const [isExecutingSync, setIsExecutingSync] = useState(false);
  const [syncReport, setSyncReport] = useState<SyncExecutionReport | null>(null);

  useEffect(() => {
    if (initialLeftPath && initialRightPath) {
      void handleCompare();
    }
  }, [initialLeftPath, initialRightPath]);

  async function handleCompare() {
    setIsLoading(true);
    setSyncReport(null);
    setSyncPlan(null);
    setError(null);
    try {
      const res = await compareFolders(leftRoot, rightRoot, {
        rule: compareRule,
        timestampToleranceSecs: 2,
        includeGlobs: [],
        excludeGlobs: [],
        caseSensitive: false,
      });
      setResult(res);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Folder comparison failed: ${msg}`);
      console.error("Folder comparison failed:", err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCancel() {
    try {
      await cancelFolderScan();
      setIsLoading(false);
    } catch (err) {
      console.error("Cancel failed:", err);
    }
  }

  async function handlePreviewSync() {
    if (!result) return;
    try {
      const plan = await planFolderSync(result, syncPreset);
      setSyncPlan(plan);
      setIsSyncModalOpen(true);
      setSyncReport(null);
    } catch (err) {
      console.error("Failed to plan sync:", err);
    }
  }

  async function handleExecuteSync() {
    if (!syncPlan) return;
    setIsExecutingSync(true);
    setError(null);
    try {
      const report = await executeFolderSync(leftRoot, rightRoot, syncPlan, useTrash);
      setSyncReport(report);
      // Re-run comparison to update tree
      await handleCompare();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Sync execution failed: ${msg}`);
      console.error("Sync execution failed:", err);
    } finally {
      setIsExecutingSync(false);
    }
  }

  const filteredEntries = (result?.entries ?? []).filter((entry) => {
    // Search query filter
    if (searchQuery && !entry.relativePath.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    // Tab filter
    if (filterTab === "diffs") {
      return ["different", "typeMismatch", "error"].includes(entry.status);
    }
    if (filterTab === "same") {
      return entry.status === "identical";
    }
    if (filterTab === "orphans") {
      return ["leftOnly", "rightOnly"].includes(entry.status);
    }
    return true;
  });

  const summary = result?.summary ?? {
    identical: 0,
    different: 0,
    leftOnly: 0,
    rightOnly: 0,
    typeMismatch: 0,
    errors: 0,
  };

  return (
    <div className="mx-auto flex h-full max-w-7xl flex-col p-6 space-y-4">
      {/* Top Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80 p-5 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FolderGit2 className="h-6 w-6 text-sky-500 dark:text-sky-400" />
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Folder Compare &amp; Sync</h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Compare and synchronize directory trees using metadata, hashes, or binary byte-by-byte comparison.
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

        {/* Path Inputs & Rule selector */}
        <div className="grid gap-4 md:grid-cols-12 items-end pt-2">
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Left Folder Root</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={leftRoot}
                onChange={(e) => setLeftRoot(e.target.value)}
                placeholder="C:/path/to/left"
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("folder", "Select Left Folder");
                  if (p) setLeftRoot(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Right Folder Root</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rightRoot}
                onChange={(e) => setRightRoot(e.target.value)}
                placeholder="C:/path/to/right"
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("folder", "Select Right Folder");
                  if (p) setRightRoot(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Compare Rule</label>
            <select
              value={compareRule}
              onChange={(e) => setCompareRule(e.target.value as CompareRule)}
              className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
            >
              <option value="metadata">Metadata (Size + Mtime)</option>
              <option value="crc32">CRC32 Checksum</option>
              <option value="blake3">BLAKE3 Hash</option>
              <option value="binaryByteByByte">Binary Byte-by-Byte</option>
            </select>
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleCompare}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition shadow"
            >
              {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Compare
            </button>
            {isLoading && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition shadow-sm"
                title="Cancel Scan"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary Counters & Filter Bar */}
      {result && (
        <div className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          {/* Counters bar */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span className="font-semibold">{summary.identical}</span> Identical
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-amber-300">
              <AlertTriangle className="h-4 w-4" />
              <span className="font-semibold">{summary.different}</span> Different
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-sky-300">
              <span className="font-semibold">{summary.leftOnly}</span> Left Only
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-purple-300">
              <span className="font-semibold">{summary.rightOnly}</span> Right Only
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-rose-300">
              <span className="font-semibold">{summary.typeMismatch + summary.errors}</span> Mismatches / Errors
            </div>
            {result.cancelled && (
              <span className="rounded bg-rose-500/20 px-2.5 py-1 text-xs text-rose-300 font-semibold">
                Scan Cancelled
              </span>
            )}
          </div>

          {/* Filter & Search Bar + Sync Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400" />
              <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
                {(["all", "diffs", "same", "orphans"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterTab(tab)}
                    className={`rounded-md px-3 py-1 font-medium capitalize transition ${
                      filterTab === tab
                        ? "bg-sky-600 text-white shadow"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter paths..."
                  className="rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Sync Toolbar */}
            <div className="flex items-center gap-2">
              <select
                value={syncPreset}
                onChange={(e) => setSyncPreset(e.target.value as SyncPreset)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              >
                <option value="mirrorLeftToRight">Mirror Left → Right</option>
                <option value="mirrorRightToLeft">Mirror Right → Left</option>
                <option value="updateLeftToRight">Update Left → Right</option>
                <option value="updateRightToLeft">Update Right → Left</option>
              </select>
              <button
                type="button"
                onClick={handlePreviewSync}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 transition shadow"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Preview Sync (Dry Run)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side Comparison Table */}
      <div className="flex-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/40 flex flex-col shadow-inner">
        <div className="grid grid-cols-12 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-400">
          <div className="col-span-4">Relative Path</div>
          <div className="col-span-3 text-center">Comparison Status</div>
          <div className="col-span-2 text-center">Actions</div>
          <div className="col-span-1 text-right">Left Size</div>
          <div className="col-span-2 text-right">Right Size</div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 font-mono text-xs">
          {filteredEntries.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-slate-500 font-sans">
              {result ? "No entries match the current filter." : "Click 'Compare' to scan directory trees."}
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const statusColor =
                entry.status === "identical"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                  : entry.status === "different"
                  ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                  : entry.status === "leftOnly"
                  ? "bg-sky-500/10 text-sky-300 border-sky-500/30"
                  : entry.status === "rightOnly"
                  ? "bg-purple-500/10 text-purple-300 border-purple-500/30"
                  : "bg-rose-500/10 text-rose-300 border-rose-500/30";

              return (
                <div
                  key={entry.relativePath}
                  onDoubleClick={() => {
                    const isDir = entry.left?.isDir || entry.right?.isDir;
                    if (isDir) return;
                    const leftPath = `${leftRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                    const rightPath = `${rightRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                    useWorkspaceStore.getState().openTab("text", entry.relativePath, {
                      leftPath,
                      rightPath,
                    });
                  }}
                  className={`grid grid-cols-12 items-center px-4 py-2.5 hover:bg-slate-800/40 transition text-slate-300 ${
                    !(entry.left?.isDir || entry.right?.isDir) ? "cursor-pointer" : ""
                  }`}
                  title={
                    !(entry.left?.isDir || entry.right?.isDir)
                      ? "Double-click to open Text Compare"
                      : "Directory"
                  }
                >
                  <div className="col-span-4 flex items-center gap-2 truncate pr-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate">{entry.relativePath}</span>
                  </div>
                  <div className="col-span-3 flex items-center justify-center">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-sans font-medium uppercase tracking-wide ${statusColor}`}>
                      {entry.status}
                    </span>
                  </div>
                  <div className="col-span-2 flex items-center justify-center gap-1.5">
                    {!(entry.left?.isDir || entry.right?.isDir) ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const leftPath = `${leftRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                            const rightPath = `${rightRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                            useWorkspaceStore.getState().openTab("text", entry.relativePath, {
                              leftPath,
                              rightPath,
                            });
                          }}
                          className="rounded bg-sky-500/20 p-1 text-sky-300 hover:bg-sky-500/30 transition"
                          title="Open in Text Compare"
                        >
                          <FileCode2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const leftPath = `${leftRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                            const rightPath = `${rightRoot.replace(/[/\\]+$/, "")}/${entry.relativePath}`;
                            useWorkspaceStore.getState().openTab("binary", entry.relativePath, {
                              leftPath,
                              rightPath,
                            });
                          }}
                          className="rounded bg-sky-500/20 p-1 text-sky-300 hover:bg-sky-500/30 transition"
                          title="Open in Hex Compare"
                        >
                          <Binary className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </div>
                  <div className="col-span-1 text-right text-slate-400">
                    {entry.left ? `${entry.left.size} B` : "—"}
                  </div>
                  <div className="col-span-2 text-right text-slate-400">
                    {entry.right ? `${entry.right.size} B` : "—"}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Sync Preview Modal */}
      {isSyncModalOpen && syncPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Sync Dry-Run Preview ({syncPlan.preset})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Total Payload: <span className="text-sky-300 font-semibold">{syncPlan.totalBytes} bytes</span> across{" "}
                  <span className="text-sky-300 font-semibold">{syncPlan.actions.length}</span> actions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSyncModalOpen(false)}
                className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                ✕ Close
              </button>
            </div>

            {/* Actions list */}
            <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5 font-mono text-xs">
              {syncPlan.actions.length === 0 ? (
                <div className="py-8 text-center text-slate-500">No actions required for this preset.</div>
              ) : (
                syncPlan.actions.map((action, idx) => (
                  <div
                    key={`${action.relativePath}-${idx}`}
                    className="flex items-center justify-between rounded bg-slate-900/60 px-3 py-1.5 text-slate-300"
                  >
                    <span className="truncate pr-2">{action.relativePath}</span>
                    <span className="shrink-0 rounded bg-sky-500/20 px-2 py-0.5 text-[10px] text-sky-300 font-sans">
                      {action.kind} {action.size !== null ? `(${action.size} B)` : ""}
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Trash Checkbox & Execute button */}
            <div className="flex flex-col gap-4 border-t border-slate-800 pt-4">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={useTrash}
                  onChange={(e) => setUseTrash(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-sky-600 focus:ring-0"
                />
                <Trash2 className="h-4 w-4 text-sky-400" />
                <span>Send deleted files/folders to OS Recycle Bin / Trash (Safe Delete)</span>
              </label>

              {syncReport && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
                  <p className="font-semibold">Sync Completed Successfully!</p>
                  <p className="mt-1">
                    Succeeded: {syncReport.succeeded} actions | Failed: {syncReport.failed.length}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsSyncModalOpen(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isExecutingSync || syncPlan.actions.length === 0}
                  onClick={handleExecuteSync}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50 transition shadow"
                >
                  {isExecutingSync ? <RefreshCw className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
                  Execute Sync
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FolderCompareView;
