/**
 * What DÔCTÔLI takes, and what it owes.
 *
 * The arithmetic here is the same discipline as `splitCovered` in
 * `domain/money`: integers only, the platform's share rounded **down**, and the
 * establishment absorbing the remainder, so that
 *
 *     commission + payout === volume
 *
 * holds exactly for every period and there is nothing to reconcile at the end
 * of the month. Rounding down the platform's own cut is the conservative
 * direction — it never takes a franc more than the rate entitles it to, which
 * is the side an establishment's accountant checks.
 *
 * Commission changes are **never retroactive**. A rate is recorded with the
 * date it takes effect, and periods already settled keep the rate they were
 * settled at. Re-pricing a closed period is exactly the drift `money.ts` was
 * written to prevent, except it lands in somebody's revenue rather than in a
 * rounding error.
 */

import { BPS_DENOMINATOR, gnf, type Bps, type Gnf } from '@doctoli/domain/money';

/** The default cut for a new establishment, in basis points. 12% -> 1200. */
export const DEFAULT_COMMISSION_BPS = 1200 as Bps;

/** Nothing above this may be set without an owner's signature. */
export const COMMISSION_CEILING_BPS = 2500 as Bps;

export function formatBps(rate: Bps): string {
  // Basis points divide by 100 exactly into percent with at most two decimals,
  // so this never invents precision the rate does not have.
  const percent = rate / 100;
  return `${percent.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;
}

export type Settlement = {
  /** What the establishment's orders were worth over the period. */
  volume: Gnf;
  /** DÔCTÔLI's share, rounded down. */
  commission: Gnf;
  /** What is owed to the establishment. */
  payout: Gnf;
};

export function settle(volume: Gnf, rate: Bps): Settlement {
  const commission = gnf(Math.floor((volume * rate) / BPS_DENOMINATOR));
  return { volume, commission, payout: gnf(volume - commission) };
}

export const PayoutStatus = {
  /** Accrued, not yet sent. */
  DU: 'du',
  /** Transfer initiated to the establishment's Mobile Money account. */
  ENVOYE: 'envoye',
  /** Confirmed received. */
  REGLE: 'regle',
} as const;

export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];

const PAYOUT_LABELS: Record<PayoutStatus, string> = {
  du: 'Dû',
  envoye: 'Envoyé',
  regle: 'Réglé',
};

export function payoutStatusLabel(status: PayoutStatus): string {
  return PAYOUT_LABELS[status];
}

export type Payout = {
  id: string;
  establishmentId: string;
  establishmentName: string;
  /** The month being settled, e.g. "2026-07". */
  period: string;
  /** The rate that applied during the period, snapshotted at settlement. */
  rateBps: Bps;
  settlement: Settlement;
  status: PayoutStatus;
  sentAt?: Date;
};

export function formatPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month - 1, 1),
  );
}

/**
 * Whether a rate may be set at all, and why not.
 *
 * A negative or absurd rate is a typo, and a typo in this field silently
 * changes what every pharmacy on the platform earns next month.
 */
export type RateCheck = { ok: true } | { ok: false; reason: string };

export function checkRate(rate: number): RateCheck {
  if (!Number.isInteger(rate)) {
    return { ok: false, reason: 'Le taux doit être un nombre entier de points de base' };
  }
  if (rate < 0) return { ok: false, reason: 'Le taux ne peut pas être négatif' };
  if (rate > COMMISSION_CEILING_BPS) {
    return {
      ok: false,
      reason: `Le plafond est de ${formatBps(COMMISSION_CEILING_BPS)} — au-delà, il faut un avenant signé`,
    };
  }
  return { ok: true };
}
