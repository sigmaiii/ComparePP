import { useEffect, useState } from "react";
import {
  Binary,
  Cpu,
  FileCode2,
  FolderGit2,
  GitMerge,
  Send,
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
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [pingName, setPingName] = useState("ComparePP");
  const [pingResult, setPingResult] = useState<PingResponse | null>(null);
  const [sniffResult, setSniffResult] = useState<SniffResponse | null>(null);
  const [endianness, setEndianness] = useState<Endianness>("little");
  const [inspection, setInspection] = useState<ByteInspection | null>(null);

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
    // Sample bytes: 0x01 0x02 0x03 0x04
    setInspection(await inspectSampleBytes([0x01, 0x02, 0x03, 0x04], nextEndian));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            ComparePP
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Milestone 0 Foundation — Rust Engine Workspace + Tauri v2 + React/Vite
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
          <Cpu className="h-4 w-4 text-sky-400" />
          <span>
            {info
              ? `${info.name} v${info.version} (${info.platform}/${info.arch})`
              : "Connecting to Rust engine..."}
          </span>
          <span
            className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isTauriRuntime()
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {isTauriRuntime() ? "TAURI IPC" : "BROWSER PREVIEW"}
          </span>
        </div>
      </header>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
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
                className="group flex flex-col items-start rounded-xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:border-sky-500/60 hover:bg-slate-900"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Icon className="h-5 w-5 text-sky-400" />
                    <span className="font-medium text-slate-100">
                      {card.title}
                    </span>
                  </div>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                    {card.milestone}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                  {card.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
        <h2 className="text-sm font-semibold text-slate-100">
          Milestone 0 — Rust ↔ React IPC Playground
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Exercise live Tauri commands wired to <code className="text-sky-300">comparepp-core</code> and{" "}
          <code className="text-sky-300">comparepp-binary</code>.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {/* 1. Ping Engine */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
            <h3 className="text-xs font-semibold text-slate-300">1. Ping &amp; AppState</h3>
            <div className="mt-2 flex gap-2">
              <input
                value={pingName}
                onChange={(e) => setPingName(e.target.value)}
                className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                placeholder="Your name"
              />
              <button
                type="button"
                onClick={handlePing}
                className="inline-flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
              >
                <Send className="h-3.5 w-3.5" />
                Ping
              </button>
            </div>
            {pingResult && (
              <p className="mt-2 font-mono text-[11px] text-emerald-300">
                {pingResult.message} (IPC calls: {pingResult.callCount})
              </p>
            )}
          </div>

          {/* 2. Binary / Text Sniffer */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
            <h3 className="text-xs font-semibold text-slate-300">2. Content &amp; EOL Sniffer</h3>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => handleSniffPreset("text")}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
              >
                Test Rust CRLF
              </button>
              <button
                type="button"
                onClick={() => handleSniffPreset("png")}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-sky-500"
              >
                Test PNG Header
              </button>
            </div>
            {sniffResult && (
              <p className="mt-2 font-mono text-[11px] text-sky-300">
                kind={sniffResult.contentKind} | eol={sniffResult.lineEnding} | {sniffResult.byteLength} B
              </p>
            )}
          </div>

          {/* 3. Byte Inspector */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
            <h3 className="text-xs font-semibold text-slate-300">
              3. Byte Inspector ([01 02 03 04])
            </h3>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => handleInspect("little")}
                className={`rounded border px-2.5 py-1.5 text-xs ${
                  endianness === "little" && inspection
                    ? "border-sky-500 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500"
                }`}
              >
                Little Endian
              </button>
              <button
                type="button"
                onClick={() => handleInspect("big")}
                className={`rounded border px-2.5 py-1.5 text-xs ${
                  endianness === "big" && inspection
                    ? "border-sky-500 bg-sky-500/20 text-sky-200"
                    : "border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500"
                }`}
              >
                Big Endian
              </button>
            </div>
            {inspection && (
              <p className="mt-2 font-mono text-[11px] text-purple-300">
                u16={inspection.u16Val ?? "n/a"} | u32={inspection.u32Val ?? "n/a"}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
