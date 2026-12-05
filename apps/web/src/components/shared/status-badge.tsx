import { Badge, type BadgeProps } from '@/components/ui/badge';

const STATUS_VARIANTS: Record<string, BadgeProps['variant']> = {
  // Positive / Active
  approved: 'success',
  active: 'success',
  paid: 'success',
  succeeded: 'success',
  confirmed: 'success',
  completed: 'success',
  delivered: 'success',
  remitted: 'success',
  published: 'success',
  resolved: 'success',
  reconciled: 'success',
  sent: 'success',
  available: 'success',

  // Warning / Pending
  pending: 'warning',
  pending_payment: 'warning',
  under_review: 'warning',
  kyc_pending: 'warning',
  documents_pending: 'warning',
  payment_onboarding: 'warning',
  draft: 'warning',
  partially_cancelled: 'warning',
  partially_refunded: 'warning',
  partially_remitted: 'warning',
  in_progress: 'warning',
  open: 'warning',
  ndr: 'warning',
  delivery_failed: 'warning',

  // Info / In-flight
  processing: 'info',
  shipment_created: 'info',
  awb_assigned: 'info',
  pickup_scheduled: 'info',
  picked_up: 'info',
  in_transit: 'info',
  out_for_delivery: 'info',
  registered: 'info',
  collected: 'info',
  waiting_customer: 'info',
  waiting_merchant: 'info',

  // Destructive / Negative
  suspended: 'destructive',
  rejected: 'destructive',
  terminated: 'destructive',
  failed: 'destructive',
  cancelled: 'destructive',
  expired: 'destructive',
  discrepancy: 'destructive',
  hidden: 'destructive',
  rto_initiated: 'destructive',
  rto_in_transit: 'destructive',
  rto_delivered: 'destructive',
  archived: 'outline',
  inactive: 'outline',
  closed: 'outline',
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const normalized = status.toLowerCase();
  const variant = STATUS_VARIANTS[normalized] ?? 'secondary';
  const label = status.replace(/_/g, ' ');

  return (
    <Badge variant={variant} className={`capitalize ${className ?? ''}`}>
      {label}
    </Badge>
  );
}
