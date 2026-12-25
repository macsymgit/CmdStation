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
import type { Settings } from "../../lib/types";
import { useSettings } from "../../store/settings";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function SettingsPage({ open, onOpenChange }: Props) {
  const { settings, load, save, loaded } = useSettings();
  const [draft, setDraft] = useState<Settings>(settings);

  useEffect(() => {
    if (!loaded) load();
  }, [loaded, load]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `open` is the re-run trigger (reset draft on every reopen, not just when settings changes), not a value read in the body.
  useEffect(() => {
    setDraft(settings);
  }, [settings, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Extra PATH</Label>
            <Input
              value={draft.env_path}
              onChange={(e) => setDraft({ ...draft, env_path: e.target.value })}
              placeholder="/opt/homebrew/bin"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Appended to the system PATH for all commands.
            </p>
          </div>
          <div className="space-y-1">
            <Label>Output line limit</Label>
            <Input
              type="number"
              value={draft.output_rows_limit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  output_rows_limit: parseInt(e.target.value, 10) || 100,
                })
              }
            />
          </div>
          <div className="space-y-1">
            <Label>Theme</Label>
            <select
              className="w-full h-8 rounded-lg border border-input bg-background text-foreground px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={draft.theme}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  theme: e.target.value as Settings["theme"],
                })
              }
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              await save(draft);
              onOpenChange(false);
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
