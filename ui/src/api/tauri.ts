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
      name: "ComparePP (Browser Preview)",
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
      message: `Hello, ${name || "ComparePP"}! (Browser preview mock — launch via Tauri for live Rust IPC.)`,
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
