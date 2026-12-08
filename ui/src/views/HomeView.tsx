import { useEffect, useState } from "react";
import {
  Binary,
  Bookmark,
  Command,
  Cpu,
  FileCode2,
  FolderGit2,
  GitMerge,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import {
  type AppInfo,
  type ByteInspection,
  type Endianness,
  type PingResponse,
  type SessionKind,
  type SniffResponse,
  getAppInfo,
  inspectSampleBytes,
  isTauriRuntime,
  pingEngine,
  sniffSample,
} from "@/api/tauri";
import { useWorkspaceStore } from "@/store/workspaceStore";

const SESSION_CARDS: {
  kind: SessionKind;
  title: string;
  milestone: string;
  description: string;
  icon: typeof FolderGit2;
}[] = [
  {
    kind: "folder",
    title: "Folder Compare",
    milestone: "Milestone 1",
    description:
      "Compare directory trees using metadata, CRC32/BLAKE3 hashes, or byte-by-byte binary checks with safe sync.",
    icon: FolderGit2,
  },
  {
    kind: "text",
    title: "Text Compare",
    milestone: "Milestone 2",
    description:
      "Side-by-side diff with syntax highlighting, inline character diffs, hunk merge arrows, and live editing.",
    icon: FileCode2,
  },
  {
    kind: "binary",
    title: "Hex / Binary Compare",
    milestone: "Milestone 3",
    description:
      "Windowed side-by-side hex + ASCII comparison for large binary files with endianness byte inspector.",
    icon: Binary,
  },
  {
    kind: "merge",
    title: "3-Way Merge",
    milestone: "Milestone 4",
    description:
      "Resolve Base / Left / Right conflicts into a unified output pane and integrate with git mergetool.",
    icon: GitMerge,
  },
];

export function HomeView() {
  const openTab = useWorkspaceStore((s) => s.openTab);
  const savedSessions = useWorkspaceStore((s) => s.savedSessions);
  const saveBookmark = useWorkspaceStore((s) => s.saveBookmark);
  const removeBookmark = useWorkspaceStore((s) => s.removeBookmark);

  const [info, setInfo] = useState<AppInfo | null>(null);
  const [pingName, setPingName] = useState("CompareApp");
  const [pingResult, setPingResult] = useState<PingResponse | null>(null);
  const [sniffResult, setSniffResult] = useState<SniffResponse | null>(null);
  const [endianness, setEndianness] = useState<Endianness>("little");
  const [inspection, setInspection] = useState<ByteInspection | null>(null);

  // Bookmark form state
  const [bmName, setBmName] = useState("");
  const [bmKind, setBmKind] = useState<SessionKind>("text");
  const [bmLeft, setBmLeft] = useState("");
  const [bmRight, setBmRight] = useState("");

  useEffect(() => {
    void getAppInfo().then(setInfo);
  }, []);

  async function handlePing() {
    const response = await pingEngine(pingName);
    setPingResult(response);
  }

  async function handleSniffPreset(preset: "text" | "png") {
    const sample =
      preset === "text"
        ? Array.from(new TextEncoder().encode("fn main() {\r\n    println!(\"Hi\");\r\n}\r\n"))
        : [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
    setSniffResult(await sniffSample(sample));
  }

  async function handleInspect(nextEndian: Endianness) {
    setEndianness(nextEndian);
    setInspection(await inspectSampleBytes([0x01, 0x02, 0x03, 0x04], nextEndian));
  }

  function handleAddBookmark(e: React.FormEvent) {
    e.preventDefault();
    if (!bmName.trim()) return;
    saveBookmark({
      name: bmName.trim(),
      kind: bmKind,
      leftPath: bmLeft.trim(),
      rightPath: bmRight.trim(),
    });
    setBmName("");
    setBmLeft("");
    setBmRight("");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-8 text-slate-900 dark:text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            CompareApp
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Milestone 5 — UI Themes, Saved Bookmarks, Keyboard Shortcuts &amp; Typed IPC
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 shadow-sm">
          <Cpu className="h-4 w-4 text-sky-500 dark:text-sky-400" />
          <span>
            {info
              ? `${info.name} v${info.version} (${info.platform}/${info.arch})`
              : "Connecting to Rust engine..."}
          </span>
          <span
            className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isTauriRuntime()
                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
            }`}
          >
            {isTauriRuntime() ? "TAURI IPC" : "BROWSER PREVIEW"}
          </span>
        </div>
      </header>

      {/* Keyboard Shortcuts Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 shadow-sm">
        <div className="flex items-center gap-2 font-medium text-sky-600 dark:text-sky-400">
          <Command className="h-4 w-4" />
          <span>Keyboard Shortcuts:</span>
        </div>
        <div className="flex flex-wrap gap-2 text-slate-600 dark:text-slate-400">
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            Ctrl+1
          </span>{" "}
          Folder
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            Ctrl+2
          </span>{" "}
          Text
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            Ctrl+3
          </span>{" "}
          Hex
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            Ctrl+4
          </span>{" "}
          Merge
          <span className="text-slate-400 dark:text-slate-600">·</span>
          <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
            Ctrl+W
          </span>{" "}
          Close Tab
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          New Comparison Session
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {SESSION_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.kind}
                type="button"
                onClick={() => openTab(card.kind, card.title)}
                className="group flex flex-col items-start rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/70 p-5 text-left transition hover:border-sky-500/60 hover:bg-slate-50 dark:hover:bg-slate-900 shadow-sm"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-5 w-5 text-sky-500 dark:text-sky-400" />
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {card.title}
                    </span>
                  </div>
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                    {card.milestone}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {card.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Bookmarks Section */}
      <section className="rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/50 p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-sky-500 dark:text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Saved Bookmarks &amp; Sessions
            </h2>
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {savedSessions.length} saved
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Quickly launch or persist frequent comparison paths across app restarts.
        </p>

        {/* Add Bookmark Form */}
        <form onSubmit={handleAddBookmark} className="mt-4 grid gap-3 sm:grid-cols-5">
          <input
            type="text"
            placeholder="Bookmark Name"
            value={bmName}
            onChange={(e) => setBmName(e.target.value)}
            className="rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
            required
          />
          <select
            value={bmKind}
            onChange={(e) => setBmKind(e.target.value as SessionKind)}
            className="rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
          >
            <option value="folder">Folder Compare</option>
            <option value="text">Text Compare</option>
            <option value="binary">Hex / Binary</option>
            <option value="merge">3-Way Merge</option>
          </select>
          <input
            type="text"
            placeholder="Left Path"
            value={bmLeft}
            onChange={(e) => setBmLeft(e.target.value)}
            className="rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
          />
          <input
            type="text"
            placeholder="Right Path"
            value={bmRight}
            onChange={(e) => setBmRight(e.target.value)}
            className="rounded border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 shadow"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Bookmark
          </button>
        </form>

        {/* Bookmarks List */}
        {savedSessions.length === 0 ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
            No bookmarks saved yet. Add one above to quick-launch sessions!
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5">
            {savedSessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3 shadow-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-200">
                      {session.name}
                    </span>
                    <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-600 dark:text-sky-400 capitalize">
                      {session.kind}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    L: {session.leftPath || "(none)"} | R:{" "}
                    {session.rightPath || "(none)"}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openTab(session.kind, session.name, {
                        leftPath: session.leftPath,
                        rightPath: session.rightPath,
                      })
                    }
                    className="rounded bg-slate-200 dark:bg-slate-800 px-3 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700"
                  >
                    Launch
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBookmark(session.id)}
                    aria-label={`Delete bookmark ${session.name}`}
                    className="rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-500 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-indigo-200/80 bg-white/90 dark:border-slate-800 dark:bg-slate-900/50 p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Milestone 0 — Rust ↔ React IPC Playground
        </h2>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Exercise live Tauri commands wired to <code className="text-sky-600 dark:text-sky-300">comparepp-core</code> and{" "}
          <code className="text-sky-600 dark:text-sky-300">comparepp-binary</code>.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {/* 1. Ping Engine */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 shadow-sm">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-300">1. Ping &amp; AppState</h3>
            <div className="mt-2 flex gap-2">
              <input
                value={pingName}
                onChange={(e) => setPingName(e.target.value)}
                className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none shadow-sm"
                placeholder="Your name"
              />
              <button
                type="button"
                onClick={handlePing}
                className="inline-flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 shadow"
              >
                <Send className="h-3.5 w-3.5" />
                Ping
              </button>
            </div>
            {pingResult && (
              <p className="mt-2 font-mono text-[11px] text-emerald-600 dark:text-emerald-300">
                {pingResult.message} (IPC calls: {pingResult.callCount})
              </p>
            )}
          </div>

          {/* 2. Binary / Text Sniffer */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 shadow-sm">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-300">2. Content &amp; EOL Sniffer</h3>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => handleSniffPreset("text")}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 hover:border-sky-500 shadow-sm"
              >
                Test Rust CRLF
              </button>
              <button
                type="button"
                onClick={() => handleSniffPreset("png")}
                className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 hover:border-sky-500 shadow-sm"
              >
                Test PNG Header
              </button>
            </div>
            {sniffResult && (
              <p className="mt-2 font-mono text-[11px] text-sky-600 dark:text-sky-300">
                kind={sniffResult.contentKind} | eol={sniffResult.lineEnding} | {sniffResult.byteLength} B
              </p>
            )}
          </div>

          {/* 3. Byte Inspector */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 shadow-sm">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-300">
              3. Byte Inspector ([01 02 03 04])
            </h3>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => handleInspect("little")}
                className={`rounded border px-2.5 py-1.5 text-xs shadow-sm ${
                  endianness === "little" && inspection
                    ? "border-sky-500 bg-sky-500/20 text-sky-800 dark:text-sky-200 font-semibold"
                    : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-sky-500"
                }`}
              >
                Little Endian
              </button>
              <button
                type="button"
                onClick={() => handleInspect("big")}
                className={`rounded border px-2.5 py-1.5 text-xs shadow-sm ${
                  endianness === "big" && inspection
                    ? "border-sky-500 bg-sky-500/20 text-sky-800 dark:text-sky-200 font-semibold"
                    : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-sky-500"
                }`}
              >
                Big Endian
              </button>
            </div>
            {inspection && (
              <p className="mt-2 font-mono text-[11px] text-purple-600 dark:text-purple-300">
                u16={inspection.u16Val ?? "n/a"} | u32={inspection.u32Val ?? "n/a"}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
