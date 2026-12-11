import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
  Compartment,
  EditorState,
  StateEffect,
  StateField,
  type ChangeDesc,
  type Extension,
  type Range,
  type Text,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  GutterMarker,
  WidgetType,
  drawSelection,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  type DecorationSet,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import {
  HighlightStyle,
  defaultHighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { rust } from "@codemirror/lang-rust";
import { markdown } from "@codemirror/lang-markdown";
import type { PaneSide, SideDiffLayout } from "./anchorUtils";

const LINE_HEIGHT_PX = 20;

export interface DiffCodeMirrorPaneHandle {
  setScrollTop: (scrollTop: number) => void;
  scrollToLine: (lineNumber: number) => void;
  getLineCount: () => number;
  focus: () => void;
}

export interface DiffCodeMirrorPaneProps {
  side: PaneSide;
  value: string;
  layout: SideDiffLayout | null;
  filePath: string;
  isLight: boolean;
  placeholderText: string;
  pendingAlignLine: number | null;
  isAlignTargetMode: boolean;
  onDocChange: (
    newText: string,
    startDoc: Text,
    newDoc: Text,
    changes: ChangeDesc,
  ) => void;
  onAlignClick: (lineNumber: number) => void;
  onCopyHunk: (hunkId: number) => void;
  onScrollTopChange?: (scrollTop: number) => void;
}

interface DiffOverlayState {
  layout: SideDiffLayout | null;
  pendingAlignLine: number | null;
  isAlignTargetMode: boolean;
}

const setDiffOverlayEffect = StateEffect.define<DiffOverlayState>();

class SpacerWidget extends WidgetType {
  readonly count: number;

  constructor(count: number) {
    super();
    this.count = count;
  }

  eq(other: SpacerWidget): boolean {
    return this.count === other.count;
  }

  toDOM(): HTMLElement {
    const el = document.createElement("div");
    el.className = "cm-diff-spacer";
    el.style.height = `${this.count * LINE_HEIGHT_PX}px`;
    el.setAttribute("aria-hidden", "true");
    return el;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

class AlignPinMarker extends GutterMarker {
  readonly lineNumber: number;
  readonly isPinned: boolean;
  readonly isPending: boolean;
  readonly isTarget: boolean;
  readonly onClick: (line: number) => void;

  constructor(
    lineNumber: number,
    isPinned: boolean,
    isPending: boolean,
    isTarget: boolean,
    onClick: (line: number) => void,
  ) {
    super();
    this.lineNumber = lineNumber;
    this.isPinned = isPinned;
    this.isPending = isPending;
    this.isTarget = isTarget;
    this.onClick = onClick;
  }

  eq(other: AlignPinMarker): boolean {
    return (
      this.lineNumber === other.lineNumber &&
      this.isPinned === other.isPinned &&
      this.isPending === other.isPending &&
      this.isTarget === other.isTarget
    );
  }

  toDOM(): HTMLElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = [
      "cm-diff-align-btn",
      this.isPinned ? "is-pinned" : "",
      this.isPending ? "is-pending" : "",
    ]
      .filter(Boolean)
      .join(" ");
    btn.textContent = this.isPinned ? "●" : this.isPending ? "◎" : this.isTarget ? "⌖" : "○";
    btn.title = this.isPinned
      ? `Pinned alignment on line ${this.lineNumber} (click to unpin)`
      : this.isPending
      ? `Line ${this.lineNumber} selected for alignment (click to cancel)`
      : this.isTarget
      ? `Click to align with line ${this.lineNumber}`
      : `Align line ${this.lineNumber} with opposite pane`;
    btn.setAttribute("aria-label", btn.title);
    btn.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onClick(this.lineNumber);
    };
    return btn;
  }
}

class HunkActionMarker extends GutterMarker {
  readonly hunkId: number;
  readonly side: PaneSide;
  readonly onCopy: (hunkId: number) => void;

  constructor(hunkId: number, side: PaneSide, onCopy: (hunkId: number) => void) {
    super();
    this.hunkId = hunkId;
    this.side = side;
    this.onCopy = onCopy;
  }

  eq(other: HunkActionMarker): boolean {
    return this.hunkId === other.hunkId && this.side === other.side;
  }

  toDOM(): HTMLElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cm-diff-hunk-btn";
    btn.textContent = this.side === "left" ? "→" : "←";
    btn.title =
      this.side === "left"
        ? `Copy hunk #${this.hunkId + 1} Left → Right`
        : `Copy hunk #${this.hunkId + 1} Right ← Left`;
    btn.setAttribute("aria-label", btn.title);
    btn.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onCopy(this.hunkId);
    };
    return btn;
  }
}

function buildDiffDecorations(doc: Text, overlay: DiffOverlayState): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  const { layout, pendingAlignLine } = overlay;

  if (layout) {
    for (const spacer of layout.spacers) {
      if (spacer.count <= 0) continue;
      if (spacer.afterLine === 0) {
        ranges.push(
          Decoration.widget({
            widget: new SpacerWidget(spacer.count),
            block: true,
            side: -1,
          }).range(0),
        );
      } else if (spacer.afterLine >= 1 && spacer.afterLine <= doc.lines) {
        const anchorLine = doc.line(spacer.afterLine);
        ranges.push(
          Decoration.widget({
            widget: new SpacerWidget(spacer.count),
            block: true,
            side: 1,
          }).range(anchorLine.to),
        );
      }
    }
  }

  for (let lineNum = 1; lineNum <= doc.lines; lineNum++) {
    const line = doc.line(lineNum);
    const classes: string[] = [];

    if (layout) {
      const kind = layout.lineKinds.get(lineNum);
      if (kind === "replace") classes.push("cm-diff-line-replace");
      else if (kind === "insert") classes.push("cm-diff-line-insert");
      else if (kind === "delete") classes.push("cm-diff-line-delete");

      if (layout.anchorLines.has(lineNum)) {
        classes.push("cm-diff-line-anchor");
      }

      const spans = layout.inlineSpans.get(lineNum);
      if (spans) {
        for (const span of spans) {
          if (!span.changed) continue;
          const from = Math.max(line.from, Math.min(line.to, line.from + span.start));
          const to = Math.max(line.from, Math.min(line.to, line.from + span.end));
          if (to > from) {
            ranges.push(
              Decoration.mark({ class: "cm-diff-inline-changed" }).range(from, to),
            );
          }
        }
      }
    }

    if (pendingAlignLine === lineNum) {
      classes.push("cm-diff-line-pending-anchor");
    }

    if (classes.length > 0) {
      ranges.push(
        Decoration.line({ attributes: { class: classes.join(" ") } }).range(line.from),
      );
    }
  }

  return Decoration.set(ranges, true);
}

const overlayStateField = StateField.define<DiffOverlayState>({
  create: () => ({ layout: null, pendingAlignLine: null, isAlignTargetMode: false }),
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDiffOverlayEffect)) {
        return effect.value;
      }
    }
    return value;
  },
});

const diffDecorationsField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    let nextDeco = tr.docChanged ? deco.map(tr.changes) : deco;
    for (const effect of tr.effects) {
      if (effect.is(setDiffOverlayEffect)) {
        nextDeco = buildDiffDecorations(tr.state.doc, effect.value);
      }
    }
    return nextDeco;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: "#c084fc" },
  { tag: [tags.name, tags.deleted, tags.character, tags.macroName], color: "#e2e8f0" },
  { tag: [tags.function(tags.variableName), tags.labelName], color: "#38bdf8" },
  { tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)], color: "#fbbf24" },
  { tag: [tags.definition(tags.name), tags.separator], color: "#cbd5e1" },
  { tag: [tags.typeName, tags.className, tags.number, tags.changed], color: "#34d399" },
  { tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape], color: "#7dd3fc" },
  { tag: [tags.meta, tags.comment], color: "#64748b", fontStyle: "italic" },
  { tag: [tags.string, tags.inserted], color: "#86efac" },
  { tag: tags.bool, color: "#f472b6" },
]);

function buildThemeExtension(isLight: boolean): Extension {
  if (isLight) {
    return [
      EditorView.theme(
        {
          "&": {
            backgroundColor: "#ffffff",
            color: "#0f172a",
          },
          ".cm-content": {
            caretColor: "#0284c7",
          },
          ".cm-gutters": {
            backgroundColor: "#f1f5f9",
            color: "#64748b",
            borderRight: "1px solid #cbd5e1",
          },
          ".cm-activeLine": {
            backgroundColor: "rgba(148, 163, 184, 0.1)",
          },
          ".cm-activeLineGutter": {
            backgroundColor: "rgba(148, 163, 184, 0.18)",
          },
          ".cm-selectionBackground, ::selection": {
            backgroundColor: "rgba(14, 165, 233, 0.22) !important",
          },
        },
        { dark: false },
      ),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    ];
  }

  return [
    EditorView.theme(
      {
        "&": {
          backgroundColor: "#020617",
          color: "#e2e8f0",
        },
        ".cm-content": {
          caretColor: "#38bdf8",
        },
        ".cm-gutters": {
          backgroundColor: "#0f172a",
          color: "#64748b",
          borderRight: "1px solid #1e293b",
        },
        ".cm-activeLine": {
          backgroundColor: "rgba(148, 163, 184, 0.06)",
        },
        ".cm-activeLineGutter": {
          backgroundColor: "rgba(148, 163, 184, 0.12)",
        },
        ".cm-selectionBackground, ::selection": {
          backgroundColor: "rgba(56, 189, 248, 0.25) !important",
        },
      },
      { dark: true },
    ),
    syntaxHighlighting(darkHighlightStyle, { fallback: true }),
  ];
}

function languageForPath(filePath: string): Extension {
  const lower = filePath.trim().toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) {
    return javascript({ typescript: true, jsx: lower.endsWith(".tsx") });
  }
  if (
    lower.endsWith(".js") ||
    lower.endsWith(".jsx") ||
    lower.endsWith(".mjs") ||
    lower.endsWith(".cjs")
  ) {
    return javascript({ jsx: lower.endsWith(".jsx") });
  }
  if (lower.endsWith(".rs")) {
    return rust();
  }
  if (lower.endsWith(".json") || lower.endsWith(".jsonc")) {
    return json();
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return markdown();
  }
  return [];
}

export const DiffCodeMirrorPane = forwardRef<
  DiffCodeMirrorPaneHandle,
  DiffCodeMirrorPaneProps
>(function DiffCodeMirrorPane(
  {
    side,
    value,
    layout,
    filePath,
    isLight,
    placeholderText,
    pendingAlignLine,
    isAlignTargetMode,
    onDocChange,
    onAlignClick,
    onCopyHunk,
    onScrollTopChange,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const languageCompartmentRef = useRef(new Compartment());
  const isApplyingExternalRef = useRef(false);
  const isApplyingScrollRef = useRef(false);

  const callbacksRef = useRef({
    onDocChange,
    onAlignClick,
    onCopyHunk,
    onScrollTopChange,
  });
  callbacksRef.current = {
    onDocChange,
    onAlignClick,
    onCopyHunk,
    onScrollTopChange,
  };

  useImperativeHandle(
    ref,
    () => ({
      setScrollTop(scrollTop: number) {
        const view = viewRef.current;
        if (!view) return;
        if (Math.abs(view.scrollDOM.scrollTop - scrollTop) < 1) return;
        isApplyingScrollRef.current = true;
        view.scrollDOM.scrollTop = scrollTop;
        requestAnimationFrame(() => {
          isApplyingScrollRef.current = false;
        });
      },
      scrollToLine(lineNumber: number) {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(view.state.doc.lines, lineNumber));
        const line = view.state.doc.line(clamped);
        view.dispatch({
          effects: EditorView.scrollIntoView(line.from, { y: "center" }),
        });
      },
      getLineCount() {
        return viewRef.current?.state.doc.lines ?? 1;
      },
      focus() {
        viewRef.current?.focus();
      },
    }),
    [],
  );

  // Mount CodeMirror 6 once per pane.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const alignGutter = gutter({
      class: "cm-diff-align-gutter",
      lineMarker(view, lineBlock) {
        const overlay = view.state.field(overlayStateField);
        const lineNumber = view.state.doc.lineAt(lineBlock.from).number;
        const isPinned = overlay.layout?.anchorLines.has(lineNumber) ?? false;
        const isPending = overlay.pendingAlignLine === lineNumber;
        return new AlignPinMarker(
          lineNumber,
          isPinned,
          isPending,
          overlay.isAlignTargetMode,
          (ln) => callbacksRef.current.onAlignClick(ln),
        );
      },
      lineMarkerChange(update) {
        return (
          update.docChanged ||
          update.transactions.some((tr) =>
            tr.effects.some((e) => e.is(setDiffOverlayEffect)),
          )
        );
      },
    });

    const hunkGutter = gutter({
      class: "cm-diff-hunk-gutter",
      lineMarker(view, lineBlock) {
        const overlay = view.state.field(overlayStateField);
        const lineNumber = view.state.doc.lineAt(lineBlock.from).number;
        const marker = overlay.layout?.hunkLineMap.get(lineNumber);
        if (!marker) return null;
        return new HunkActionMarker(marker.hunkId, side, (hunkId) =>
          callbacksRef.current.onCopyHunk(hunkId),
        );
      },
      lineMarkerChange(update) {
        return (
          update.docChanged ||
          update.transactions.some((tr) =>
            tr.effects.some((e) => e.is(setDiffOverlayEffect)),
          )
        );
      },
    });

    const startState = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        alignGutter,
        hunkGutter,
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        highlightSelectionMatches(),
        placeholder(placeholderText),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        overlayStateField,
        diffDecorationsField,
        themeCompartmentRef.current.of(buildThemeExtension(isLight)),
        languageCompartmentRef.current.of(languageForPath(filePath)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isApplyingExternalRef.current) {
            callbacksRef.current.onDocChange(
              update.state.doc.toString(),
              update.startState.doc,
              update.state.doc,
              update.changes,
            );
          }
        }),
        EditorView.domEventHandlers({
          mousedown(event, view) {
            const overlay = view.state.field(overlayStateField);
            if (!overlay.isAlignTargetMode) return false;
            const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
            if (pos === null) return false;
            const lineNum = view.state.doc.lineAt(pos).number;
            event.preventDefault();
            callbacksRef.current.onAlignClick(lineNum);
            return true;
          },
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: container,
    });
    viewRef.current = view;

    const handleScroll = () => {
      if (isApplyingScrollRef.current) return;
      callbacksRef.current.onScrollTopChange?.(view.scrollDOM.scrollTop);
    };
    view.scrollDOM.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      view.scrollDOM.removeEventListener("scroll", handleScroll);
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side]);

  // Synchronize external value changes (file load, hunk copy, undo/redo) without losing cursor on typing.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    isApplyingExternalRef.current = true;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
    isApplyingExternalRef.current = false;
  }, [value]);

  // Update diff decorations, spacer widgets, and alignment gutter markers.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setDiffOverlayEffect.of({
        layout,
        pendingAlignLine,
        isAlignTargetMode,
      }),
    });
  }, [layout, pendingAlignLine, isAlignTargetMode]);

  // Reconfigure theme when Light/Dark mode toggles.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(buildThemeExtension(isLight)),
    });
  }, [isLight]);

  // Reconfigure syntax highlighting language when file path changes.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: languageCompartmentRef.current.reconfigure(languageForPath(filePath)),
    });
  }, [filePath]);

  return (
    <div
      ref={containerRef}
      data-testid={`cm-pane-${side}`}
      className={`cm-diff-host h-full w-full overflow-hidden ${
        isLight ? "cm-diff-light" : ""
      } ${isAlignTargetMode ? "cursor-crosshair ring-1 ring-inset ring-amber-400/70" : ""}`}
    />
  );
});

export default DiffCodeMirrorPane;
