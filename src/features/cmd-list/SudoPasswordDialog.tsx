import { useState } from "react";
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

interface Props {
  open: boolean;
  cmdName: string;
  onCancel: () => void;
  onConfirm: (password: string) => void;
}

export function SudoPasswordDialog({
  open,
  cmdName,
  onCancel,
  onConfirm,
}: Props) {
  const [pw, setPw] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sudo password for "{cmdName}"</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Password</Label>
          <Input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") onConfirm(pw);
            }}
          />
          <p className="text-xs text-neutral-500">
            Not stored; sent once to the running process.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(pw)} disabled={!pw}>
            Run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
