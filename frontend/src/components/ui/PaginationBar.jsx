import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

export const PaginationBar = ({ pagination, onPageChange }) => {
  const { total = 0, limit = 25, offset = 0 } = pagination || {};
  if (total === 0) return null;

  const start = offset + 1;
  const end = Math.min(offset + limit, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[var(--text-muted)]">
      <span>
        Showing <strong className="text-[var(--text-primary)]">{start}</strong> to{' '}
        <strong className="text-[var(--text-primary)]">{end}</strong> of{' '}
        <strong className="text-[var(--text-primary)]">{total}</strong>
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!canPrev}
          onClick={() => onPageChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!canNext}
          onClick={() => onPageChange(offset + limit)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};
