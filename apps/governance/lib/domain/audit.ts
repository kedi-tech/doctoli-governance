/**
 * The journal.
 *
 * Every write this console makes appends one entry, and nothing removes or
 * edits one. That is the point of the module existing at all rather than the
 * store simply pushing strings into an array: the append is the only operation
 * exposed, so there is no `updateEntry` for a later screen to reach for.
 *
 * Entries record **who, what, which record, and why** — the "why" being the
 * field that is usually missing three months later when somebody asks why a
 * pharmacy in Ratoma was suspended for a week.
 */

export const AuditAction = {
  ESTABLISHMENT_REVIEWED: 'establishment.reviewed',
  ESTABLISHMENT_ACTIVATED: 'establishment.activated',
  ESTABLISHMENT_REFUSED: 'establishment.refused',
  ESTABLISHMENT_SUSPENDED: 'establishment.suspended',
  ESTABLISHMENT_REINSTATED: 'establishment.reinstated',
  ESTABLISHMENT_TERMINATED: 'establishment.terminated',
  DOCUMENT_VERIFIED: 'document.verified',
  COMMISSION_CHANGED: 'commission.changed',
  PAYOUT_SENT: 'payout.sent',
  ACCOUNT_CREATED: 'account.created',
  ACCOUNT_ROLE_CHANGED: 'account.roleChanged',
  ACCOUNT_REVOKED: 'account.revoked',
} as const;

export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

const ACTION_LABELS: Record<AuditAction, string> = {
  'establishment.reviewed': 'Dossier mis en vérification',
  'establishment.activated': 'Établissement activé',
  'establishment.refused': 'Candidature refusée',
  'establishment.suspended': 'Établissement suspendu',
  'establishment.reinstated': 'Établissement réactivé',
  'establishment.terminated': 'Établissement résilié',
  'document.verified': 'Document vérifié',
  'commission.changed': 'Commission modifiée',
  'payout.sent': 'Règlement envoyé',
  'account.created': 'Compte créé',
  'account.roleChanged': 'Rôle modifié',
  'account.revoked': 'Compte révoqué',
};

export function actionLabel(action: AuditAction): string {
  return ACTION_LABELS[action];
}

/**
 * Which entries are worth pulling the eye. Suspension, termination, commission
 * and owner-level account changes are the ones somebody may need to answer for.
 */
const HIGH_IMPACT: readonly AuditAction[] = [
  AuditAction.ESTABLISHMENT_SUSPENDED,
  AuditAction.ESTABLISHMENT_TERMINATED,
  AuditAction.ESTABLISHMENT_REFUSED,
  AuditAction.COMMISSION_CHANGED,
  AuditAction.ACCOUNT_ROLE_CHANGED,
  AuditAction.ACCOUNT_REVOKED,
];

export function isHighImpact(action: AuditAction): boolean {
  return HIGH_IMPACT.includes(action);
}

export type AuditEntry = {
  id: string;
  at: Date;
  /** The signed-in account, by name — never "système" for a human action. */
  actor: string;
  action: AuditAction;
  /** What it was done to, in words: an establishment or an account. */
  subject: string;
  /** The reason the actor gave. Required for anything destructive. */
  reason?: string;
  /** For value changes: what it was, and what it became. */
  before?: string;
  after?: string;
};

/**
 * Appends an entry, returning a new list.
 *
 * Newest first, because the journal is read from the top and nobody scrolls to
 * the bottom of an audit log to find this morning.
 */
export function append(
  entries: AuditEntry[],
  entry: Omit<AuditEntry, 'id' | 'at'>,
): AuditEntry[] {
  return [
    {
      ...entry,
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      at: new Date(),
    },
    ...entries,
  ];
}
