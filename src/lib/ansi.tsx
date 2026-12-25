import Anser from "anser";
import type { ReactNode } from "react";

export function renderAnsi(text: string): ReactNode {
  return Anser.ansiToJson(text, { json: true, remove_empty: true }).map(
    (part, i) => (
      <span
        // biome-ignore lint/suspicious/noArrayIndexKey: this array is rebuilt fresh from `text` on every call and never reordered/filtered independently, so index identity is safe.
        key={i}
        style={{
          color: part.fg ? `rgb(${part.fg})` : undefined,
          backgroundColor: part.bg ? `rgb(${part.bg})` : undefined,
        }}
      >
        {part.content}
      </span>
    ),
  );
}
