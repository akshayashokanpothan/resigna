import { Notification } from '@/shared/components/Notification';

/** The soft heads-up shown while a brief step is empty. Skipping stays fine. */
export function BriefSkipNotice({ className }: { className?: string }) {
  return (
    <Notification tone="info" title="You can skip this" className={className}>
      Skipping is fine, but your agent will have less to go on, so its insights may be less focused.
    </Notification>
  );
}
