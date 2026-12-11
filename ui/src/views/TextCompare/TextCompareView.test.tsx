import { describe, expect, it, afterEach, beforeAll } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TextCompareView } from "./TextCompareView";

beforeAll(() => {
  // jsdom does not implement Range.getClientRects used by CodeMirror 6 measurement.
  if (typeof Range !== "undefined" && !Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () => ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    }) as unknown as DOMRectList;
  }
  if (typeof Range !== "undefined" && !Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        top: 0,
        left: 0,
        bottom: 0,
        right: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
});

describe("TextCompareView (Milestone 7 live editors & alignment)", () => {
  afterEach(() => {
    cleanup();
  });

  it("mounts both live editable scratchpad panes immediately with no files loaded", () => {
    render(<TextCompareView />);
    expect(screen.getByTestId("cm-pane-left")).toBeTruthy();
    expect(screen.getByTestId("cm-pane-right")).toBeTruthy();
    expect(screen.getByText(/Left: Untitled \(Scratchpad\)/i)).toBeTruthy();
    expect(screen.getByText(/Right: Untitled \(Scratchpad\)/i)).toBeTruthy();
    expect(screen.getByText(/Save Left As/i)).toBeTruthy();
    expect(screen.getByText(/Save Right As/i)).toBeTruthy();
    expect(screen.getByText(/Anchors: 0/i)).toBeTruthy();
  });

  it("compares loaded files and displays hunk count and alignment controls", async () => {
    render(
      <TextCompareView
        initialLeftPath="C:/demo/left.rs"
        initialRightPath="C:/demo/right.rs"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Left: C:\/demo\/left\.rs/)).toBeTruthy();
      expect(screen.getByText(/Right: C:\/demo\/right\.rs/)).toBeTruthy();
      expect(screen.getByText(/Hunk: 1 \//)).toBeTruthy();
    });

    // Click Clear Scratchpad button to reset back to untitled mode
    const clearBtn = screen.getByTitle(/Clear both panes/i);
    fireEvent.click(clearBtn);

    expect(screen.getByText(/Left: Untitled \(Scratchpad\)/i)).toBeTruthy();
    expect(screen.getByText(/Hunk: 0 \/ 0/)).toBeTruthy();
  });

  it("pins and clears a manual alignment anchor across panes via gutter buttons", async () => {
    render(
      <TextCompareView
        initialLeftPath="C:/demo/left.rs"
        initialRightPath="C:/demo/right.rs"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Hunk: 1 \//)).toBeTruthy();
    });

    const leftPane = screen.getByTestId("cm-pane-left");
    const rightPane = screen.getByTestId("cm-pane-right");

    const leftAlignButtons = leftPane.querySelectorAll(".cm-diff-align-btn");
    const rightAlignButtons = rightPane.querySelectorAll(".cm-diff-align-btn");
    expect(leftAlignButtons.length).toBeGreaterThan(0);
    expect(rightAlignButtons.length).toBeGreaterThan(0);

    // Click Left line 1 align button -> enters pending alignment mode
    fireEvent.mouseDown(leftAlignButtons[0]);
    expect(screen.getByRole("status").textContent).toContain("Aligning Left line 1");

    // Click Right line 1 align button -> creates anchor (1, 1)
    fireEvent.mouseDown(rightAlignButtons[0]);
    await waitFor(() => {
      expect(screen.getByText(/Anchors: 1/i)).toBeTruthy();
    });

    // Click Clear Alignments -> back to Anchors: 0
    fireEvent.click(screen.getByText(/Clear Alignments/i));
    await waitFor(() => {
      expect(screen.getByText(/Anchors: 0/i)).toBeTruthy();
    });
  });
});
