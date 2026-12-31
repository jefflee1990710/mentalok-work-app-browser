/** @module apps/browser/tool */
import type { LucideIcon } from 'lucide-react';

export function Tool({ label, icon: Icon, onClick, disabled, expanded, pressed }: {
  label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean; expanded?: boolean; pressed?: boolean;
}) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} aria-expanded={expanded} aria-pressed={pressed} onClick={onClick}>
    <Icon size={16} aria-hidden="true"/>
  </button>;
}
