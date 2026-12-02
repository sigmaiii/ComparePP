import { describe, expect, it } from "vitest";
import { getAppInfo, isTauriRuntime, pingEngine, sniffSample } from "./tauri";

describe("tauri IPC client wrapper", () => {
  it("detects non-Tauri jsdom test runtime safely", () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it("returns fallback app info outside Tauri runtime", async () => {
    const info = await getAppInfo();
    expect(info.name).toContain("ComparePP");
    expect(info.capabilities).toContain("binary-hex-diff");
  });

  it("returns fallback ping response with caller name", async () => {
    const res = await pingEngine("Rust Learner");
    expect(res.message).toContain("Rust Learner");
  });

  it("classifies NUL-containing samples as binary in preview mode", async () => {
    const res = await sniffSample([0x89, 0x50, 0x4e, 0x47, 0x00]);
    expect(res.contentKind).toBe("binary");
    expect(res.byteLength).toBe(5);
  });
});
