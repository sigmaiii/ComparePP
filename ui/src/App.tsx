import { useEffect } from "react";
import { Moon, Sun, X } from "lucide-react";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { loadPreferences } from "@/api/tauri";
import { HomeView } from "@/views/HomeView";
import { FolderCompareView } from "@/views/FolderCompare/FolderCompareView";
import { TextCompareView } from "@/views/TextCompare/TextCompareView";
import { HexCompareView } from "@/views/HexCompare/HexCompareView";
import { MergeCompareView } from "@/views/MergeCompare/MergeCompareView";

export function App() {
  const {
    tabs,
    activeTabId,
    setActiveTab,
    closeTab,
    openTab,
    theme,
    toggleTheme,
    hydratePreferences,
  } = useWorkspaceStore();
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    void loadPreferences().then((prefs) => {
      hydratePreferences(prefs);
    });
  }, [hydratePreferences]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme !== "light");
  }, [theme]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "1") {
          e.preventDefault();
          openTab("folder", "Folder Compare");
        } else if (e.key === "2") {
          e.preventDefault();
          openTab("text", "Text Compare");
        } else if (e.key === "3") {
          e.preventDefault();
          openTab("binary", "Hex / Binary Compare");
        } else if (e.key === "4") {
          e.preventDefault();
          openTab("merge", "3-Way Merge");
        } else if (e.key.toLowerCase() === "w") {
          e.preventDefault();
          if (activeTab.id !== "home") {
            closeTab(activeTab.id);
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openTab, closeTab, activeTab.id]);

  const isLight = theme === "light";

  return (
    <div
      className={`flex h-screen flex-col ${
        isLight ? "bg-sky-50 text-slate-900" : "bg-slate-950 text-slate-100"
      }`}
    >
      {/* Top tab strip (Beyond Compare-style multi-session workspace) */}
      <nav
        className={`flex items-center justify-between border-b px-2 pt-2 ${
          isLight ? "bg-indigo-50/80 border-slate-200" : "bg-slate-900 border-slate-800"
        }`}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            return (
              <div
                key={tab.id}
                className={`flex items-center gap-2 rounded-t-md border-x border-t px-3 py-1.5 text-xs transition ${
                  isActive
                    ? isLight
                      ? "border-slate-300 bg-white text-slate-900 font-semibold shadow-sm"
                      : "border-slate-700 bg-slate-950 text-slate-100"
                    : isLight
                    ? "border-transparent text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                    : "border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="font-medium"
                >
                  {tab.title}
                </button>
                {tab.id !== "home" && (
                  <button
                    type="button"
                    aria-label={`Close ${tab.title}`}
                    onClick={() => closeTab(tab.id)}
                    className={`rounded p-0.5 ${
                      isLight
                        ? "text-slate-400 hover:bg-slate-200 hover:text-slate-900"
                        : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                    }`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Theme Toggle Button */}
        <div className="flex items-center pb-2 pr-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Theme"
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition ${
              isLight
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 shadow-sm"
                : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800"
            }`}
          >
            {isLight ? (
              <Moon className="h-3.5 w-3.5 text-slate-600" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className="capitalize">{theme}</span>
          </button>
        </div>
      </nav>

      {/* Active tab content */}
      <main className="flex-1 overflow-auto">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              className={isActive ? "h-full overflow-auto flex flex-col" : "hidden"}
            >
              {tab.kind === "home" ? (
                <HomeView />
              ) : tab.kind === "folder" ? (
                <FolderCompareView />
              ) : tab.kind === "text" ? (
                <TextCompareView
                  key={tab.id}
                  initialLeftPath={tab.leftPath}
                  initialRightPath={tab.rightPath}
                />
              ) : tab.kind === "binary" ? (
                <HexCompareView
                  key={tab.id}
                  initialLeftPath={tab.leftPath}
                  initialRightPath={tab.rightPath}
                />
              ) : tab.kind === "merge" ? (
                <MergeCompareView
                  key={tab.id}
                  initialLeftPath={tab.leftPath}
                  initialRightPath={tab.rightPath}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {tab.title}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                    Session tab scaffolding is active! This view will be implemented in its
                    dedicated milestone while keeping your other open tabs preserved in Zustand.
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </main>
    </div>
  );
}

export default App;
