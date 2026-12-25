import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  GripVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "../../components/ui/button";

/** Sortable ids for folder headers share the list with cmd ids. */
export const FOLDER_PREFIX = "folder:";

interface Props {
  name: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  onRename: () => void;
  onDelete: () => void;
}

export function FolderHeader({
  name,
  count,
  open,
  onToggle,
  onRename,
  onDelete,
}: Props) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: FOLDER_PREFIX + name });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`folder-${name}`}
      className="group flex items-center gap-1.5 pl-3 pr-1 text-xs font-semibold uppercase tracking-wide text-neutral-500 bg-neutral-50 dark:bg-neutral-900/50 border-b border-neutral-200 dark:border-neutral-800"
    >
      <GripVertical
        className="size-3.5 shrink-0 text-neutral-400 cursor-grab"
        {...attributes}
        {...listeners}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex flex-1 min-w-0 items-center gap-1.5 py-1.5 hover:text-neutral-800 dark:hover:text-neutral-200"
      >
        {open ? (
          <ChevronDown className="size-3.5 shrink-0" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" />
        )}
        <Folder className="size-3.5 shrink-0" />
        <span className="truncate">{name}</span>
        <span className="ml-auto font-normal">{count}</span>
      </button>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={onRename}
        aria-label={`rename folder ${name}`}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={onDelete}
        aria-label={`delete folder ${name}`}
      >
        <Trash2 className="size-3.5" />
      </Button>
    </div>
  );
}
