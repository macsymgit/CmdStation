import { Search, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";

interface Props {
  value: string;
  onChange: (v: string) => void;
}

export function OutputSearch({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-1 px-2 py-1 border-b border-neutral-200 dark:border-neutral-800">
      <Search className="size-3 text-neutral-500" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search output…"
        className="h-7 text-xs"
      />
      {value && (
        <Button
          size="icon"
          variant="ghost"
          onClick={() => onChange("")}
          aria-label="clear search"
        >
          <X className="size-3" />
        </Button>
      )}
    </div>
  );
}
