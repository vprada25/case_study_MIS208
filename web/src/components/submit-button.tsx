'use client';

import { useFormStatus } from 'react-dom';

export function SubmitButton({
  label,
  pendingLabel,
  variant = 'primary',
}: {
  readonly label: string;
  readonly pendingLabel: string;
  readonly variant?: 'primary' | 'danger';
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`button ${variant}`} disabled={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}
