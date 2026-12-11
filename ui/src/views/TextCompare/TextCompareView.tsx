import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeDesc, Text } from "@codemirror/state";
import {
  FileCode2,
  Play,
  ChevronUp,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Save,
  RefreshCw,
  Undo2,
  Redo2,
  Pin,
  PinOff,
  Eraser,
} from "lucide-react";
import {
  type AlignmentAnchor,
  type TextDiffResult,
  diffTextFiles,
  diffTextStrings,
  copyTextHunk,
  saveTextFile,
  isTauriRuntime,
  pickPath,
  pickSavePath,
} from "@/api/tauri";
import { useWorkspaceStore } from "@/store/workspaceStore";
import {
  computeSideDiffLayout,
  mapAnchorsThroughChanges,
  removeAnchorAtLine,
  upsertAnchor,
  type PaneSide,
} from "./anchorUtils";
import {
  DiffCodeMirrorPane,
  type DiffCodeMirrorPaneHandle,
} from "./DiffCodeMirrorPane";

export interface TextCompareViewProps {
  initialLeftPath?: string;
  initialRightPath?: string;
}

interface TextHistoryEntry {
  leftContent: string;
  rightContent: string;
  anchors: AlignmentAnchor[];
}

interface PendingAlign {
  side: PaneSide;
  line: number;
}

const LIVE_DIFF_DEBOUNCE_MS = 160;
const HISTORY_CHECKPOINT_MS = 800;

export function TextCompareView({
  initialLeftPath,
  initialRightPath,
}: TextCompareViewProps) {
  const theme = useWorkspaceStore((s) => s.theme);
  const isLight = theme === "light";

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

  const [leftTextContent, setLeftTextContent] = useState("");
  const [rightTextContent, setRightTextContent] = useState("");
  const [isLeftDirty, setIsLeftDirty] = useState(false);
  const [isRightDirty, setIsRightDirty] = useState(false);

  const [anchors, setAnchors] = useState<AlignmentAnchor[]>([]);
  const [pendingAlign, setPendingAlign] = useState<PendingAlign | null>(null);

  const [past, setPast] = useState<TextHistoryEntry[]>([]);
  const [future, setFuture] = useState<TextHistoryEntry[]>([]);
  const [activeHunkIndex, setActiveHunkIndex] = useState(0);

  const leftPaneRef = useRef<DiffCodeMirrorPaneHandle | null>(null);
  const rightPaneRef = useRef<DiffCodeMirrorPaneHandle | null>(null);

  const requestSeqRef = useRef(0);
  const diffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCommittedSnapshotRef = useRef<TextHistoryEntry>({
    leftContent: "",
    rightContent: "",
    anchors: [],
  });

  const leftContentRef = useRef(leftTextContent);
  leftContentRef.current = leftTextContent;
  const rightContentRef = useRef(rightTextContent);
  rightContentRef.current = rightTextContent;
  const anchorsRef = useRef(anchors);
  anchorsRef.current = anchors;

  const pushHistory = useCallback(
    (l: string, r: string, currentAnchors: AlignmentAnchor[]) => {
      if (historyTimerRef.current) {
        clearTimeout(historyTimerRef.current);
        historyTimerRef.current = null;
      }
      setPast((prev) => [
        ...prev.slice(-49),
        { leftContent: l, rightContent: r, anchors: currentAnchors },
      ]);
      setFuture([]);
    },
    [],
  );

  const scheduleTypingHistoryCheckpoint = useCallback(() => {
    if (historyTimerRef.current) {
      clearTimeout(historyTimerRef.current);
    }
    const baseSnapshot = lastCommittedSnapshotRef.current;
    historyTimerRef.current = setTimeout(() => {
      historyTimerRef.current = null;
      const curL = leftContentRef.current;
      const curR = rightContentRef.current;
      const curA = anchorsRef.current;
      if (
        baseSnapshot.leftContent !== curL ||
        baseSnapshot.rightContent !== curR ||
        JSON.stringify(baseSnapshot.anchors) !== JSON.stringify(curA)
      ) {
        setPast((prev) => [...prev.slice(-49), baseSnapshot]);
        setFuture([]);
        lastCommittedSnapshotRef.current = {
          leftContent: curL,
          rightContent: curR,
          anchors: curA,
        };
      }
    }, HISTORY_CHECKPOINT_MS);
  }, []);

  const runLiveDiff = useCallback(
    async (
      lText: string,
      rText: string,
      currentAnchors: AlignmentAnchor[],
      opts?: {
        ignoreWhitespace?: boolean;
        ignoreLineEndings?: boolean;
        ignoreCase?: boolean;
      },
    ) => {
      const seq = ++requestSeqRef.current;
      if (lText.length === 0 && rText.length === 0) {
        setResult(null);
        setActiveHunkIndex(0);
        return;
      }
      try {
        const res = await diffTextStrings(lText, rText, {
          ignoreWhitespace: opts?.ignoreWhitespace ?? ignoreWhitespace,
          ignoreLineEndings: opts?.ignoreLineEndings ?? ignoreLineEndings,
          ignoreCase: opts?.ignoreCase ?? ignoreCase,
          anchors: currentAnchors,
          preserveTrailingEmptyLine: true,
        });
        if (seq !== requestSeqRef.current) return;
        setResult(res);
      } catch (err: unknown) {
        if (seq !== requestSeqRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Live diff failed: ${msg}`);
        console.error("Live diff failed:", err);
      }
    },
    [ignoreWhitespace, ignoreLineEndings, ignoreCase],
  );

  const scheduleLiveDiff = useCallback(
    (lText: string, rText: string, nextAnchors: AlignmentAnchor[], immediate = false) => {
      if (diffTimerRef.current) {
        clearTimeout(diffTimerRef.current);
        diffTimerRef.current = null;
      }
      if (immediate) {
        void runLiveDiff(lText, rText, nextAnchors);
      } else {
        diffTimerRef.current = setTimeout(() => {
          diffTimerRef.current = null;
          void runLiveDiff(lText, rText, nextAnchors);
        }, LIVE_DIFF_DEBOUNCE_MS);
      }
    },
    [runLiveDiff],
  );

  // Clean up timers on unmount.
  useEffect(() => {
    return () => {
      if (diffTimerRef.current) clearTimeout(diffTimerRef.current);
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, []);

  // Re-diff immediately whenever comparison options change.
  useEffect(() => {
    if (leftContentRef.current.length === 0 && rightContentRef.current.length === 0) {
      return;
    }
    void runLiveDiff(leftContentRef.current, rightContentRef.current, anchorsRef.current, {
      ignoreWhitespace,
      ignoreLineEndings,
      ignoreCase,
    });
  }, [ignoreWhitespace, ignoreLineEndings, ignoreCase, runLiveDiff]);

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);
    setFuture((prev) => [
      {
        leftContent: leftContentRef.current,
        rightContent: rightContentRef.current,
        anchors: anchorsRef.current,
      },
      ...prev,
    ]);
    setPast(newPast);
    setLeftTextContent(previous.leftContent);
    setRightTextContent(previous.rightContent);
    setAnchors(previous.anchors);
    setIsLeftDirty(true);
    setIsRightDirty(true);
    lastCommittedSnapshotRef.current = previous;
    scheduleLiveDiff(previous.leftContent, previous.rightContent, previous.anchors, true);
  }, [past, scheduleLiveDiff]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    const newFuture = future.slice(1);
    setPast((prev) => [
      ...prev,
      {
        leftContent: leftContentRef.current,
        rightContent: rightContentRef.current,
        anchors: anchorsRef.current,
      },
    ]);
    setFuture(newFuture);
    setLeftTextContent(next.leftContent);
    setRightTextContent(next.rightContent);
    setAnchors(next.anchors);
    setIsLeftDirty(true);
    setIsRightDirty(true);
    lastCommittedSnapshotRef.current = next;
    scheduleLiveDiff(next.leftContent, next.rightContent, next.anchors, true);
  }, [future, scheduleLiveDiff]);

  // Load initial paths if opened from Folder Compare or Bookmarks.
  useEffect(() => {
    if (initialLeftPath && initialRightPath) {
      void handleCompare();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLeftPath, initialRightPath]);

  // Global keyboard shortcuts: Escape cancels pending alignment; Ctrl+Z/Y when outside inputs/CodeMirror.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && pendingAlign !== null) {
        e.preventDefault();
        setPendingAlign(null);
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "z" || key === "y") {
          const target = e.target as HTMLElement | null;
          const tag = target?.tagName;
          if (
            tag === "INPUT" ||
            tag === "TEXTAREA" ||
            target?.closest(".cm-editor")
          ) {
            return;
          }
          e.preventDefault();
          if (key === "z") {
            if (e.shiftKey) handleRedo();
            else handleUndo();
          } else {
            handleRedo();
          }
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingAlign, handleUndo, handleRedo]);

  async function handleCompare() {
    const trimmedLeft = leftPath.trim();
    const trimmedRight = rightPath.trim();

    // If neither file path is specified, re-diff the live scratchpad buffers directly.
    if (!trimmedLeft && !trimmedRight) {
      setError(null);
      await runLiveDiff(leftTextContent, rightTextContent, anchors);
      return;
    }

    if (!trimmedLeft || !trimmedRight) {
      setError(
        "Provide both Left and Right file paths to load from disk, or clear both paths to compare pasted scratchpad text.",
      );
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await diffTextFiles(trimmedLeft, trimmedRight, {
        ignoreWhitespace,
        ignoreLineEndings,
        ignoreCase,
        anchors: [],
        preserveTrailingEmptyLine: true,
      });
      setResult(res);
      setLoadedLeftPath(trimmedLeft);
      setLoadedRightPath(trimmedRight);
      setAnchors([]);
      setPendingAlign(null);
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
      setPast([]);
      setFuture([]);
      lastCommittedSnapshotRef.current = {
        leftContent: lText,
        rightContent: rText,
        anchors: [],
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Text diff failed: ${msg}`);
      console.error("Text diff failed:", err);
    } finally {
      setIsLoading(false);
    }
  }

  const handleDocChange = useCallback(
    (
      side: PaneSide,
      newText: string,
      startDoc: Text,
      newDoc: Text,
      changes: ChangeDesc,
    ) => {
      const nextAnchors = mapAnchorsThroughChanges(
        anchorsRef.current,
        side,
        startDoc,
        newDoc,
        changes,
      );
      if (nextAnchors !== anchorsRef.current) {
        setAnchors(nextAnchors);
        anchorsRef.current = nextAnchors;
      }

      if (side === "left") {
        setLeftTextContent(newText);
        leftContentRef.current = newText;
        setIsLeftDirty(true);
        scheduleLiveDiff(newText, rightContentRef.current, nextAnchors, false);
      } else {
        setRightTextContent(newText);
        rightContentRef.current = newText;
        setIsRightDirty(true);
        scheduleLiveDiff(leftContentRef.current, newText, nextAnchors, false);
      }

      scheduleTypingHistoryCheckpoint();
    },
    [scheduleLiveDiff, scheduleTypingHistoryCheckpoint],
  );

  const handleLeftDocChange = useCallback(
    (newText: string, startDoc: Text, newDoc: Text, changes: ChangeDesc) => {
      handleDocChange("left", newText, startDoc, newDoc, changes);
    },
    [handleDocChange],
  );

  const handleRightDocChange = useCallback(
    (newText: string, startDoc: Text, newDoc: Text, changes: ChangeDesc) => {
      handleDocChange("right", newText, startDoc, newDoc, changes);
    },
    [handleDocChange],
  );

  const handleAlignClick = useCallback(
    (side: PaneSide, lineNumber: number) => {
      const currentAnchors = anchorsRef.current;

      // If no pending alignment and clicking an already-pinned line, unpin it.
      if (pendingAlign === null) {
        const isAlreadyPinned = currentAnchors.some((a) =>
          side === "left" ? a.leftLine === lineNumber : a.rightLine === lineNumber,
        );
        if (isAlreadyPinned) {
          pushHistory(leftContentRef.current, rightContentRef.current, currentAnchors);
          const next = removeAnchorAtLine(currentAnchors, side, lineNumber);
          setAnchors(next);
          anchorsRef.current = next;
          lastCommittedSnapshotRef.current = {
            leftContent: leftContentRef.current,
            rightContent: rightContentRef.current,
            anchors: next,
          };
          scheduleLiveDiff(leftContentRef.current, rightContentRef.current, next, true);
          return;
        }
        setPendingAlign({ side, line: lineNumber });
        return;
      }

      // Clicking the same side cancels (same line) or updates the source line.
      if (pendingAlign.side === side) {
        if (pendingAlign.line === lineNumber) {
          setPendingAlign(null);
        } else {
          setPendingAlign({ side, line: lineNumber });
        }
        return;
      }

      // Clicking the opposite pane completes the alignment pair.
      const newAnchor: AlignmentAnchor =
        pendingAlign.side === "left"
          ? { leftLine: pendingAlign.line, rightLine: lineNumber }
          : { leftLine: lineNumber, rightLine: pendingAlign.line };

      const leftCount = leftPaneRef.current?.getLineCount() ?? 1;
      const rightCount = rightPaneRef.current?.getLineCount() ?? 1;

      pushHistory(leftContentRef.current, rightContentRef.current, currentAnchors);
      const next = upsertAnchor(currentAnchors, newAnchor, leftCount, rightCount);
      setAnchors(next);
      anchorsRef.current = next;
      setPendingAlign(null);
      lastCommittedSnapshotRef.current = {
        leftContent: leftContentRef.current,
        rightContent: rightContentRef.current,
        anchors: next,
      };
      scheduleLiveDiff(leftContentRef.current, rightContentRef.current, next, true);
    },
    [pendingAlign, pushHistory, scheduleLiveDiff],
  );

  const handleLeftAlignClick = useCallback(
    (lineNumber: number) => handleAlignClick("left", lineNumber),
    [handleAlignClick],
  );

  const handleRightAlignClick = useCallback(
    (lineNumber: number) => handleAlignClick("right", lineNumber),
    [handleAlignClick],
  );

  const handleClearAlignments = useCallback(() => {
    if (anchorsRef.current.length === 0 && pendingAlign === null) return;
    pushHistory(leftContentRef.current, rightContentRef.current, anchorsRef.current);
    setAnchors([]);
    anchorsRef.current = [];
    setPendingAlign(null);
    lastCommittedSnapshotRef.current = {
      leftContent: leftContentRef.current,
      rightContent: rightContentRef.current,
      anchors: [],
    };
    scheduleLiveDiff(leftContentRef.current, rightContentRef.current, [], true);
  }, [pendingAlign, pushHistory, scheduleLiveDiff]);

  const handleClearScratchpad = useCallback(() => {
    pushHistory(leftContentRef.current, rightContentRef.current, anchorsRef.current);
    setLeftPath("");
    setRightPath("");
    setLoadedLeftPath("");
    setLoadedRightPath("");
    setLeftTextContent("");
    setRightTextContent("");
    leftContentRef.current = "";
    rightContentRef.current = "";
    setAnchors([]);
    anchorsRef.current = [];
    setPendingAlign(null);
    setResult(null);
    setIsLeftDirty(false);
    setIsRightDirty(false);
    setActiveHunkIndex(0);
    setError(null);
    lastCommittedSnapshotRef.current = {
      leftContent: "",
      rightContent: "",
      anchors: [],
    };
  }, [pushHistory]);

  const handleCopyHunk = useCallback(
    async (hunkId: number, direction: "leftToRight" | "rightToLeft") => {
      try {
        const curL = leftContentRef.current;
        const curR = rightContentRef.current;
        const curA = anchorsRef.current;
        pushHistory(curL, curR, curA);
        const [newL, newR] = await copyTextHunk(curL, curR, hunkId, direction, {
          ignoreWhitespace,
          ignoreLineEndings,
          ignoreCase,
          anchors: curA,
          preserveTrailingEmptyLine: true,
        });
        setLeftTextContent(newL);
        setRightTextContent(newR);
        leftContentRef.current = newL;
        rightContentRef.current = newR;
        if (direction === "leftToRight") setIsRightDirty(true);
        else setIsLeftDirty(true);
        lastCommittedSnapshotRef.current = {
          leftContent: newL,
          rightContent: newR,
          anchors: curA,
        };
        await runLiveDiff(newL, newR, curA);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Copy hunk failed: ${msg}`);
        console.error("Copy hunk failed:", err);
      }
    },
    [ignoreWhitespace, ignoreLineEndings, ignoreCase, pushHistory, runLiveDiff],
  );

  const handleCopyHunkFromLeft = useCallback(
    (hunkId: number) => void handleCopyHunk(hunkId, "leftToRight"),
    [handleCopyHunk],
  );

  const handleCopyHunkFromRight = useCallback(
    (hunkId: number) => void handleCopyHunk(hunkId, "rightToLeft"),
    [handleCopyHunk],
  );

  async function handleSave(side: PaneSide) {
    const isLeft = side === "left";
    const currentPath = (isLeft ? leftPath : rightPath).trim();
    const content = isLeft ? leftTextContent : rightTextContent;
    const lineEnding = isLeft
      ? result?.leftProfile?.lineEnding || "lf"
      : result?.rightProfile?.lineEnding || "lf";

    try {
      let targetPath = currentPath;
      if (!targetPath) {
        const picked = await pickSavePath(
          isLeft ? "Save Left File As" : "Save Right File As",
          isLeft ? "left.txt" : "right.txt",
        );
        if (!picked) {
          if (!isTauriRuntime()) {
            const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = isLeft ? "left.txt" : "right.txt";
            a.click();
            URL.revokeObjectURL(url);
            if (isLeft) setIsLeftDirty(false);
            else setIsRightDirty(false);
          }
          return;
        }
        targetPath = picked;
        if (isLeft) {
          setLeftPath(picked);
          setLoadedLeftPath(picked);
        } else {
          setRightPath(picked);
          setLoadedRightPath(picked);
        }
      }

      await saveTextFile(targetPath, content, lineEnding);
      if (isLeft) setIsLeftDirty(false);
      else setIsRightDirty(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Save ${side} file failed: ${msg}`);
      console.error(`Save ${side} file failed:`, err);
    }
  }

  const diffHunks = useMemo(
    () => (result?.hunks ?? []).filter((h) => h.kind !== "equal"),
    [result],
  );
  const totalDiffHunks = diffHunks.length;
  const clampedActiveHunkIndex =
    totalDiffHunks === 0 ? 0 : Math.min(activeHunkIndex, totalDiffHunks - 1);

  const leftLayout = useMemo(
    () => (result ? computeSideDiffLayout(result.rows, result.hunks, "left") : null),
    [result],
  );
  const rightLayout = useMemo(
    () => (result ? computeSideDiffLayout(result.rows, result.hunks, "right") : null),
    [result],
  );

  function scrollToDiffHunk(index: number) {
    const hunk = diffHunks[index];
    if (!hunk || !result) return;
    let leftLine: number | null = null;
    let rightLine: number | null = null;
    for (let r = hunk.startRow; r <= hunk.endRow && r < result.rows.length; r++) {
      if (leftLine === null && result.rows[r].leftLineNumber !== null) {
        leftLine = result.rows[r].leftLineNumber;
      }
      if (rightLine === null && result.rows[r].rightLineNumber !== null) {
        rightLine = result.rows[r].rightLineNumber;
      }
    }
    if (leftLine !== null) leftPaneRef.current?.scrollToLine(leftLine);
    if (rightLine !== null) rightPaneRef.current?.scrollToLine(rightLine);
  }

  function handlePrevHunk() {
    if (totalDiffHunks === 0) return;
    const nextIdx = (clampedActiveHunkIndex - 1 + totalDiffHunks) % totalDiffHunks;
    setActiveHunkIndex(nextIdx);
    scrollToDiffHunk(nextIdx);
  }

  function handleNextHunk() {
    if (totalDiffHunks === 0) return;
    const nextIdx = (clampedActiveHunkIndex + 1) % totalDiffHunks;
    setActiveHunkIndex(nextIdx);
    scrollToDiffHunk(nextIdx);
  }

  const handleLeftScroll = useCallback((scrollTop: number) => {
    rightPaneRef.current?.setScrollTop(scrollTop);
  }, []);

  const handleRightScroll = useCallback((scrollTop: number) => {
    leftPaneRef.current?.setScrollTop(scrollTop);
  }, []);

  const activeHunk = totalDiffHunks > 0 ? diffHunks[clampedActiveHunkIndex] : null;
  const leftLineCount = leftTextContent.length === 0 ? 0 : leftTextContent.split(/\r\n|\r|\n/).length;
  const rightLineCount = rightTextContent.length === 0 ? 0 : rightTextContent.split(/\r\n|\r|\n/).length;

  return (
    <div className="mx-auto flex h-full w-full max-w-[1600px] flex-col p-4 space-y-3">
      {/* Top Header & Controls */}
      <div
        className={`flex flex-col gap-3 rounded-xl border p-4 shadow-lg ${
          isLight
            ? "border-slate-200 bg-white/95 text-slate-900"
            : "border-slate-800 bg-slate-900/80 text-slate-100"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FileCode2 className="h-6 w-6 text-sky-400" />
            <div>
              <h1 className="text-lg font-semibold">Side-by-Side Text Compare</h1>
              <p className={`text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                Live editable panes with on-the-fly diffing, fileless scratchpad paste, and manual alignment pins.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {result && (
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-mono ${
                  result.changedHunks === 0
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                    : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                }`}
              >
                {result.changedHunks === 0
                  ? `Identical (${result.equalLines} lines)`
                  : `${result.changedHunks} diff hunk${result.changedHunks === 1 ? "" : "s"}`}
              </span>
            )}
            <span
              className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                isTauriRuntime()
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
              }`}
            >
              {isTauriRuntime() ? "Tauri IPC Active" : "Browser Preview"}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center justify-between rounded-xl border border-rose-300 bg-rose-100 px-4 py-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200 shadow-sm">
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
            <label
              className={`mb-1 block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              Left File Path (optional — or paste below)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={leftPath}
                placeholder="Path to left file..."
                onChange={(e) => setLeftPath(e.target.value)}
                className={`w-full rounded-lg border px-3 py-1.5 text-xs focus:border-sky-500 focus:outline-none ${
                  isLight
                    ? "border-slate-300 bg-slate-50 text-slate-900"
                    : "border-slate-700 bg-slate-950 text-slate-100"
                }`}
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Left File");
                  if (p) setLeftPath(p);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isLight
                    ? "border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200"
                    : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
              >
                Browse
              </button>
            </div>
          </div>
          <div className="md:col-span-5">
            <label
              className={`mb-1 block text-xs font-medium ${
                isLight ? "text-slate-700" : "text-slate-300"
              }`}
            >
              Right File Path (optional — or paste below)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={rightPath}
                placeholder="Path to right file..."
                onChange={(e) => setRightPath(e.target.value)}
                className={`w-full rounded-lg border px-3 py-1.5 text-xs focus:border-sky-500 focus:outline-none ${
                  isLight
                    ? "border-slate-300 bg-slate-50 text-slate-900"
                    : "border-slate-700 bg-slate-950 text-slate-100"
                }`}
              />
              <button
                type="button"
                onClick={async () => {
                  const p = await pickPath("file", "Select Right File");
                  if (p) setRightPath(p);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isLight
                    ? "border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200"
                    : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                }`}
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
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition"
            >
              {isLoading ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              Compare
            </button>
            <button
              type="button"
              onClick={handleClearScratchpad}
              title="Clear both panes to start a new scratchpad comparison"
              className={`inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isLight
                  ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Options Toolbar, Hunk Navigation, Alignments & Save */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ignoreWhitespace}
                onChange={(e) => setIgnoreWhitespace(e.target.checked)}
                className="rounded border-slate-700 text-sky-600 focus:ring-0"
              />
              Ignore Whitespace
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ignoreLineEndings}
                onChange={(e) => setIgnoreLineEndings(e.target.checked)}
                className="rounded border-slate-700 text-sky-600 focus:ring-0"
              />
              Ignore EOL
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={ignoreCase}
                onChange={(e) => setIgnoreCase(e.target.checked)}
                className="rounded border-slate-700 text-sky-600 focus:ring-0"
              />
              Ignore Case
            </label>

            {/* Alignment Anchor Status */}
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                  anchors.length > 0
                    ? "border-sky-500/40 bg-sky-500/15 text-sky-400"
                    : isLight
                    ? "border-slate-200 bg-slate-100 text-slate-500"
                    : "border-slate-800 bg-slate-950 text-slate-400"
                }`}
                title="Click ○ in any line gutter to manually align a Left line with a Right line"
              >
                <Pin className="h-3 w-3" />
                Anchors: {anchors.length}
              </span>
              {(anchors.length > 0 || pendingAlign !== null) && (
                <button
                  type="button"
                  onClick={handleClearAlignments}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-400 hover:bg-sky-500/20 transition"
                >
                  <PinOff className="h-3 w-3" />
                  Clear Alignments
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Hunk Navigation & Active Hunk Copy */}
            <div
              className={`flex items-center gap-1 rounded-lg border px-2 py-1 ${
                isLight
                  ? "border-slate-200 bg-slate-50"
                  : "border-slate-800 bg-slate-950"
              }`}
            >
              <span className="font-mono text-slate-400 px-1">
                Hunk: {totalDiffHunks > 0 ? `${clampedActiveHunkIndex + 1} / ${totalDiffHunks}` : "0 / 0"}
              </span>
              <button
                type="button"
                disabled={totalDiffHunks === 0}
                onClick={handlePrevHunk}
                className="rounded p-1 hover:bg-slate-800/40 disabled:opacity-40"
                title="Previous Diff Hunk"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={totalDiffHunks === 0}
                onClick={handleNextHunk}
                className="rounded p-1 hover:bg-slate-800/40 disabled:opacity-40"
                title="Next Diff Hunk"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!activeHunk}
                onClick={() => activeHunk && void handleCopyHunk(activeHunk.id, "leftToRight")}
                className="rounded p-1 text-sky-400 hover:bg-slate-800/40 disabled:opacity-40"
                title="Copy Active Hunk Left → Right"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!activeHunk}
                onClick={() => activeHunk && void handleCopyHunk(activeHunk.id, "rightToLeft")}
                className="rounded p-1 text-sky-400 hover:bg-slate-800/40 disabled:opacity-40"
                title="Copy Active Hunk Right ← Left"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Undo / Redo & Save Buttons */}
            <button
              type="button"
              disabled={past.length === 0}
              onClick={handleUndo}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium disabled:opacity-40 transition ${
                isLight
                  ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Undo Snapshot (Ctrl+Z)"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              disabled={future.length === 0}
              onClick={handleRedo}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium disabled:opacity-40 transition ${
                isLight
                  ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
              title="Redo Snapshot (Ctrl+Y)"
            >
              <Redo2 className="h-3.5 w-3.5" />
              Redo
            </button>

            <button
              type="button"
              onClick={() => void handleSave("left")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500 transition shadow"
              title={leftPath.trim() ? `Save to ${leftPath}` : "Save Left Scratchpad As..."}
            >
              <Save className="h-3.5 w-3.5" />
              {leftPath.trim() ? "Save Left" : "Save Left As"}
              {isLeftDirty && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[9px] text-slate-950 font-bold">
                  ●
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleSave("right")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500 transition shadow"
              title={rightPath.trim() ? `Save to ${rightPath}` : "Save Right Scratchpad As..."}
            >
              <Save className="h-3.5 w-3.5" />
              {rightPath.trim() ? "Save Right" : "Save Right As"}
              {isRightDirty && (
                <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-[9px] text-slate-950 font-bold">
                  ●
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Pending Alignment Instruction Banner */}
        {pendingAlign !== null && (
          <div
            role="status"
            className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-300"
          >
            <div className="flex items-center gap-2">
              <Pin className="h-4 w-4 text-amber-400" />
              <span>
                <strong>Aligning {pendingAlign.side === "left" ? "Left" : "Right"} line {pendingAlign.line}</strong>{" "}
                — click any line (or gutter pin) in the{" "}
                <strong>{pendingAlign.side === "left" ? "Right" : "Left"}</strong> pane to pin alignment, or press{" "}
                <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
                  Esc
                </kbd>{" "}
                to cancel.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingAlign(null)}
              className="rounded border border-amber-400/40 px-2 py-0.5 text-[11px] hover:bg-amber-500/20"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Always-Mounted Dual Live CodeMirror 6 Panes */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Left Editor Pane */}
        <div
          className={`flex flex-col min-h-0 overflow-hidden rounded-xl border shadow-inner ${
            isLight
              ? "border-slate-300 bg-white"
              : "border-slate-800 bg-slate-950"
          }`}
        >
          <div
            className={`flex items-center justify-between border-b px-3 py-1.5 text-xs ${
              isLight
                ? "border-slate-200 bg-slate-100 text-slate-700"
                : "border-slate-800 bg-slate-900 text-slate-300"
            }`}
          >
            <span className="truncate font-semibold">
              Left: {loadedLeftPath || leftPath.trim() || "Untitled (Scratchpad)"}
              {isLeftDirty ? " *" : ""}
            </span>
            <span className="font-mono text-[11px] text-slate-400 shrink-0 ml-2">
              {leftLineCount} lines · {(result?.leftProfile?.lineEnding ?? "lf").toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-h-0">
            <DiffCodeMirrorPane
              ref={leftPaneRef}
              side="left"
              value={leftTextContent}
              layout={leftLayout}
              filePath={loadedLeftPath || leftPath}
              isLight={isLight}
              placeholderText="Paste or type Left text here, or load a file above..."
              pendingAlignLine={pendingAlign?.side === "left" ? pendingAlign.line : null}
              isAlignTargetMode={pendingAlign?.side === "right"}
              onDocChange={handleLeftDocChange}
              onAlignClick={handleLeftAlignClick}
              onCopyHunk={handleCopyHunkFromLeft}
              onScrollTopChange={handleLeftScroll}
            />
          </div>
        </div>

        {/* Right Editor Pane */}
        <div
          className={`flex flex-col min-h-0 overflow-hidden rounded-xl border shadow-inner ${
            isLight
              ? "border-slate-300 bg-white"
              : "border-slate-800 bg-slate-950"
          }`}
        >
          <div
            className={`flex items-center justify-between border-b px-3 py-1.5 text-xs ${
              isLight
                ? "border-slate-200 bg-slate-100 text-slate-700"
                : "border-slate-800 bg-slate-900 text-slate-300"
            }`}
          >
            <span className="truncate font-semibold">
              Right: {loadedRightPath || rightPath.trim() || "Untitled (Scratchpad)"}
              {isRightDirty ? " *" : ""}
            </span>
            <span className="font-mono text-[11px] text-slate-400 shrink-0 ml-2">
              {rightLineCount} lines · {(result?.rightProfile?.lineEnding ?? "lf").toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-h-0">
            <DiffCodeMirrorPane
              ref={rightPaneRef}
              side="right"
              value={rightTextContent}
              layout={rightLayout}
              filePath={loadedRightPath || rightPath}
              isLight={isLight}
              placeholderText="Paste or type Right text here, or load a file above..."
              pendingAlignLine={pendingAlign?.side === "right" ? pendingAlign.line : null}
              isAlignTargetMode={pendingAlign?.side === "left"}
              onDocChange={handleRightDocChange}
              onAlignClick={handleRightAlignClick}
              onCopyHunk={handleCopyHunkFromRight}
              onScrollTopChange={handleRightScroll}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default TextCompareView;
