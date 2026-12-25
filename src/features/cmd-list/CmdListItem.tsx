import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { openUrl } from "@tauri-apps/plugin-opener";
import { GripVertical, Pencil, Play, Square, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";
import type { Cmd, RunStatus } from "../../lib/types";

function portOf(url: string): string | null {
  const m = /:(\d+)/.exec(url);
  return m ? `:${m[1]}` : null;
}

interface Props {
  cmd: Cmd;
  status: RunStatus;
  selected: boolean;
  onSelect: () => void;
  onRun: () => void;
  onStop: () => void;
  onDelete: () => void;
  onEdit: () => void;
  /** Nested under a folder header. */
  indented?: boolean;
}

export function CmdListItem({
  cmd,
  status,
  selected,
  onSelect,
  onRun,
  onStop,
  onDelete,
  onEdit,
  indented,
}: Props) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: cmd.id });
  const url = cmd.url;

  return (
    // biome-ignore lint/a11y/useSemanticElements: can't be a real <button> — it contains the run/stop/edit/delete buttons and the drag handle, and nesting interactive elements inside a <button> is invalid HTML.
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`cmd-item-${cmd.id}`}
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        // Ignore keydowns bubbling up from nested controls (the run/stop/edit/
        // delete buttons) — only Enter/Space on the row itself should select it.
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`flex items-center gap-2 ${indented ? "pl-8 pr-3" : "px-3"} py-2 cursor-pointer border-b border-neutral-200 dark:border-neutral-800 ${
        selected ? "bg-neutral-100 dark:bg-neutral-900" : ""
      }`}
    >
      <GripVertical
        className="size-4 shrink-0 text-neutral-400 cursor-grab"
        {...attributes}
        {...listeners}
      />
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">{cmd.name}</div>
        <div className="text-xs text-neutral-500 truncate font-mono">
          {cmd.cmd}
        </div>
      </div>
      {url && (
        <button
          type="button"
          aria-label="open url"
          className="text-xs text-blue-500 hover:underline shrink-0"
          onClick={(e) => {
            e.stopPropagation();
            openUrl(url);
          }}
        >
          {portOf(url) ?? "open"}
        </button>
      )}
      <span
        data-testid={`status-${cmd.id}`}
        className={`size-2 rounded-full ${
          status === "running"
            ? "bg-green-500"
            : status === "starting"
              ? "bg-yellow-500"
              : "bg-neutral-400"
        }`}
      />
      {status === "stopped" ? (
        <Button
          size="icon"
          variant="ghost"
          onClick={(e) => {
            e.stopPropagation();
            onRun();
          }}
          aria-label="run"
        >
          <Play className="size-4" />
        </Button>
      ) : (
        <Button
          size="icon"
          variant="ghost"
          onClick={(e) => {
            e.stopPropagation();
            onStop();
          }}
          aria-label="stop"
        >
          <Square className="size-4" />
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
        aria-label="edit"
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        aria-label="delete"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
