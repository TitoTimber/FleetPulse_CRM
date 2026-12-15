import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from './Button';

export const ColumnToggle = ({ columns, visibleKeys, onToggle }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
        <SlidersHorizontal className="h-3.5 w-3.5" />
        Columns
      </Button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="fp-elevated absolute right-0 z-40 mt-2 w-52 p-2">
            <p className="px-2 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Visible Columns
            </p>
            <div className="mt-1 space-y-1">
              {columns.map((col) => (
                <label
                  key={col.key}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={visibleKeys.includes(col.key)}
                    onChange={() => onToggle(col.key)}
                    className="rounded border-[var(--border-strong)] accent-[var(--accent)]"
                  />
                  <span>{col.label}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
