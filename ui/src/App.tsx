import { X } from "lucide-react";
import { useWorkspaceStore } from "@/store/workspaceStore";
import { HomeView } from "@/views/HomeView";
import { FolderCompareView } from "@/views/FolderCompare/FolderCompareView";
import { TextCompareView } from "@/views/TextCompare/TextCompareView";
import { HexCompareView } from "@/views/HexCompare/HexCompareView";
import { MergeCompareView } from "@/views/MergeCompare/MergeCompareView";

export function App() {
  const { tabs, activeTabId, setActiveTab, closeTab } = useWorkspaceStore();
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top tab strip (Beyond Compare-style multi-session workspace) */}
      <nav className="flex items-center gap-1 border-b border-slate-800 bg-slate-900 px-2 pt-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              className={`flex items-center gap-2 rounded-t-md border-x border-t px-3 py-1.5 text-xs transition ${
                isActive
                  ? "border-slate-700 bg-slate-950 text-slate-100"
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
                  className="rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </nav>

      {/* Active tab content */}
      <main className="flex-1 overflow-auto">
        {activeTab.kind === "home" ? (
          <HomeView />
        ) : activeTab.kind === "folder" ? (
          <FolderCompareView />
        ) : activeTab.kind === "text" ? (
          <TextCompareView
            key={activeTab.id}
            initialLeftPath={activeTab.leftPath}
            initialRightPath={activeTab.rightPath}
          />
        ) : activeTab.kind === "binary" ? (
          <HexCompareView
            key={activeTab.id}
            initialLeftPath={activeTab.leftPath}
            initialRightPath={activeTab.rightPath}
          />
        ) : activeTab.kind === "merge" ? (
          <MergeCompareView
            key={activeTab.id}
            initialLeftPath={activeTab.leftPath}
            initialRightPath={activeTab.rightPath}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <h2 className="text-lg font-semibold text-slate-100">
              {activeTab.title}
            </h2>
            <p className="mt-2 max-w-md text-sm text-slate-400">
              Session tab scaffolding is active! This view will be implemented in its
              dedicated milestone while keeping your other open tabs preserved in Zustand.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
