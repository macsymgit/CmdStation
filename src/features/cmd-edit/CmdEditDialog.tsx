import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { api } from "../../lib/tauri";
import type { Cmd } from "../../lib/types";
import { useCmdStore } from "../../store/cmds";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Cmd | null;
}

const blank = (): Omit<Cmd, "id"> => ({
  name: "",
  cmd: "",
  cwd: "",
  url: "",
  sudo: false,
  finish_prompt: false,
  auto_restart: false,
  env: {},
  group: "",
});

export function CmdEditDialog({ open, onOpenChange, initial }: Props) {
  const upsert = useCmdStore((s) => s.upsertCmd);
  const groups = useCmdStore((s) => s.folders);
  const setFolders = useCmdStore((s) => s.setFolders);
  const [draft, setDraft] = useState<Omit<Cmd, "id">>(() => initial ?? blank());

  useEffect(() => {
    if (open) setDraft(initial ?? blank());
  }, [open, initial]);

  const submit = async () => {
    const cmd: Cmd = { ...draft, id: initial?.id ?? crypto.randomUUID() };
    const saved = await api.saveCmd(cmd);
    upsert(saved);
    onOpenChange(false);
    // Typing a new folder name creates that folder on the backend.
    setFolders(await api.listFolders());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Edit Command" : "Add Command"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="cmd-name">Name</Label>
            <Input
              id="cmd-name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="cmd-cmd">Command</Label>
            <Input
              id="cmd-cmd"
              value={draft.cmd}
              onChange={(e) => setDraft({ ...draft, cmd: e.target.value })}
              placeholder="npm run dev"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="cmd-group">Folder (optional)</Label>
            <Input
              id="cmd-group"
              list="cmd-group-options"
              value={draft.group ?? ""}
              onChange={(e) => setDraft({ ...draft, group: e.target.value })}
              placeholder="Pick or type a new folder"
            />
            <datalist id="cmd-group-options">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1">
            <Label htmlFor="cmd-cwd">Working directory (optional)</Label>
            <Input
              id="cmd-cwd"
              value={draft.cwd ?? ""}
              onChange={(e) => setDraft({ ...draft, cwd: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="cmd-url">Open URL (optional)</Label>
            <Input
              id="cmd-url"
              value={draft.url ?? ""}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              placeholder="http://localhost:3000"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.sudo}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  sudo: e.target.checked,
                  auto_restart: e.target.checked ? false : draft.auto_restart,
                })
              }
            />
            Run with sudo (macOS/Linux)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.finish_prompt}
              onChange={(e) =>
                setDraft({ ...draft, finish_prompt: e.target.checked })
              }
            />
            Notify when finished
          </label>
          <label
            className={`flex items-center gap-2 text-sm ${draft.sudo ? "opacity-50" : ""}`}
          >
            <input
              type="checkbox"
              checked={draft.auto_restart && !draft.sudo}
              disabled={draft.sudo}
              onChange={(e) =>
                setDraft({ ...draft, auto_restart: e.target.checked })
              }
            />
            Auto-restart on crash
          </label>
          {draft.sudo && (
            <p className="text-xs text-neutral-500 -mt-2">
              Not available for sudo commands — the password isn't kept around
              to restart with.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!draft.name || !draft.cmd}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
