export function formatAdminDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatAdminDateTime(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

const AUDIT_LABELS: Record<string, string> = {
  'workspace.plan_override_set': 'Plan override set',
  'workspace.plan_override_cleared': 'Plan override cleared',
  'workspace.trial_extended': 'Trial extended',
  'workspace.trial_ended': 'Trial ended',
  'user.email_verified': 'Email verified',
  'user.sessions_revoked': 'Sessions revoked',
};

export function auditActionLabel(action: string): string {
  return AUDIT_LABELS[action] ?? action;
}

export function formatAuditMetadata(action: string, metadata: Record<string, unknown> | null): string | null {
  if (!metadata) return null;
  switch (action) {
    case 'workspace.plan_override_set': {
      const plan = typeof metadata.plan === 'string' ? metadata.plan : '?';
      const exp = typeof metadata.expiresAt === 'string' ? `until ${formatAdminDate(metadata.expiresAt)}` : 'permanent';
      return `${plan} (${exp})`;
    }
    case 'workspace.plan_override_cleared': {
      const prev = typeof metadata.previousPlan === 'string' ? metadata.previousPlan : null;
      return prev ? `was ${prev}` : null;
    }
    case 'workspace.trial_extended': {
      const days = typeof metadata.daysAdded === 'number' ? `+${metadata.daysAdded}d` : null;
      const until = typeof metadata.trialEndsAt === 'string' ? `until ${formatAdminDate(metadata.trialEndsAt)}` : null;
      return [days, until].filter(Boolean).join(' · ') || null;
    }
    case 'workspace.trial_ended': {
      const prev = typeof metadata.previousTrialEndsAt === 'string' ? formatAdminDate(metadata.previousTrialEndsAt) : null;
      return prev ? `was ending ${prev}` : null;
    }
    default:
      return null;
  }
}
