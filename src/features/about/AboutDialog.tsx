import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function AboutDialog({ open, onOpenChange }: Props) {
  const [version, setVersion] = useState("");
  useEffect(() => {
    getVersion().then(setVersion);
  }, []);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>CmdStation</DialogTitle>
        </DialogHeader>
        <div className="overflow-y-auto flex-1 space-y-5 text-sm pr-1">
          <section className="space-y-1">
            <h3 className="font-semibold">Adding a command</h3>
            <ul className="space-y-1 text-neutral-600 dark:text-neutral-400 list-disc list-inside">
              <li>
                Click <strong>+</strong> in the header to open the Add Command
                dialog.
              </li>
              <li>
                Enter a <strong>Name</strong> and the <strong>Command</strong>{" "}
                to run (e.g.{" "}
                <code className="font-mono text-xs bg-neutral-100 dark:bg-neutral-800 px-1 rounded">
                  npm run dev
                </code>
                ).
              </li>
              <li>
                Optionally set a <strong>Working directory</strong> and an{" "}
                <strong>Open URL</strong> to launch in the browser when the
                command starts.
              </li>
              <li>
                Toggle <strong>Run with sudo</strong>,{" "}
                <strong>Notify when finished</strong>, or{" "}
                <strong>Auto-restart on crash</strong> as needed.
              </li>
            </ul>
          </section>

          <section className="space-y-1">
            <h3 className="font-semibold">Running &amp; stopping</h3>
            <ul className="space-y-1 text-neutral-600 dark:text-neutral-400 list-disc list-inside">
              <li>
                Click <strong>▶</strong> to run a command, <strong>■</strong> to
                stop it.
              </li>
              <li>
                Click a row to select it and view its output in the console
                panel.
              </li>
              <li>
                The status dot shows:{" "}
                <span className="text-neutral-400">●</span> stopped,{" "}
                <span className="text-yellow-500">●</span> starting,{" "}
                <span className="text-green-500">●</span> running.
              </li>
              <li>
                If a URL is configured, a port link appears on the row — click
                it to open the URL in the browser.
              </li>
            </ul>
          </section>

          <section className="space-y-1">
            <h3 className="font-semibold">Managing commands</h3>
            <ul className="space-y-1 text-neutral-600 dark:text-neutral-400 list-disc list-inside">
              <li>
                Click the <strong>pencil</strong> icon to edit a command.
              </li>
              <li>
                Click the <strong>trash</strong> icon to delete a command.
              </li>
              <li>
                Drag the <strong>grip handle</strong> on the left to reorder
                commands.
              </li>
            </ul>
          </section>

          <hr className="border-neutral-200 dark:border-neutral-800" />

          <div className="space-y-1 text-neutral-500">
            <p>Version {version}</p>
            <button
              type="button"
              className="text-blue-500 hover:underline text-left"
              onClick={() => openUrl("https://github.com/macsymgit/CmdStation")}
            >
              github.com/macsymgit/CmdStation
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
