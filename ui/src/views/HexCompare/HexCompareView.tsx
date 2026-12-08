import { useState, useEffect } from "react";
import {
  Binary,
  Play,
  Square,
  ChevronUp,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Sliders,
} from "lucide-react";
import {
  type BinaryDiffSummary,
  type BinaryPage,
  type Endianness,
  type ByteInspection,
  scanBinaryDiff,
  cancelBinaryScan,
  readBinaryPage,
  copyBinaryRange,
  inspectSampleBytes,
  isTauriRuntime,
  pickPath,
} from "@/api/tauri";

export interface HexCompareViewProps {
  initialLeftPath?: string;
  initialRightPath?: string;
}

export function HexCompareView({
  initialLeftPath,
  initialRightPath,
}: HexCompareViewProps) {
  const [leftPath, setLeftPath] = useState(
    initialLeftPath || "C:/Projects/ComparePP/left/binary.bin",
  );
  const [rightPath, setRightPath] = useState(
    initialRightPath || "C:/Projects/ComparePP/right/binary.bin",
  );

  const [isLoading, setIsLoading] = useState(false);
  const [summary, setSummary] = useState<BinaryDiffSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentOffset, setCurrentOffset] = useState(0);
  const [page, setPage] = useState<BinaryPage | null>(null);

  const [activeDiffRangeIndex, setActiveDiffRangeIndex] = useState(0);
  const [goToOffsetInput, setGoToOffsetInput] = useState("0x00000000");

  const [selectedOffset, setSelectedOffset] = useState<number | null>(null);
  const [selectedBytes, setSelectedBytes] = useState<number[]>([]);
  const [endianness, setEndianness] = useState<Endianness>("little");
  const [byteInspection, setByteInspection] = useState<ByteInspection | null>(null);

  const pageSize = 256; // 16 rows × 16 bytes

  useEffect(() => {
    void handleCompare();
  }, [initialLeftPath, initialRightPath]);

  async function handleCompare() {
    setIsLoading(true);
    setError(null);
    try {
      const res = await scanBinaryDiff(leftPath, rightPath);
      setSummary(res);
      setActiveDiffRangeIndex(0);
      setCurrentOffset(0);
      await loadPage(0, res);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Binary diff scan failed: ${msg}`);
      console.error("Binary diff scan failed:", err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCancel() {
    try {
      await cancelBinaryScan();
      setIsLoading(false);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Cancel binary scan failed: ${msg}`);
      console.error("Cancel binary scan failed:", err);
    }
  }

  async function loadPage(offset: number, currentSummary?: BinaryDiffSummary | null) {
    const sum = currentSummary || summary;
    const maxLen = sum ? Math.max(sum.leftLength, sum.rightLength) : Number.MAX_SAFE_INTEGER;
    const clampedOffset = Math.max(0, Math.min(offset, maxLen));
    setCurrentOffset(clampedOffset);
    setGoToOffsetInput(`0x${clampedOffset.toString(16).toUpperCase().padStart(8, "0")}`);

    try {
      const p = await readBinaryPage(leftPath, rightPath, clampedOffset, pageSize);
      setPage(p);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Read binary page failed: ${msg}`);
      console.error("Read binary page failed:", err);
    }
  }

  async function handleInspect(offset: number, bytesSource: number[]) {
    setSelectedOffset(offset);
    const localIdx = offset - (page?.offset ?? 0);
    const slice = bytesSource.slice(localIdx, localIdx + 8);
    setSelectedBytes(slice);
    try {
      const inspection = await inspectSampleBytes(slice, endianness);
      setByteInspection(inspection);
    } catch (err) {
      console.error("Inspect sample bytes failed:", err);
    }
  }

  useEffect(() => {
    if (selectedOffset !== null && page) {
      void handleInspect(selectedOffset, page.leftBytes);
    }
  }, [endianness]);

  const diffRanges = summary?.diffRanges ?? [];
  const totalDiffs = diffRanges.length;

  function handlePrevDiff() {
    if (totalDiffs === 0) return;
    const nextIdx = (activeDiffRangeIndex - 1 + totalDiffs) % totalDiffs;
    setActiveDiffRangeIndex(nextIdx);
    jumpToRange(diffRanges[nextIdx]);
  }

  function handleNextDiff() {
    if (totalDiffs === 0) return;
    const nextIdx = (activeDiffRangeIndex + 1) % totalDiffs;
    setActiveDiffRangeIndex(nextIdx);
    jumpToRange(diffRanges[nextIdx]);
  }

  function jumpToRange(range?: { start: number; end: number }) {
    if (!range) return;
    const pageAligned = Math.floor(range.start / pageSize) * pageSize;
    void loadPage(pageAligned);
  }

  function handleGoToOffsetSubmit(e: React.FormEvent) {
    e.preventDefault();
    let parsed = 0;
    const trimmed = goToOffsetInput.trim();
    if (trimmed.startsWith("0x") || trimmed.startsWith("0X")) {
      parsed = parseInt(trimmed, 16);
    } else {
      parsed = parseInt(trimmed, 10);
    }
    if (!isNaN(parsed)) {
      const pageAligned = Math.floor(parsed / pageSize) * pageSize;
      void loadPage(pageAligned);
    }
  }

  async function handleCopyRange(direction: "leftToRight" | "rightToLeft") {
    const range = diffRanges[activeDiffRangeIndex];
    if (!range) return;
    const src = direction === "leftToRight" ? leftPath : rightPath;
    const dst = direction === "leftToRight" ? rightPath : leftPath;
    setError(null);
    try {
      await copyBinaryRange(src, dst, range);
      await handleCompare();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Copy binary range failed: ${msg}`);
      console.error("Copy binary range failed:", err);
    }
  }

  const rows = [];
  if (page) {
    for (let r = 0; r < 16; r++) {
      const rowOffset = page.offset + r * 16;
      const leftRowBytes: number[] = [];
      const rightRowBytes: number[] = [];
      const leftRowDiffs: boolean[] = [];
      const rightRowDiffs: boolean[] = [];

      for (let c = 0; c < 16; c++) {
        const idx = r * 16 + c;
        const lByte = page.leftBytes[idx];
        const rByte = page.rightBytes[idx];
        const isDiff = page.diffIndices.includes(idx);

        if (lByte !== undefined) leftRowBytes.push(lByte);
        if (rByte !== undefined) rightRowBytes.push(rByte);
        leftRowDiffs.push(isDiff);
        rightRowDiffs.push(isDiff);
      }

      rows.push({
        rowOffset,
        leftRowBytes,
        rightRowBytes,
        leftRowDiffs,
        rightRowDiffs,
      });
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-7xl flex-col p-6 space-y-4">
      {/* Top Header & Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80 p-4 shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Binary className="h-6 w-6 text-sky-500 dark:text-sky-400" />
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Side-by-Side Hex / Binary Compare</h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Compare binary files with paged hex/ASCII grids, differing byte highlighting, live byte inspection, and range patching.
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

        {/* Path Inputs & Compare Button */}
        <div className="grid gap-4 md:grid-cols-12 items-end pt-1">
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Left File Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={leftPath}
                onChange={(e) => setLeftPath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Left Binary File");
                  if (p) setLeftPath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-5">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Right File Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rightPath}
                onChange={(e) => setRightPath(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Right Binary File");
                  if (p) setRightPath(p);
                }}
                className="rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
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
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition shadow"
            >
              {isLoading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Compare
            </button>
            {isLoading && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition shadow-sm"
                title="Cancel Scan"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation & Pagination Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {/* Diff Range Navigation */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1">
              <span className="text-slate-600 dark:text-slate-400 font-mono">
                Diff: {totalDiffs > 0 ? `${activeDiffRangeIndex + 1} / ${totalDiffs}` : "0 / 0"}
              </span>
              <button
                type="button"
                disabled={totalDiffs === 0}
                onClick={handlePrevDiff}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                title="Previous Diff Range"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalDiffs === 0}
                onClick={handleNextDiff}
                className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
                title="Next Diff Range"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Go to Offset Input */}
            <form onSubmit={handleGoToOffsetSubmit} className="flex items-center gap-1.5">
              <span className="text-slate-600 dark:text-slate-400">Go to:</span>
              <input
                type="text"
                value={goToOffsetInput}
                onChange={(e) => setGoToOffsetInput(e.target.value)}
                className="w-28 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
                placeholder="0x00000000"
              />
              <button
                type="submit"
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-sm"
              >
                Jump
              </button>
            </form>
          </div>

          <div className="flex items-center gap-3">
            {/* Page Controls */}
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1">
              <span className="text-slate-600 dark:text-slate-400 font-mono">
                Offset: 0x{currentOffset.toString(16).toUpperCase().padStart(8, "0")}
              </span>
              <button
                type="button"
                disabled={currentOffset === 0}
                onClick={() => void loadPage(currentOffset - pageSize)}
                className="rounded px-2 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition font-sans shadow-sm"
              >
                Prev Page
              </button>
              <button
                type="button"
                onClick={() => void loadPage(currentOffset + pageSize)}
                className="rounded px-2 py-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition font-sans shadow-sm"
              >
                Next Page
              </button>
            </div>

            {/* Range Copy Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={totalDiffs === 0}
                onClick={() => handleCopyRange("leftToRight")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-500 disabled:opacity-40 transition shadow"
                title="Copy current diff range Left → Right"
              >
                Copy Range <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={totalDiffs === 0}
                onClick={() => handleCopyRange("rightToLeft")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-500 disabled:opacity-40 transition shadow"
                title="Copy current diff range Right ← Left"
              >
                <ArrowLeft className="h-3 w-3" /> Copy Range
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Layout: Synchronized Hex Grid + Byte Inspector Sidebar */}
      <div className="flex flex-1 gap-4 overflow-hidden">
        {/* Left/Right Hex Table */}
        <div className="flex-1 overflow-hidden rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/40 flex flex-col shadow-inner">
          <div className="grid grid-cols-12 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-400">
            <div className="col-span-2 font-mono">Offset</div>
            <div className="col-span-5 font-mono">Left: Hex (16B) + ASCII</div>
            <div className="col-span-5 font-mono">Right: Hex (16B) + ASCII</div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/40 font-mono text-xs">
            {!page || rows.length === 0 ? (
              <div className="flex h-32 items-center justify-center text-slate-500 font-sans">
                {summary ? "Loading binary page..." : "Click 'Compare' to scan binary diff."}
              </div>
            ) : (
              rows.map((row) => {
                const offsetHex = `0x${row.rowOffset.toString(16).toUpperCase().padStart(8, "0")}`;

                const leftAsciiStr = row.leftRowBytes
                  .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
                  .join("");

                const rightAsciiStr = row.rightRowBytes
                  .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : "."))
                  .join("");

                return (
                  <div
                    key={row.rowOffset}
                    className="grid grid-cols-12 items-center py-2 px-3 hover:bg-slate-100 dark:hover:bg-slate-800/30 transition text-slate-800 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800/40"
                  >
                    <div className="col-span-2 text-slate-500 select-none pr-3 border-r border-slate-200 dark:border-slate-800 font-mono">{offsetHex}</div>

                    {/* Left Hex + ASCII */}
                    <div className="col-span-5 flex items-center gap-4 truncate pl-3 pr-3 border-r border-slate-200 dark:border-slate-800">
                      <div className="tracking-wider text-slate-900 dark:text-slate-200">
                        {row.leftRowBytes.map((b, cIdx) => {
                          const byteGlobalOffset = row.rowOffset + cIdx;
                          const isSelected = selectedOffset === byteGlobalOffset;
                          const isDiff = row.leftRowDiffs[cIdx];
                          const byteHex = b.toString(16).toUpperCase().padStart(2, "0");
                          return (
                            <span
                              key={cIdx}
                              onClick={() => void handleInspect(byteGlobalOffset, page.leftBytes)}
                              className={`cursor-pointer px-1 py-0.5 rounded ${cIdx === 7 ? "mr-2" : "mr-1"} ${
                                isSelected
                                  ? "bg-sky-500 text-white font-bold"
                                  : isDiff
                                  ? "bg-amber-500/30 text-amber-800 dark:text-amber-200 underline decoration-amber-400 font-semibold"
                                  : "hover:bg-slate-200 dark:hover:bg-slate-800"
                              }`}
                            >
                              {byteHex}
                            </span>
                          );
                        })}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 select-none tracking-normal pl-3 border-l border-slate-200 dark:border-slate-800">
                        {leftAsciiStr}
                      </div>
                    </div>

                    {/* Right Hex + ASCII */}
                    <div className="col-span-5 flex items-center gap-4 truncate pl-3">
                      <div className="tracking-wider text-slate-900 dark:text-slate-200">
                        {row.rightRowBytes.map((b, cIdx) => {
                          const byteGlobalOffset = row.rowOffset + cIdx;
                          const isSelected = selectedOffset === byteGlobalOffset;
                          const isDiff = row.rightRowDiffs[cIdx];
                          const byteHex = b.toString(16).toUpperCase().padStart(2, "0");
                          return (
                            <span
                              key={cIdx}
                              onClick={() => void handleInspect(byteGlobalOffset, page.rightBytes)}
                              className={`cursor-pointer px-1 py-0.5 rounded ${cIdx === 7 ? "mr-2" : "mr-1"} ${
                                isSelected
                                  ? "bg-sky-500 text-white font-bold"
                                  : isDiff
                                  ? "bg-amber-500/30 text-amber-800 dark:text-amber-200 underline decoration-amber-400 font-semibold"
                                  : "hover:bg-slate-200 dark:hover:bg-slate-800"
                              }`}
                            >
                              {byteHex}
                            </span>
                          );
                        })}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 select-none tracking-normal pl-3 border-l border-slate-200 dark:border-slate-800">
                        {rightAsciiStr}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right-Hand Byte Inspector Sidebar */}
        <div className="w-80 rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/80 p-4 flex flex-col gap-4 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-sky-500 dark:text-sky-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Byte Inspector
              </h2>
            </div>
            {/* Endianness Toggle */}
            <div className="flex rounded bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setEndianness("little")}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  endianness === "little"
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                LE
              </button>
              <button
                type="button"
                onClick={() => setEndianness("big")}
                className={`rounded px-2 py-0.5 font-medium transition ${
                  endianness === "big"
                    ? "bg-sky-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                BE
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200 dark:border-slate-800/80 shadow-sm">
              <span className="text-slate-500 dark:text-slate-400">Selected Offset:</span>
              <span className="text-sky-600 dark:text-sky-300 font-semibold">
                {selectedOffset !== null
                  ? `0x${selectedOffset.toString(16).toUpperCase().padStart(8, "0")}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between rounded bg-slate-50 dark:bg-slate-950 p-2 border border-slate-200 dark:border-slate-800/80 shadow-sm">
              <span className="text-slate-500 dark:text-slate-400">Raw Bytes (up to 8):</span>
              <span className="text-slate-800 dark:text-slate-200">
                {selectedBytes.length > 0
                  ? selectedBytes.map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ")
                  : "—"}
              </span>
            </div>
          </div>

          {/* Decoded Values */}
          <div className="flex-1 overflow-y-auto space-y-1.5 font-mono text-xs pr-1">
            <div className="text-[11px] font-sans font-semibold text-slate-600 dark:text-slate-400 pt-1">
              Decoded Multi-Type Values ({endianness === "little" ? "Little Endian" : "Big Endian"}):
            </div>

            {[
              { label: "u8", val: byteInspection?.u8Val },
              { label: "i8", val: byteInspection?.i8Val },
              { label: "u16", val: byteInspection?.u16Val },
              { label: "i16", val: byteInspection?.i16Val },
              { label: "u32", val: byteInspection?.u32Val },
              { label: "i32", val: byteInspection?.i32Val },
              { label: "u64", val: byteInspection?.u64Val },
              { label: "i64", val: byteInspection?.i64Val },
              { label: "f32", val: byteInspection?.f32Val },
              { label: "f64", val: byteInspection?.f64Val },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded bg-slate-50 dark:bg-slate-950 px-3 py-1.5 border border-slate-200 dark:border-slate-800/60 shadow-sm"
              >
                <span className="text-slate-500 dark:text-slate-400 font-semibold">{item.label}</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {item.val !== null && item.val !== undefined ? String(item.val) : "—"}
                </span>
              </div>
            ))}
          </div>

          {summary && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-[11px] text-slate-600 dark:text-slate-400 font-sans space-y-1">
              <div className="flex justify-between">
                <span>Left Length:</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono">{summary.leftLength} B</span>
              </div>
              <div className="flex justify-between">
                <span>Right Length:</span>
                <span className="text-slate-800 dark:text-slate-200 font-mono">{summary.rightLength} B</span>
              </div>
              <div className="flex justify-between">
                <span>Total Diff Bytes:</span>
                <span className="text-amber-600 dark:text-amber-300 font-mono font-semibold">{summary.totalDiffBytes} B</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default HexCompareView;
