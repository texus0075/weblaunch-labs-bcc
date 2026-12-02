import { STATUS_COLOR_STYLES } from '../../lib/defaults';
import type { StatusColorToken } from '../../types/domain';

interface StatusBadgeProps {
  label: string;
  color: StatusColorToken;
  size?: 'sm' | 'md';
}

export function StatusBadge({ label, color, size = 'sm' }: StatusBadgeProps) {
  const styles = STATUS_COLOR_STYLES[color] ?? STATUS_COLOR_STYLES.slate;
  const sizeClass = size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${sizeClass} ${styles.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${styles.dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
