import { create } from "zustand";
import type { SessionKind, ThemeMode, SavedSession, UserPreferences } from "@/api/tauri";
import { savePreferences } from "@/api/tauri";

export interface WorkspaceTab {
  id: string;
  kind: SessionKind | "home";
  title: string;
  leftPath?: string;
  rightPath?: string;
}

interface WorkspaceState {
  tabs: WorkspaceTab[];
  activeTabId: string;
  theme: ThemeMode;
  savedSessions: SavedSession[];
  openTab: (
    kind: SessionKind | "home",
    title: string,
    paths?: { leftPath?: string; rightPath?: string },
  ) => void;
  setActiveTab: (id: string) => void;
  closeTab: (id: string) => void;
  toggleTheme: () => void;
  saveBookmark: (session: Omit<SavedSession, "id"> & { id?: string }) => void;
  removeBookmark: (id: string) => void;
  hydratePreferences: (prefs: UserPreferences) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  tabs: [{ id: "home", kind: "home", title: "Home" }],
  activeTabId: "home",
  theme: "dark",
  savedSessions: [],

  openTab: (kind, title, paths) =>
    set((state) => {
      const id = `${kind}-${Date.now()}`;
      return {
        tabs: [
          ...state.tabs,
          {
            id,
            kind,
            title,
            leftPath: paths?.leftPath,
            rightPath: paths?.rightPath,
          },
        ],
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

  toggleTheme: () =>
    set((state) => {
      const nextTheme: ThemeMode = state.theme === "dark" ? "light" : "dark";
      const nextPrefs: UserPreferences = {
        theme: nextTheme,
        savedSessions: state.savedSessions,
        recentSessions: [],
      };
      void savePreferences(nextPrefs);
      return { theme: nextTheme };
    }),

  saveBookmark: (sessionInput) =>
    set((state) => {
      const id = sessionInput.id || `session-${Date.now()}`;
      const newSession: SavedSession = {
        id,
        name: sessionInput.name || "Untitled Session",
        kind: sessionInput.kind,
        leftPath: sessionInput.leftPath || "",
        rightPath: sessionInput.rightPath || "",
        basePath: sessionInput.basePath,
      };
      const existingIdx = state.savedSessions.findIndex((s) => s.id === id);
      let nextSessions: SavedSession[];
      if (existingIdx >= 0) {
        nextSessions = [...state.savedSessions];
        nextSessions[existingIdx] = newSession;
      } else {
        nextSessions = [...state.savedSessions, newSession];
      }
      const nextPrefs: UserPreferences = {
        theme: state.theme,
        savedSessions: nextSessions,
        recentSessions: [],
      };
      void savePreferences(nextPrefs);
      return { savedSessions: nextSessions };
    }),

  removeBookmark: (id) =>
    set((state) => {
      const nextSessions = state.savedSessions.filter((s) => s.id !== id);
      const nextPrefs: UserPreferences = {
        theme: state.theme,
        savedSessions: nextSessions,
        recentSessions: [],
      };
      void savePreferences(nextPrefs);
      return { savedSessions: nextSessions };
    }),

  hydratePreferences: (prefs) =>
    set({
      theme: prefs.theme ?? "dark",
      savedSessions: prefs.savedSessions ?? (prefs as any).saved_sessions ?? [],
    }),
}));
