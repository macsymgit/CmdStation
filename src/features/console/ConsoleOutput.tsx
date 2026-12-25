import { Eraser } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { renderAnsi } from "../../lib/ansi";
import { api } from "../../lib/tauri";
import type { OutputLine } from "../../lib/types";
import { useCmdStore } from "../../store/cmds";
import { OutputSearch } from "./OutputSearch";

const EMPTY: OutputLine[] = [];

export function ConsoleOutput() {
  const selectedId = useCmdStore((s) => s.selectedId);
  const outputs = useCmdStore((s) =>
    s.selectedId ? (s.outputs[s.selectedId] ?? EMPTY) : EMPTY,
  );
  const clearStore = useCmdStore((s) => s.clearOutput);
  const [query, setQuery] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    if (!query) return outputs;
    const q = query.toLowerCase();
    return outputs.filter((l) => l.text.toLowerCase().includes(q));
  }, [outputs, query]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `filtered` is the re-run trigger (scroll on every new output line, not just when the search query changes), not a value read in the body.
  useEffect(() => {
    if (!query) bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [filtered, query]);

  const onClear = async () => {
    if (!selectedId) return;
    await api.clearOutput(selectedId);
    clearStore(selectedId);
  };

  if (!selectedId) {
    return (
      <div className="flex-1 flex items-center justify-center text-neutral-500">
        Select a command
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      <div className="flex items-center">
        <OutputSearch value={query} onChange={setQuery} />
        <Button
          size="icon"
          variant="ghost"
          onClick={onClear}
          aria-label="clear output"
        >
          <Eraser className="size-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto bg-neutral-950 text-neutral-100 font-mono text-xs p-2">
        {filtered.map((line) => (
          <div key={line.id} className={line.is_stderr ? "text-red-300" : ""}>
            {renderAnsi(line.text)}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
