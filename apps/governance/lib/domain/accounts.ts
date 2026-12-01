/**
 * Who may sign into governance, and what each of them may do.
 *
 * Three roles, and the distance between them is deliberately large. This
 * console can stop a pharmacy trading and change what every establishment on
 * the platform earns, so the default account here is the one that can only
 * read.
 *
 * The interesting part of this module is not the permission table — it is the
 * three invariants at the bottom, which exist because the usual way an
 * administration console fails is not somebody doing a forbidden thing, it is
 * somebody doing a permitted thing to *themselves* and locking everyone out.
 */

export const PlatformRole = {
  /** Can do everything, including creating other owners. */
  PROPRIETAIRE: 'proprietaire',
  /** Runs the register and the payouts. Cannot mint owners. */
  ADMINISTRATEUR: 'administrateur',
  /** Reads everything, changes nothing. Compliance and finance sit here. */
  LECTEUR: 'lecteur',
} as const;

export type PlatformRole = (typeof PlatformRole)[keyof typeof PlatformRole];

const ROLE_LABELS: Record<PlatformRole, string> = {
  proprietaire: 'Propriétaire',
  administrateur: 'Administrateur',
  lecteur: 'Lecteur',
};

export function roleLabel(role: PlatformRole): string {
  return ROLE_LABELS[role];
}

const ROLE_DESCRIPTIONS: Record<PlatformRole, string> = {
  proprietaire:
    'Tous les droits, y compris la création d’autres propriétaires et la modification des commissions.',
  administrateur:
    'Instruit les dossiers, active et suspend les établissements, déclenche les règlements.',
  lecteur: 'Consultation seule — registre, facturation et journal, sans aucune action.',
};

export function roleDescription(role: PlatformRole): string {
  return ROLE_DESCRIPTIONS[role];
}

export type PlatformAccount = {
  id: string;
  phone: string;
  name: string;
  role: PlatformRole;
  createdAt: Date;
  /** Revoked accounts stay in the register so the audit log still resolves. */
  revokedAt?: Date;
  revokedBy?: string;
};

export function isActive(account: PlatformAccount): boolean {
  return !account.revokedAt;
}

export type Capability =
  | 'establishment.review'
  | 'establishment.activate'
  | 'establishment.suspend'
  | 'establishment.terminate'
  | 'commission.change'
  | 'payout.send'
  | 'account.manage'
  | 'account.grantOwner';

const CAPABILITIES: Record<PlatformRole, readonly Capability[]> = {
  proprietaire: [
    'establishment.review',
    'establishment.activate',
    'establishment.suspend',
    'establishment.terminate',
    'commission.change',
    'payout.send',
    'account.manage',
    'account.grantOwner',
  ],
  administrateur: [
    'establishment.review',
    'establishment.activate',
    'establishment.suspend',
    'establishment.terminate',
    'payout.send',
    'account.manage',
  ],
  lecteur: [],
};

export function can(role: PlatformRole, capability: Capability): boolean {
  return CAPABILITIES[role].includes(capability);
}

export type Permission = { allowed: true } | { allowed: false; reason: string };

export const ALLOWED: Permission = { allowed: true };

/* ------------------------------------------------------------ invariants */

/**
 * Nobody edits their own account.
 *
 * Not because self-demotion is dangerous — it is recoverable — but because
 * self-*promotion* is the whole game. If an administrator can change their own
 * role, the difference between administrator and owner is one click, and the
 * permission table above is decoration.
 */
export function checkNotSelf(actorId: string, targetId: string): Permission {
  return actorId === targetId
    ? {
        allowed: false,
        reason: 'Vous ne pouvez pas modifier votre propre compte — demandez à un autre propriétaire',
      }
    : ALLOWED;
}

/**
 * The platform always keeps at least one active owner.
 *
 * Revoking the last one leaves a console nobody can grant a role in, which is
 * unrecoverable without a database migration at two in the morning.
 */
export function checkNotLastOwner(
  accounts: PlatformAccount[],
  targetId: string,
): Permission {
  const target = accounts.find((account) => account.id === targetId);
  if (!target || target.role !== PlatformRole.PROPRIETAIRE) return ALLOWED;

  const remainingOwners = accounts.filter(
    (account) =>
      account.id !== targetId && account.role === PlatformRole.PROPRIETAIRE && isActive(account),
  );
  return remainingOwners.length > 0
    ? ALLOWED
    : {
        allowed: false,
        reason: 'C’est le dernier propriétaire actif — nommez-en un autre d’abord',
      };
}

/** Only an owner may mint another owner. */
export function checkCanGrant(actorRole: PlatformRole, targetRole: PlatformRole): Permission {
  if (targetRole !== PlatformRole.PROPRIETAIRE) return ALLOWED;
  return can(actorRole, 'account.grantOwner')
    ? ALLOWED
    : { allowed: false, reason: 'Seul un propriétaire peut nommer un autre propriétaire' };
}
