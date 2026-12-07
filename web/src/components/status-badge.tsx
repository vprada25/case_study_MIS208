import { statusLabel, type BookingStatus } from '../domain/booking';

export function StatusBadge({ status }: { readonly status: BookingStatus }) {
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      {statusLabel(status)}
    </span>
  );
}
