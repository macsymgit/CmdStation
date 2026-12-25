import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useState } from "react";
import { api } from "../../lib/tauri";
import type { Cmd } from "../../lib/types";
import { useCmdStore } from "../../store/cmds";
import { CmdEditDialog } from "../cmd-edit/CmdEditDialog";
import { CmdListItem } from "./CmdListItem";
import { FOLDER_PREFIX, FolderHeader } from "./FolderHeader";
import { FolderNameDialog } from "./FolderNameDialog";
import { SudoPasswordDialog } from "./SudoPasswordDialog";

const COLLAPSED_KEY = "cmdstation.collapsedGroups";

export interface CmdSection {
  group: string | null;
  cmds: Cmd[];
}

const groupOf = (c: Cmd) => c.group?.trim() || null;

/**
 * Ungrouped cmds first (only if any), then every folder in `folders` order —
 * empty ones included — then any folder a cmd uses that isn't listed yet.
 */
export function groupCmds(cmds: Cmd[], folders: string[] = []): CmdSection[] {
  const sections = new Map<string | null, Cmd[]>([[null, []]]);
  for (const f of folders) sections.set(f, []);
  for (const c of cmds) {
    const g = groupOf(c);
    sections.set(g, [...(sections.get(g) ?? []), c]);
  }
  return [...sections]
    .map(([group, cmds]) => ({ group, cmds }))
    .filter((s) => s.group !== null || s.cmds.length > 0);
}

export type DropPlan =
  | { folders: string[] }
  | { ids: string[]; regrouped: Cmd | null };

/**
 * What a drag of `activeId` onto `overId` does. Ids are cmd ids or
 * `FOLDER_PREFIX + name` for folder headers.
 * - Folder dragged: reorder folders (onto an ungrouped cmd = move to top).
 * - Cmd dragged onto a cmd: reorder, adopting that cmd's folder.
 * - Cmd dragged onto a folder header: becomes that folder's first cmd.
 * Cmd order is computed in displayed (grouped) order including collapsed
 * folders, so reorder_cmds still gets every id.
 */
export function planDrop(
  cmds: Cmd[],
  folders: string[],
  activeId: string,
  overId: string,
): DropPlan | null {
  const sections = groupCmds(cmds, folders);
  const isFolder = (id: string) => id.startsWith(FOLDER_PREFIX);
  const folderOf = (id: string): string | null => {
    if (isFolder(id)) return id.slice(FOLDER_PREFIX.length);
    const c = cmds.find((x) => x.id === id);
    return c ? groupOf(c) : null;
  };
  const target = folderOf(overId);

  if (isFolder(activeId)) {
    const order = sections.flatMap((s) => (s.group ? [s.group] : []));
    const from = order.indexOf(activeId.slice(FOLDER_PREFIX.length));
    const to = target === null ? 0 : order.indexOf(target);
    return from === to ? null : { folders: arrayMove(order, from, to) };
  }

  const ordered = sections.flatMap((s) => s.cmds);
  const moved = ordered.find((c) => c.id === activeId);
  if (!moved) return null;
  const regrouped =
    groupOf(moved) !== target ? { ...moved, group: target } : null;
  let ids = ordered.map((c) => c.id);
  if (isFolder(overId)) {
    ids = ids.filter((id) => id !== activeId);
    const first = ordered.find(
      (c) => c.id !== activeId && groupOf(c) === target,
    );
    ids.splice(first ? ids.indexOf(first.id) : ids.length, 0, activeId);
  } else {
    ids = arrayMove(ids, ids.indexOf(activeId), ids.indexOf(overId));
  }
  return { ids, regrouped };
}

export function CmdList() {
  const cmds = useCmdStore((s) => s.cmds);
  const folders = useCmdStore((s) => s.folders);
  const statuses = useCmdStore((s) => s.statuses);
  const selectedId = useCmdStore((s) => s.selectedId);
  const setSelected = useCmdStore((s) => s.setSelected);
  const removeCmd = useCmdStore((s) => s.removeCmd);
  const setStatus = useCmdStore((s) => s.setStatus);
  const reorder = useCmdStore((s) => s.reorder);
  const upsertCmd = useCmdStore((s) => s.upsertCmd);
  const setFolders = useCmdStore((s) => s.setFolders);
  const setLayout = useCmdStore((s) => s.setLayout);

  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]")),
  );
  const saveCollapsed = (next: Set<string>) => {
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
  };
  const toggleGroup = (g: string) => {
    const next = new Set(collapsed);
    if (!next.delete(g)) next.add(g);
    saveCollapsed(next);
  };
  const sections = groupCmds(cmds, folders);
  const isOpen = (s: CmdSection) => !s.group || !collapsed.has(s.group);
  const sortableIds = sections.flatMap((s) => [
    ...(s.group ? [FOLDER_PREFIX + s.group] : []),
    ...(isOpen(s) ? s.cmds.map((c) => c.id) : []),
  ]);

  const [renaming, setRenaming] = useState<string | null>(null);
  const onRenameFolder = async (from: string, to: string) => {
    setLayout(await api.renameFolder(from, to));
    const next = new Set(collapsed);
    if (next.delete(from)) saveCollapsed(next.add(to));
  };
  const onDeleteFolder = async (name: string) => {
    const n = cmds.filter((c) => groupOf(c) === name).length;
    const msg = n
      ? `Delete folder "${name}"? Its ${n} command${n === 1 ? "" : "s"} will be kept, outside any folder.`
      : `Delete folder "${name}"?`;
    if (!confirm(msg)) return;
    setLayout(await api.deleteFolder(name));
  };

  const [sudoFor, setSudoFor] = useState<Cmd | null>(null);
  const [editingCmd, setEditingCmd] = useState<Cmd | null>(null);
  const appendOutput = useCmdStore((s) => s.appendOutput);

  const reportRunError = (id: string, err: unknown) => {
    setStatus(id, "stopped");
    appendOutput({
      id: `${id}-run-error-${Date.now()}`,
      cmd_id: id,
      text: `Failed to start: ${err instanceof Error ? err.message : String(err)}`,
      is_stderr: true,
    });
  };

  const onRun = async (id: string) => {
    const cmd = cmds.find((c) => c.id === id);
    if (!cmd) return;
    setSelected(id);
    if (cmd.sudo) {
      setSudoFor(cmd);
      return;
    }
    setStatus(id, "starting");
    try {
      await api.runCmd(id);
    } catch (err) {
      reportRunError(id, err);
    }
  };
  const onStop = async (id: string) => {
    setSelected(id);
    await api.stopCmd(id);
  };
  const onDelete = async (id: string) => {
    const cmd = cmds.find((c) => c.id === id);
    if (!cmd) return;
    setSelected(id);
    if (!confirm(`Delete "${cmd.name}"? This also stops it if it's running.`))
      return;
    await api.deleteCmd(id);
    removeCmd(id);
  };
  const onDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const plan = planDrop(cmds, folders, String(active.id), String(over.id));
    if (!plan) return;
    if ("folders" in plan) {
      setFolders(plan.folders);
      setLayout(await api.setFolders(plan.folders));
      return;
    }
    const { ids: next, regrouped } = plan;
    if (regrouped) upsertCmd(regrouped);
    reorder(next);
    if (regrouped) await api.saveCmd(regrouped);
    await api.reorderCmds(next);
  };

  return (
    <>
      <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext
          items={sortableIds}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex-1 overflow-y-auto">
            {sections.map(({ group, cmds: sectionCmds }) => (
              <div key={group ?? ""}>
                {group && (
                  <FolderHeader
                    name={group}
                    count={sectionCmds.length}
                    open={!collapsed.has(group)}
                    onToggle={() => toggleGroup(group)}
                    onRename={() => setRenaming(group)}
                    onDelete={() => onDeleteFolder(group)}
                  />
                )}
                {group && !collapsed.has(group) && !sectionCmds.length && (
                  <div className="pl-8 py-1.5 text-xs italic text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                    Empty — drag a command onto the folder
                  </div>
                )}
                {(!group || !collapsed.has(group)) &&
                  sectionCmds.map((c) => (
                    <CmdListItem
                      key={c.id}
                      indented={!!group}
                      cmd={c}
                      status={statuses[c.id] ?? "stopped"}
                      selected={selectedId === c.id}
                      onSelect={() => setSelected(c.id)}
                      onRun={() => onRun(c.id)}
                      onStop={() => onStop(c.id)}
                      onDelete={() => onDelete(c.id)}
                      onEdit={() => {
                        setSelected(c.id);
                        setEditingCmd(c);
                      }}
                    />
                  ))}
              </div>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <CmdEditDialog
        open={!!editingCmd}
        onOpenChange={(open) => {
          if (!open) setEditingCmd(null);
        }}
        initial={editingCmd}
      />
      <FolderNameDialog
        open={!!renaming}
        title="Rename folder"
        initial={renaming ?? ""}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
        onSubmit={(to) => renaming && onRenameFolder(renaming, to)}
      />
      {sudoFor && (
        <SudoPasswordDialog
          open
          cmdName={sudoFor.name}
          onCancel={() => setSudoFor(null)}
          onConfirm={async (pw) => {
            setStatus(sudoFor.id, "starting");
            try {
              await api.runCmd(sudoFor.id, pw);
            } catch (err) {
              reportRunError(sudoFor.id, err);
            }
            setSudoFor(null);
          }}
        />
      )}
    </>
  );
}
