'use client';

/**
 * The governance mock server, held in a client context.
 *
 * Same role as the clinic's `lib/store` and the pharmacy's `api/mock/store`:
 * one place holds the records and hands out what a screen may see. When the
 * real API arrives this becomes a fetch layer and the components above it do
 * not change.
 *
 * Three things happen here and nowhere else:
 *
 *  1. **The establishment state machine is obeyed.** Every status change goes
 *     through `assertTransition`; a screen cannot invent a path.
 *  2. **Capability and invariant checks run on the write**, not only where a
 *     button is disabled. A disabled control is a courtesy; this is the rule.
 *  3. **Everything appends to the journal.** There is no write below that does
 *     not leave an entry, which is why `append` is called in every branch
 *     rather than wrapped in a helper somebody could forget to use.
 */

import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { USE_BACKEND } from '@/lib/backend/client';
import { BackendStoreProvider } from '@/lib/backend/store';

import {
  PlatformRole,
  can,
  checkCanGrant,
  checkNotLastOwner,
  checkNotSelf,
  isActive,
  roleLabel,
  type PlatformAccount,
} from '@/lib/domain/accounts';
import { AuditAction, append, type AuditEntry } from '@/lib/domain/audit';
import {
  DEFAULT_COMMISSION_BPS,
  PayoutStatus,
  checkRate,
  formatBps,
  settle,
  type Payout,
} from '@/lib/domain/billing';
import {
  DocumentKind,
  EstablishmentKind,
  EstablishmentStatus,
  assertTransition,
  canTransition,
  checkActivation,
  documentLabel,
  requiredDocuments,
  type Establishment,
} from '@/lib/domain/governance';
import { gnf, type Bps } from '@doctoli/domain/money';
import { SEED_ACCOUNTS } from '@/lib/directory';
import {
  establishmentProblem,
  staffAccountProblem,
  staffRoleLabel,
  STAFF_APPS,
  type NewEstablishment,
  type NewStaffAccount,
  type StaffAccount,
} from '@/lib/domain/staff';

/** The demo insurers, for insurer accounts created on the mock. */
const MOCK_INSURERS = [
  { id: 'ins-demo', name: 'Mutuelle Démo Conakry' },
  { id: 'ins-kaloum', name: 'Assurances Kaloum Démo' },
];
import { useSession } from '@/lib/session';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

export type ActionResult = { ok: true } | { ok: false; message: string };

const OK: ActionResult = { ok: true };

/* -------------------------------------------------------------- seed data */

/** Marks a full dossier — every required document checked off. */
function verifiedDossier(kind: EstablishmentKind, by: string, at: Date) {
  return requiredDocuments(kind).map((document) => ({
    kind: document,
    verifiedAt: at,
    verifiedBy: by,
  }));
}

const SEED_ESTABLISHMENTS: Establishment[] = [
  {
    id: 'est-pha-kaloum',
    kind: EstablishmentKind.PHARMACIE,
    name: 'Pharmacie Démo du Port',
    commune: 'Kaloum',
    addressDescription: 'Boulevard du Commerce, Kaloum',
    licenceNumber: 'GN-PHA-1182',
    ownerName: 'Dr. Mariama Diallo',
    ownerPhone: '622334455',
    status: EstablishmentStatus.ACTIF,
    submittedAt: daysAgo(380),
    decidedAt: daysAgo(372),
    decidedBy: 'Mamadou Sylla',
    documents: verifiedDossier(EstablishmentKind.PHARMACIE, 'Mamadou Sylla', daysAgo(373)),
    commissionBps: 1200 as Bps,
    ordersLast30d: 412,
    volumeLast30d: gnf(38_400_000),
  },
  {
    id: 'ph-madina',
    kind: EstablishmentKind.PHARMACIE,
    name: 'Pharmacie Madina Centre',
    commune: 'Matam',
    addressDescription: 'Rue KA 021, face au grand marché',
    licenceNumber: 'GN-PHA-0944',
    ownerName: 'Dr. Sékou Bangoura',
    ownerPhone: '628112233',
    status: EstablishmentStatus.ACTIF,
    submittedAt: daysAgo(300),
    decidedAt: daysAgo(291),
    decidedBy: 'Aminata Bangoura',
    documents: verifiedDossier(EstablishmentKind.PHARMACIE, 'Aminata Bangoura', daysAgo(292)),
    commissionBps: 1200 as Bps,
    ordersLast30d: 356,
    volumeLast30d: gnf(29_150_000),
  },
  {
    id: 'ph-ratoma',
    kind: EstablishmentKind.PHARMACIE,
    name: 'Pharmacie Ratoma',
    commune: 'Ratoma',
    addressDescription: 'Kipé, cité de l’Air',
    licenceNumber: 'GN-PHA-1507',
    ownerName: 'Dr. Alpha Oumar Barry',
    ownerPhone: '664778899',
    status: EstablishmentStatus.SUSPENDU,
    submittedAt: daysAgo(210),
    decidedAt: hoursAgo(30),
    decidedBy: 'Mamadou Sylla',
    statusReason:
      'Trois signalements de rupture de chaîne du froid en deux semaines. Suspension le temps de l’inspection.',
    documents: verifiedDossier(EstablishmentKind.PHARMACIE, 'Aminata Bangoura', daysAgo(205)),
    commissionBps: 1200 as Bps,
    ordersLast30d: 88,
    volumeLast30d: gnf(7_260_000),
  },
  {
    id: 'ph-camayenne',
    kind: EstablishmentKind.PHARMACIE,
    name: 'Pharmacie Camayenne',
    commune: 'Dixinn',
    addressDescription: 'Camayenne, près du rond-point',
    licenceNumber: 'GN-PHA-1330',
    ownerName: 'Dr. Fatoumata Sow',
    ownerPhone: '621445566',
    status: EstablishmentStatus.ACTIF,
    submittedAt: daysAgo(150),
    decidedAt: daysAgo(142),
    decidedBy: 'Aminata Bangoura',
    documents: verifiedDossier(EstablishmentKind.PHARMACIE, 'Aminata Bangoura', daysAgo(143)),
    // Negotiated down when they signed for exclusivity in Dixinn.
    commissionBps: 950 as Bps,
    ordersLast30d: 271,
    volumeLast30d: gnf(24_880_000),
  },
  {
    id: 'cl-ambroise',
    kind: EstablishmentKind.CLINIQUE,
    name: 'Clinique Ambroise Paré',
    commune: 'Dixinn',
    addressDescription: 'Camayenne, Dixinn',
    licenceNumber: 'GN-CLI-0221',
    ownerName: 'Dr. Aminata Camara',
    ownerPhone: '622110044',
    status: EstablishmentStatus.ACTIF,
    submittedAt: daysAgo(340),
    decidedAt: daysAgo(330),
    decidedBy: 'Mamadou Sylla',
    documents: verifiedDossier(EstablishmentKind.CLINIQUE, 'Mamadou Sylla', daysAgo(331)),
    commissionBps: 800 as Bps,
    ordersLast30d: 164,
    volumeLast30d: gnf(11_900_000),
  },
  {
    id: 'cl-pasteur',
    kind: EstablishmentKind.CLINIQUE,
    name: 'Polyclinique Pasteur',
    commune: 'Kaloum',
    addressDescription: 'Almamya, Kaloum',
    licenceNumber: 'GN-CLI-0318',
    ownerName: 'Dr. Fatoumata Sylla',
    ownerPhone: '664220099',
    status: EstablishmentStatus.ACTIF,
    submittedAt: daysAgo(260),
    decidedAt: daysAgo(250),
    decidedBy: 'Aminata Bangoura',
    documents: verifiedDossier(EstablishmentKind.CLINIQUE, 'Aminata Bangoura', daysAgo(251)),
    commissionBps: 800 as Bps,
    ordersLast30d: 97,
    volumeLast30d: gnf(8_120_000),
  },
  {
    // A dossier mid-instruction: two documents checked, two outstanding. This
    // is the one that demonstrates the activation gate.
    id: 'ph-matoto',
    kind: EstablishmentKind.PHARMACIE,
    name: 'Pharmacie Gbessia',
    commune: 'Matoto',
    addressDescription: 'Gbessia, route de l’aéroport',
    licenceNumber: 'GN-PHA-1744',
    ownerName: 'Dr. Ibrahima Kourouma',
    ownerPhone: '628554433',
    status: EstablishmentStatus.EN_VERIFICATION,
    submittedAt: daysAgo(9),
    documents: [
      {
        kind: DocumentKind.REGISTRE_COMMERCE,
        verifiedAt: daysAgo(4),
        verifiedBy: 'Aminata Bangoura',
      },
      {
        kind: DocumentKind.PIECE_IDENTITE_GERANT,
        verifiedAt: daysAgo(4),
        verifiedBy: 'Aminata Bangoura',
      },
      { kind: DocumentKind.ORDRE_PHARMACIENS },
      { kind: DocumentKind.RIB_MOBILE_MONEY },
    ],
    commissionBps: DEFAULT_COMMISSION_BPS,
    ordersLast30d: 0,
    volumeLast30d: gnf(0),
  },
  {
    id: 'cl-donka',
    kind: EstablishmentKind.CLINIQUE,
    name: 'CHU Donka — Consultations externes',
    commune: 'Dixinn',
    addressDescription: 'Donka, Dixinn',
    licenceNumber: 'GN-CLI-0402',
    ownerName: 'Dr. Thierno Barry',
    ownerPhone: '621009988',
    status: EstablishmentStatus.CANDIDAT,
    submittedAt: hoursAgo(20),
    documents: requiredDocuments(EstablishmentKind.CLINIQUE).map((kind) => ({ kind })),
    commissionBps: DEFAULT_COMMISSION_BPS,
    ordersLast30d: 0,
    volumeLast30d: gnf(0),
  },
];

const SEED_PAYOUTS: Payout[] = [
  {
    id: 'pay-0712',
    establishmentId: 'est-pha-kaloum',
    establishmentName: 'Pharmacie Démo du Port',
    period: '2026-07',
    rateBps: 1200 as Bps,
    settlement: settle(gnf(38_400_000), 1200 as Bps),
    status: PayoutStatus.DU,
  },
  {
    id: 'pay-0713',
    establishmentId: 'ph-madina',
    establishmentName: 'Pharmacie Madina Centre',
    period: '2026-07',
    rateBps: 1200 as Bps,
    settlement: settle(gnf(29_150_000), 1200 as Bps),
    status: PayoutStatus.DU,
  },
  {
    id: 'pay-0714',
    establishmentId: 'ph-camayenne',
    establishmentName: 'Pharmacie Camayenne',
    period: '2026-07',
    rateBps: 950 as Bps,
    settlement: settle(gnf(24_880_000), 950 as Bps),
    status: PayoutStatus.ENVOYE,
    sentAt: daysAgo(2),
  },
  {
    id: 'pay-0705',
    establishmentId: 'cl-ambroise',
    establishmentName: 'Clinique Ambroise Paré',
    period: '2026-06',
    rateBps: 800 as Bps,
    settlement: settle(gnf(10_450_000), 800 as Bps),
    status: PayoutStatus.REGLE,
    sentAt: daysAgo(34),
  },
  {
    id: 'pay-0706',
    establishmentId: 'ph-ratoma',
    establishmentName: 'Pharmacie Ratoma',
    period: '2026-06',
    rateBps: 1200 as Bps,
    settlement: settle(gnf(19_800_000), 1200 as Bps),
    status: PayoutStatus.REGLE,
    sentAt: daysAgo(34),
  },
];

const SEED_AUDIT: AuditEntry[] = [
  {
    id: 'aud-9001',
    at: hoursAgo(30),
    actor: 'Mamadou Sylla',
    action: AuditAction.ESTABLISHMENT_SUSPENDED,
    subject: 'Pharmacie Ratoma',
    reason:
      'Trois signalements de rupture de chaîne du froid en deux semaines. Suspension le temps de l’inspection.',
  },
  {
    id: 'aud-9000',
    at: daysAgo(3),
    actor: 'Mamadou Sylla',
    action: AuditAction.ACCOUNT_REVOKED,
    subject: 'Hadja Fanta Touré',
    reason: 'Fin de contrat',
  },
  {
    id: 'aud-8999',
    at: daysAgo(4),
    actor: 'Aminata Bangoura',
    action: AuditAction.DOCUMENT_VERIFIED,
    subject: 'Pharmacie Gbessia — Registre du commerce',
  },
  {
    id: 'aud-8998',
    at: daysAgo(34),
    actor: 'Aminata Bangoura',
    action: AuditAction.PAYOUT_SENT,
    subject: 'Pharmacie Ratoma — juin 2026',
    after: '17 424 000 GNF',
  },
  {
    id: 'aud-8997',
    at: daysAgo(142),
    actor: 'Aminata Bangoura',
    action: AuditAction.COMMISSION_CHANGED,
    subject: 'Pharmacie Camayenne',
    reason: 'Exclusivité Dixinn signée pour 12 mois',
    before: '12 %',
    after: '9,5 %',
  },
];

/* ------------------------------------------------------------------ store */

export type StoreValue = {
  establishments: Establishment[];
  payouts: Payout[];
  accounts: PlatformAccount[];
  audit: AuditEntry[];

  establishmentById: (id: string) => Establishment | undefined;

  reviewDossier: (id: string) => Promise<ActionResult>;
  verifyDocument: (id: string, kind: DocumentKind) => Promise<ActionResult>;
  activate: (id: string) => Promise<ActionResult>;
  refuse: (id: string, reason: string) => Promise<ActionResult>;
  suspend: (id: string, reason: string) => Promise<ActionResult>;
  reinstate: (id: string, reason: string) => Promise<ActionResult>;
  terminate: (id: string, reason: string) => Promise<ActionResult>;
  setCommission: (id: string, rateBps: number, reason: string) => Promise<ActionResult>;

  sendPayout: (payoutId: string) => Promise<ActionResult>;

  createAccount: (input: { name: string; phone: string; role: PlatformRole }) => Promise<ActionResult>;
  changeRole: (accountId: string, role: PlatformRole) => Promise<ActionResult>;
  revokeAccount: (accountId: string, reason: string) => Promise<ActionResult>;

  /** Accounts in the other apps (pharmacy, clinic, courier, ops, insurer). */
  staffAccounts: StaffAccount[];
  /** The insurers an insurer account can belong to. */
  insurers: { id: string; name: string }[];
  createStaffAccount: (input: NewStaffAccount) => Promise<ActionResult>;
  deactivateStaffAccount: (accountId: string) => Promise<ActionResult>;
  /** Registers a candidate establishment; it is then reviewed and activated as usual. */
  createEstablishment: (input: NewEstablishment) => Promise<ActionResult>;
};

export const StoreContext = createContext<StoreValue | null>(null);

/** The mock decides on the spot; the context exposes every action as async, like the server. */
type Sync<F> = F extends (...args: infer A) => Promise<infer R> ? (...args: A) => R : never;

/** The in-browser mock: seeded data, rules applied here. */
function MockStoreProvider({ children }: { children: React.ReactNode }) {
  const [establishments, setEstablishments] = useState(SEED_ESTABLISHMENTS);
  const [payouts, setPayouts] = useState(SEED_PAYOUTS);
  const [accounts, setAccounts] = useState(SEED_ACCOUNTS);
  const [audit, setAudit] = useState(SEED_AUDIT);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);

  // This provider only ever mounts inside the auth gate, so there is always an
  // account; the fallback exists to satisfy the type, not to be used.
  const { session } = useSession();
  const actor = session?.account ?? SEED_ACCOUNTS[0];

  const record = useCallback((entry: Omit<AuditEntry, 'id' | 'at' | 'actor'>) => {
    setAudit((current) => append(current, { ...entry, actor: actor.name }));
  }, [actor]);

  const patch = useCallback(
    (id: string, fn: (establishment: Establishment) => Establishment) => {
      setEstablishments((current) => current.map((e) => (e.id === id ? fn(e) : e)));
    },
    [],
  );

  const establishmentById = useCallback(
    (id: string) => establishments.find((e) => e.id === id),
    [establishments],
  );

  /**
   * The shared shape of every status change: find it, check the capability,
   * check the machine, write it, journal it.
   */
  const move = useCallback(
    (
      id: string,
      to: EstablishmentStatus,
      options: {
        capability: Parameters<typeof can>[1];
        denied: string;
        action: AuditAction;
        reason?: string;
        requireReason?: boolean;
      },
    ): ActionResult => {
      const establishment = establishments.find((e) => e.id === id);
      if (!establishment) return { ok: false, message: 'Établissement introuvable' };

      if (!can(actor.role, options.capability)) {
        return { ok: false, message: options.denied };
      }
      if (options.requireReason && !options.reason?.trim()) {
        return { ok: false, message: 'Un motif est obligatoire pour cette action' };
      }
      if (!canTransition(establishment.status, to)) {
        return { ok: false, message: `Transition refusée : ${establishment.status} → ${to}` };
      }

      patch(id, (current) => {
        // Belt and braces: the guard above already checked, and the machine
        // checks again on the write regardless of what the screen believed.
        assertTransition(current.status, to);
        return {
          ...current,
          status: to,
          decidedAt: new Date(),
          decidedBy: actor.name,
          statusReason: options.reason?.trim() || undefined,
        };
      });

      record({
        action: options.action,
        subject: establishment.name,
        reason: options.reason?.trim(),
        before: establishment.status,
        after: to,
      });
      return OK;
    },
    [establishments, actor, patch, record],
  );

  const reviewDossier = useCallback<Sync<StoreValue['reviewDossier']>>(
    (id) =>
      move(id, EstablishmentStatus.EN_VERIFICATION, {
        capability: 'establishment.review',
        denied: 'Votre rôle ne permet pas d’instruire un dossier',
        action: AuditAction.ESTABLISHMENT_REVIEWED,
      }),
    [move],
  );

  const verifyDocument = useCallback<Sync<StoreValue['verifyDocument']>>(
    (id, kind) => {
      const establishment = establishments.find((e) => e.id === id);
      if (!establishment) return { ok: false, message: 'Établissement introuvable' };
      if (!can(actor.role, 'establishment.review')) {
        return { ok: false, message: 'Votre rôle ne permet pas de valider un document' };
      }

      patch(id, (current) => ({
        ...current,
        documents: current.documents.map((document) =>
          document.kind === kind
            ? { ...document, verifiedAt: new Date(), verifiedBy: actor.name }
            : document,
        ),
      }));

      record({
        action: AuditAction.DOCUMENT_VERIFIED,
        subject: `${establishment.name} — ${documentLabel(kind)}`,
      });
      return OK;
    },
    [establishments, actor, patch, record],
  );

  const activate = useCallback<Sync<StoreValue['activate']>>(
    (id) => {
      const establishment = establishments.find((e) => e.id === id);
      if (!establishment) return { ok: false, message: 'Établissement introuvable' };

      // The gate. An establishment does not begin dispensing medicine because
      // somebody was satisfied — it begins because every document required for
      // its kind has been opened and signed off.
      const check = checkActivation(establishment);
      if (!check.ok) {
        return {
          ok: false,
          message: `Dossier incomplet : ${check.missing.map(documentLabel).join(', ')}`,
        };
      }

      return move(id, EstablishmentStatus.ACTIF, {
        capability: 'establishment.activate',
        denied: 'Votre rôle ne permet pas d’activer un établissement',
        action: AuditAction.ESTABLISHMENT_ACTIVATED,
      });
    },
    [establishments, move],
  );

  const refuse = useCallback<Sync<StoreValue['refuse']>>(
    (id, reason) =>
      move(id, EstablishmentStatus.REFUSE, {
        capability: 'establishment.review',
        denied: 'Votre rôle ne permet pas de refuser une candidature',
        action: AuditAction.ESTABLISHMENT_REFUSED,
        reason,
        requireReason: true,
      }),
    [move],
  );

  const suspend = useCallback<Sync<StoreValue['suspend']>>(
    (id, reason) =>
      move(id, EstablishmentStatus.SUSPENDU, {
        capability: 'establishment.suspend',
        denied: 'Votre rôle ne permet pas de suspendre un établissement',
        action: AuditAction.ESTABLISHMENT_SUSPENDED,
        reason,
        requireReason: true,
      }),
    [move],
  );

  const reinstate = useCallback<Sync<StoreValue['reinstate']>>(
    (id, reason) =>
      move(id, EstablishmentStatus.ACTIF, {
        capability: 'establishment.suspend',
        denied: 'Votre rôle ne permet pas de réactiver un établissement',
        action: AuditAction.ESTABLISHMENT_REINSTATED,
        reason,
        requireReason: true,
      }),
    [move],
  );

  const terminate = useCallback<Sync<StoreValue['terminate']>>(
    (id, reason) =>
      move(id, EstablishmentStatus.RESILIE, {
        capability: 'establishment.terminate',
        denied: 'Votre rôle ne permet pas de résilier un établissement',
        action: AuditAction.ESTABLISHMENT_TERMINATED,
        reason,
        requireReason: true,
      }),
    [move],
  );

  const setCommission = useCallback<Sync<StoreValue['setCommission']>>(
    (id, rateBps, reason) => {
      const establishment = establishments.find((e) => e.id === id);
      if (!establishment) return { ok: false, message: 'Établissement introuvable' };
      if (!can(actor.role, 'commission.change')) {
        return { ok: false, message: 'Seul un propriétaire peut modifier une commission' };
      }
      if (!reason.trim()) {
        return { ok: false, message: 'Un motif est obligatoire pour modifier une commission' };
      }

      const check = checkRate(rateBps);
      if (!check.ok) return { ok: false, message: check.reason };

      const before = establishment.commissionBps;
      patch(id, (current) => ({ ...current, commissionBps: rateBps as Bps }));

      // Recorded with both values, because "the rate changed" is not the fact
      // anybody needs a year later — "from 12% to 9.5%, on this date, for this
      // reason" is. Settled periods keep the rate they were settled at.
      record({
        action: AuditAction.COMMISSION_CHANGED,
        subject: establishment.name,
        reason: reason.trim(),
        before: formatBps(before),
        after: formatBps(rateBps as Bps),
      });
      return OK;
    },
    [establishments, actor, patch, record],
  );

  const sendPayout = useCallback<Sync<StoreValue['sendPayout']>>(
    (payoutId) => {
      const payout = payouts.find((p) => p.id === payoutId);
      if (!payout) return { ok: false, message: 'Règlement introuvable' };
      if (!can(actor.role, 'payout.send')) {
        return { ok: false, message: 'Votre rôle ne permet pas de déclencher un règlement' };
      }
      if (payout.status !== PayoutStatus.DU) {
        return { ok: false, message: 'Ce règlement a déjà été envoyé' };
      }

      setPayouts((current) =>
        current.map((p) =>
          p.id === payoutId ? { ...p, status: PayoutStatus.ENVOYE, sentAt: new Date() } : p,
        ),
      );
      record({
        action: AuditAction.PAYOUT_SENT,
        subject: `${payout.establishmentName} — ${payout.period}`,
        after: `${payout.settlement.payout.toLocaleString('fr-FR')} GNF`,
      });
      return OK;
    },
    [payouts, actor, record],
  );

  const createAccount = useCallback<Sync<StoreValue['createAccount']>>(
    ({ name, phone, role }) => {
      if (!can(actor.role, 'account.manage')) {
        return { ok: false, message: 'Votre rôle ne permet pas de créer un compte' };
      }
      const grant = checkCanGrant(actor.role, role);
      if (!grant.allowed) return { ok: false, message: grant.reason };

      if (!name.trim()) return { ok: false, message: 'Le nom est obligatoire' };
      if (accounts.some((account) => account.phone === phone && isActive(account))) {
        return { ok: false, message: 'Ce numéro a déjà un compte actif' };
      }

      const account: PlatformAccount = {
        id: `pf-${Date.now()}`,
        name: name.trim(),
        phone,
        role,
        createdAt: new Date(),
      };
      setAccounts((current) => [...current, account]);
      record({
        action: AuditAction.ACCOUNT_CREATED,
        subject: account.name,
        after: roleLabel(role),
      });
      return OK;
    },
    [accounts, actor, record],
  );

  const changeRole = useCallback<Sync<StoreValue['changeRole']>>(
    (accountId, role) => {
      if (!can(actor.role, 'account.manage')) {
        return { ok: false, message: 'Votre rôle ne permet pas de modifier un compte' };
      }
      const target = accounts.find((account) => account.id === accountId);
      if (!target) return { ok: false, message: 'Compte introuvable' };

      // The three invariants, checked on the write. See `domain/accounts`.
      for (const check of [
        checkNotSelf(actor.id, accountId),
        checkCanGrant(actor.role, role),
        // Demoting the last owner is the same lockout as revoking them.
        role === PlatformRole.PROPRIETAIRE ? { allowed: true as const } : checkNotLastOwner(accounts, accountId),
      ]) {
        if (!check.allowed) return { ok: false, message: check.reason };
      }

      setAccounts((current) =>
        current.map((account) => (account.id === accountId ? { ...account, role } : account)),
      );
      record({
        action: AuditAction.ACCOUNT_ROLE_CHANGED,
        subject: target.name,
        before: roleLabel(target.role),
        after: roleLabel(role),
      });
      return OK;
    },
    [accounts, actor, record],
  );

  const revokeAccount = useCallback<Sync<StoreValue['revokeAccount']>>(
    (accountId, reason) => {
      if (!can(actor.role, 'account.manage')) {
        return { ok: false, message: 'Votre rôle ne permet pas de révoquer un compte' };
      }
      const target = accounts.find((account) => account.id === accountId);
      if (!target) return { ok: false, message: 'Compte introuvable' };
      if (!reason.trim()) return { ok: false, message: 'Un motif est obligatoire' };

      for (const check of [checkNotSelf(actor.id, accountId), checkNotLastOwner(accounts, accountId)]) {
        if (!check.allowed) return { ok: false, message: check.reason };
      }

      // Revoked, never deleted: the journal names this person and has to keep
      // resolving to somebody.
      setAccounts((current) =>
        current.map((account) =>
          account.id === accountId
            ? { ...account, revokedAt: new Date(), revokedBy: actor.name }
            : account,
        ),
      );
      record({
        action: AuditAction.ACCOUNT_REVOKED,
        subject: target.name,
        reason: reason.trim(),
      });
      return OK;
    },
    [accounts, actor, record],
  );

  const createStaffAccount = useCallback(
    (input: NewStaffAccount): ActionResult => {
      const problem = staffAccountProblem(input);
      if (problem) return { ok: false, message: problem };
      if (staffAccounts.some((a) => a.app === input.app && a.phone === input.phone && a.active)) {
        return { ok: false, message: 'Ce numéro a déjà un compte actif dans cette application' };
      }
      const account: StaffAccount = { ...input, name: input.name.trim(), id: `stf-${Date.now()}`, active: true, createdAt: new Date() };
      setStaffAccounts((current) => [account, ...current]);
      record({
        action: AuditAction.ACCOUNT_CREATED,
        subject: account.name,
        after: `${STAFF_APPS[input.app].label} · ${staffRoleLabel(input.app, input.role)}`,
      });
      return OK;
    },
    [staffAccounts, record],
  );

  const deactivateStaffAccount = useCallback(
    (accountId: string): ActionResult => {
      const target = staffAccounts.find((a) => a.id === accountId);
      if (!target) return { ok: false, message: 'Compte introuvable' };
      setStaffAccounts((current) => current.map((a) => (a.id === accountId ? { ...a, active: false } : a)));
      record({ action: AuditAction.ACCOUNT_REVOKED, subject: target.name });
      return OK;
    },
    [staffAccounts, record],
  );

  const createEstablishment = useCallback(
    (input: NewEstablishment): ActionResult => {
      const problem = establishmentProblem(input);
      if (problem) return { ok: false, message: problem };
      const establishment: Establishment = {
        id: `est-${Date.now()}`,
        kind: input.kind,
        name: input.name.trim(),
        commune: input.commune.trim(),
        addressDescription: input.address.trim(),
        licenceNumber: '',
        ownerName: '',
        ownerPhone: input.phone,
        status: EstablishmentStatus.CANDIDAT,
        submittedAt: new Date(),
        documents: [],
        commissionBps: DEFAULT_COMMISSION_BPS,
        ordersLast30d: 0,
        volumeLast30d: gnf(0),
      };
      setEstablishments((current) => [establishment, ...current]);
      record({ action: AuditAction.ESTABLISHMENT_REVIEWED, subject: establishment.name, after: 'Candidature enregistrée' });
      return OK;
    },
    [record],
  );

  const value = useMemo(
    () => ({
      establishments,
      payouts,
      accounts,
      audit,
      establishmentById,
      reviewDossier: async (...args: Parameters<typeof reviewDossier>) => reviewDossier(...args),
      verifyDocument: async (...args: Parameters<typeof verifyDocument>) => verifyDocument(...args),
      activate: async (...args: Parameters<typeof activate>) => activate(...args),
      refuse: async (...args: Parameters<typeof refuse>) => refuse(...args),
      suspend: async (...args: Parameters<typeof suspend>) => suspend(...args),
      reinstate: async (...args: Parameters<typeof reinstate>) => reinstate(...args),
      terminate: async (...args: Parameters<typeof terminate>) => terminate(...args),
      setCommission: async (...args: Parameters<typeof setCommission>) => setCommission(...args),
      sendPayout: async (...args: Parameters<typeof sendPayout>) => sendPayout(...args),
      createAccount: async (...args: Parameters<typeof createAccount>) => createAccount(...args),
      changeRole: async (...args: Parameters<typeof changeRole>) => changeRole(...args),
      revokeAccount: async (...args: Parameters<typeof revokeAccount>) => revokeAccount(...args),
      staffAccounts,
      insurers: MOCK_INSURERS,
      createStaffAccount: async (input: NewStaffAccount) => createStaffAccount(input),
      deactivateStaffAccount: async (id: string) => deactivateStaffAccount(id),
      createEstablishment: async (input: NewEstablishment) => createEstablishment(input),
    }),
    [
      establishments,
      payouts,
      accounts,
      audit,
      establishmentById,
      reviewDossier,
      verifyDocument,
      activate,
      refuse,
      suspend,
      reinstate,
      terminate,
      setCommission,
      sendPayout,
      createAccount,
      changeRole,
      revokeAccount,
      staffAccounts,
      createStaffAccount,
      deactivateStaffAccount,
      createEstablishment,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Mock unless `NEXT_PUBLIC_API_URL` is set; then the backend (FRONTEND-API §4.8). */
export function StoreProvider({ children }: { children: React.ReactNode }) {
  return USE_BACKEND ? <BackendStoreProvider>{children}</BackendStoreProvider> : <MockStoreProvider>{children}</MockStoreProvider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside a StoreProvider');
  return value;
}
