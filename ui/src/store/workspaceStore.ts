import { create } from "zustand";
import type { SessionKind } from "@/api/tauri";

export interface WorkspaceTab {
  id: string;
  kind: SessionKind | "home";
  title: string;
}

interface WorkspaceState {
  tabs: WorkspaceTab[];
  activeTabId: string;
  openTab: (kind: SessionKind, title: string) => void;
  setActiveTab: (id: string) => void;
  closeTab: (id: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  tabs: [{ id: "home", kind: "home", title: "Home" }],
  activeTabId: "home",

  openTab: (kind, title) =>
    set((state) => {
      const id = `${kind}-${Date.now()}`;
      return {
        tabs: [...state.tabs, { id, kind, title }],
        activeTabId: id,
      };
    }),

  setActiveTab: (id) => set({ activeTabId: id }),

  closeTab: (id) =>
    set((state) => {
      if (id === "home") return state;
      const nextTabs = state.tabs.filter((t) => t.id !== id);
      const nextActive =
        state.activeTabId === id
          ? (nextTabs[nextTabs.length - 1]?.id ?? "home")
          : state.activeTabId;
      return { tabs: nextTabs, activeTabId: nextActive };
    }),
}));
