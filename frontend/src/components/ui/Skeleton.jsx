export const Skeleton = ({ className = '' }) => (
  <div
    className={`animate-pulse rounded-md bg-[var(--border-subtle)]/70 ${className}`}
    aria-hidden="true"
  />
);

export const TableSkeleton = ({ rows = 5, cols = 5 }) => (
  <div className="fp-card p-4 space-y-3" aria-label="Loading">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }).map((__, c) => (
          <Skeleton key={c} className="h-5 w-full" />
        ))}
      </div>
    ))}
  </div>
);
