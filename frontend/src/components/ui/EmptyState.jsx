import { Button } from './Button';

export const EmptyState = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="fp-card flex flex-col items-center justify-center text-center px-6 py-12">
    {Icon && (
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <Icon className="h-5 w-5" />
      </div>
    )}
    <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
    {description && (
      <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">{description}</p>
    )}
    {actionLabel && onAction && (
      <Button className="mt-4" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);
