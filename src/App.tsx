import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { FolderPlus, Info, Plus, Settings as SettingsIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "./components/ui/button";
import { AboutDialog } from "./features/about/AboutDialog";
import { CmdEditDialog } from "./features/cmd-edit/CmdEditDialog";
import { CmdList } from "./features/cmd-list/CmdList";
import { FolderNameDialog } from "./features/cmd-list/FolderNameDialog";
import { ConsoleOutput } from "./features/console/ConsoleOutput";
import { SettingsPage } from "./features/settings/SettingsPage";
import { api } from "./lib/tauri";
import { useBootstrap } from "./store/bootstrap";
import { useCmdStore } from "./store/cmds";
import { useSettings } from "./store/settings";

const SIDEBAR_DEFAULT = 320;
const SIDEBAR_KEY = "cmdstation.sidebarWidth";

export const clampSidebarWidth = (w: number) => Math.min(600, Math.max(180, w));

export default function App() {
  useBootstrap();
  const [editOpen, setEditOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const folders = useCmdStore((s) => s.folders);
  const setLayout = useCmdStore((s) => s.setLayout);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const cmds = useCmdStore((s) => s.cmds);
  const [sidebarWidth, setSidebarWidth] = useState(() =>
    clampSidebarWidth(
      Number(localStorage.getItem(SIDEBAR_KEY)) || SIDEBAR_DEFAULT,
    ),
  );
  const widthRef = useRef(sidebarWidth);

  const setWidth = useCallback((w: number) => {
    widthRef.current = clampSidebarWidth(w);
    setSidebarWidth(widthRef.current);
    localStorage.setItem(SIDEBAR_KEY, String(widthRef.current));
  }, []);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = widthRef.current;
    const onMove = (ev: PointerEvent) => setWidth(startW + ev.clientX - startX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const theme = useSettings((s) => s.settings.theme);

  // Dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      const update = () =>
        mq.matches ? root.classList.add("dark") : root.classList.remove("dark");
      update();
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
  }, [theme]);

  // Auto-updater check
  useEffect(() => {
    (async () => {
      try {
        const update = await check();
        if (update?.available) {
          if (confirm(`Update to ${update.version} available. Install now?`)) {
            await update.downloadAndInstall();
            await relaunch();
          }
        }
      } catch (e) {
        // Non-fatal: usually offline
        console.warn("Update check failed:", e);
      }
    })();
  }, []);

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <header className="flex items-center gap-1 px-2 py-1 border-b border-neutral-200 dark:border-neutral-800">
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setEditOpen(true)}
          aria-label="add"
        >
          <Plus className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setNewFolderOpen(true)}
          aria-label="new folder"
        >
          <FolderPlus className="size-4" />
        </Button>
        <div className="flex-1 text-sm font-medium">CmdStation</div>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setSettingsOpen(true)}
          aria-label="settings"
        >
          <SettingsIcon className="size-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setAboutOpen(true)}
          aria-label="about"
        >
          <Info className="size-4" />
        </Button>
      </header>

      <div className="flex-1 flex min-h-0">
        <aside
          className="flex flex-col shrink-0"
          style={{ width: sidebarWidth }}
        >
          <CmdList />
          <div className="px-3 py-1 text-xs text-neutral-500 border-t">
            {cmds.length} command{cmds.length === 1 ? "" : "s"}
          </div>
        </aside>
        <hr
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          onPointerDown={startDrag}
          onDoubleClick={() => setWidth(SIDEBAR_DEFAULT)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") setWidth(widthRef.current - 16);
            else if (e.key === "ArrowRight") setWidth(widthRef.current + 16);
            else return;
            e.preventDefault();
          }}
          className="w-1 h-auto self-stretch border-0 shrink-0 cursor-col-resize bg-neutral-200 dark:bg-neutral-800 hover:bg-blue-500 focus-visible:bg-blue-500 outline-none transition-colors"
        />
        <main className="flex-1 flex flex-col min-w-0">
          <ConsoleOutput />
        </main>
      </div>

      <CmdEditDialog open={editOpen} onOpenChange={setEditOpen} />
      <FolderNameDialog
        open={newFolderOpen}
        title="New folder"
        onOpenChange={setNewFolderOpen}
        onSubmit={async (name) =>
          setLayout(await api.setFolders([...folders, name]))
        }
      />
      <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
      <SettingsPage open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
