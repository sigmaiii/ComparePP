import { describe, expect, it, beforeEach } from "vitest";
import { compareFolders, diffTextFiles, diffTextStrings, getAppInfo, isTauriRuntime, pingEngine, planFolderSync, sniffSample, scanBinaryDiff, readBinaryPage, mergeTextStrings, resolveMergeConflict, loadPreferences, savePreferences, resyncBinarySample } from "./tauri";

describe("tauri IPC client wrapper", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
  });
  it("detects non-Tauri jsdom test runtime safely", () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it("returns fallback app info outside Tauri runtime", async () => {
    const info = await getAppInfo();
    expect(info.name).toContain("CompareApp");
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

  it("returns browser preview mock folder compare result", async () => {
    const res = await compareFolders("C:/left", "C:/right");
    expect(res.entries.length).toBeGreaterThan(0);
    expect(res.summary.identical).toBe(1);
    expect(res.leftRoot).toBe("C:/left");
  });

  it("plans folder sync correctly in browser preview mode", async () => {
    const res = await compareFolders("C:/left", "C:/right");
    const plan = await planFolderSync(res, "mirrorLeftToRight");
    expect(plan.preset).toBe("mirrorLeftToRight");
    expect(plan.actions.length).toBeGreaterThan(0);
  });

  it("diffs text files correctly in browser preview mode", async () => {
    const res = await diffTextFiles("C:/left.txt", "C:/right.txt");
    expect(res.rows.length).toBeGreaterThan(0);
    expect(res.leftEncoding).toBe("utf-8");
  });

  it("diffs text strings correctly in browser preview mode", async () => {
    const res = await diffTextStrings("line1\nline2", "line1\nline3");
    expect(res.equalLines).toBe(1);
    expect(res.changedHunks).toBe(1);
  });

  it("scans binary diff correctly in browser preview mode", async () => {
    const res = await scanBinaryDiff("C:/left.bin", "C:/right.bin");
    expect(res.leftLength).toBe(1024);
    expect(res.diffRanges.length).toBeGreaterThan(0);
  });

  it("reads binary page correctly in browser preview mode", async () => {
    const page = await readBinaryPage("C:/left.bin", "C:/right.bin", 0, 256);
    expect(page.offset).toBe(0);
    expect(page.leftBytes.length).toBe(256);
    expect(page.diffIndices.length).toBeGreaterThan(0);
  });

  it("merges text strings with conflicts in browser preview mode", async () => {
    const res = await mergeTextStrings("line1\nline2", "line1\nleft_change", "line1\nright_change");
    expect(res.conflictCount).toBe(1);
    expect(res.regions.length).toBe(2);
    expect(res.mergedText).toContain("<<<<<<< LOCAL");
  });

  it("resolves merge conflict correctly in browser preview mode", async () => {
    const res = await mergeTextStrings("line1\nline2", "line1\nleft_change", "line1\nright_change");
    const conflictRegion = res.regions.find((r) => r.resolution === "conflict");
    expect(conflictRegion).toBeDefined();
    const resolved = await resolveMergeConflict(res, conflictRegion!.id, "takeLeft");
    expect(resolved.conflictCount).toBe(0);
    expect(resolved.mergedText).toContain("left_change");
  });

  it("loads and saves user preferences correctly in browser preview mode", async () => {
    const prefs = {
      theme: "light" as const,
      savedSessions: [
        {
          id: "test-bm-1",
          name: "Test Bookmark",
          kind: "text" as const,
          leftPath: "/left.txt",
          rightPath: "/right.txt",
        },
      ],
      recentSessions: [],
    };
    await savePreferences(prefs);
    const loaded = await loadPreferences();
    expect(loaded.theme).toBe("light");
    expect(loaded.savedSessions.length).toBe(1);
    expect(loaded.savedSessions[0].name).toBe("Test Bookmark");
  });

  it("computes resync binary sample correctly in browser preview mode", async () => {
    const left = [0x01, 0x02, 0x03, 0x04];
    const right = [0x01, 0x02, 0x99, 0x04];
    const ops = await resyncBinarySample(left, right);
    expect(ops.length).toBeGreaterThan(0);
  });

  it("supports manual alignment anchors in browser preview diffTextStrings", async () => {
    const res = await diffTextStrings("one\ntwo\nthree", "zero\none\ntwo\nthree", {
      anchors: [{ leftLine: 1, rightLine: 2 }],
      preserveTrailingEmptyLine: true,
    });
    const anchorRow = res.rows.find((r) => r.isAnchor);
    expect(anchorRow).toBeDefined();
    expect(anchorRow?.leftLineNumber).toBe(1);
    expect(anchorRow?.rightLineNumber).toBe(2);
    expect(anchorRow?.kind).toBe("equal");
    expect(res.rows[0].kind).toBe("insert");
    expect(res.rows[0].rightText).toBe("zero");
  });
});
