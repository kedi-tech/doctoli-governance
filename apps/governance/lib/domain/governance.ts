/**
 * Establishments, and the lifecycle an establishment goes through.
 *
 * This console is the one place a pharmacy or a clinic becomes able to trade on
 * DÔCTÔLI at all, so the interesting thing here is not the record — it is the
 * gate. An establishment that is `ACTIVE` can receive prescriptions, take
 * money and be handed a patient's medicine; getting there is a decision
 * somebody signs their name to, and it is modelled as a state machine for the
 * same reason the order lifecycle is: a status invented later means backfilling
 * every establishment already in the register.
 *
 * Note what is *not* in this file. An establishment record carries counts and
 * volumes, never the orders behind them and never a patient. This console holds no patient logistics at all (daily operations belong to the Ops
 * console), and the register, the ledger and the commission are
 * settled on aggregates alone. Deciding who may trade never requires knowing
 * who they served.
 */

import type { Bps, Gnf } from '@doctoli/domain/money';

export const EstablishmentKind = {
  PHARMACIE: 'pharmacie',
  CLINIQUE: 'clinique',
  /** A hospital is held to the same dossier as a clinic. */
  HOPITAL: 'hopital',
} as const;

export type EstablishmentKind = (typeof EstablishmentKind)[keyof typeof EstablishmentKind];

const KIND_LABELS: Record<EstablishmentKind, string> = {
  pharmacie: 'Pharmacie',
  clinique: 'Clinique',
  hopital: 'Hôpital',
};

export function kindLabel(kind: EstablishmentKind): string {
  return KIND_LABELS[kind];
}

export const EstablishmentStatus = {
  /** Dossier submitted, nobody has looked at it yet. */
  CANDIDAT: 'candidat',
  /** Somebody is checking the documents. */
  EN_VERIFICATION: 'en_verification',
  /** Trading. Can receive orders, take payment, be paid out. */
  ACTIF: 'actif',
  /** Temporarily stopped. Existing orders finish; no new ones arrive. */
  SUSPENDU: 'suspendu',
  /** Application refused. Terminal. */
  REFUSE: 'refuse',
  /** Left the platform, or was removed for good. Terminal. */
  RESILIE: 'resilie',
} as const;

export type EstablishmentStatus =
  (typeof EstablishmentStatus)[keyof typeof EstablishmentStatus];

/**
 * Which statuses may follow which. Anything not listed is rejected outright —
 * this console is the server for these records, and it moves them through this
 * map or not at all.
 */
const TRANSITIONS: Record<EstablishmentStatus, readonly EstablishmentStatus[]> = {
  candidat: ['en_verification', 'refuse'],
  // Verification can go back to `candidat` when a document is sent back for
  // correction — a refusal should mean "no", not "you attached the wrong PDF".
  en_verification: ['actif', 'candidat', 'refuse'],
  actif: ['suspendu', 'resilie'],
  // A suspension is meant to be reversible; that is the whole difference
  // between it and termination.
  suspendu: ['actif', 'resilie'],
  refuse: [],
  resilie: [],
} as const;

export function canTransition(from: EstablishmentStatus, to: EstablishmentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isTerminalStatus(status: EstablishmentStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: EstablishmentStatus,
    readonly to: EstablishmentStatus,
  ) {
    super(`Cannot move an establishment from ${from} to ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export function assertTransition(from: EstablishmentStatus, to: EstablishmentStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

const STATUS_LABELS: Record<EstablishmentStatus, string> = {
  candidat: 'Candidature',
  en_verification: 'En vérification',
  actif: 'Actif',
  suspendu: 'Suspendu',
  refuse: 'Refusé',
  resilie: 'Résilié',
};

export function statusLabel(status: EstablishmentStatus): string {
  return STATUS_LABELS[status];
}

/** Whether this establishment may currently receive orders. */
export function isTrading(status: EstablishmentStatus): boolean {
  return status === EstablishmentStatus.ACTIF;
}

/* ------------------------------------------------------------- documents */

/**
 * The dossier.
 *
 * Which documents are mandatory depends on what is being registered: a
 * pharmacy needs the pharmacist's own registration with the Ordre, a clinic
 * needs its operating authorisation. Getting this wrong in the permissive
 * direction means a establishment dispensing medicine on a licence nobody
 * checked, so the requirement lives in the domain and the screen reads it.
 */
export const DocumentKind = {
  REGISTRE_COMMERCE: 'registre_commerce',
  /** Ordre des pharmaciens registration. Pharmacies only. */
  ORDRE_PHARMACIENS: 'ordre_pharmaciens',
  /** Ministry operating authorisation. Clinics only. */
  AUTORISATION_SANITAIRE: 'autorisation_sanitaire',
  PIECE_IDENTITE_GERANT: 'piece_identite_gerant',
  RIB_MOBILE_MONEY: 'rib_mobile_money',
} as const;

export type DocumentKind = (typeof DocumentKind)[keyof typeof DocumentKind];

const DOCUMENT_LABELS: Record<DocumentKind, string> = {
  registre_commerce: 'Registre du commerce',
  ordre_pharmaciens: 'Inscription à l’Ordre des pharmaciens',
  autorisation_sanitaire: 'Autorisation sanitaire d’exploitation',
  piece_identite_gerant: 'Pièce d’identité du gérant',
  rib_mobile_money: 'Compte Mobile Money de règlement',
};

export function documentLabel(kind: DocumentKind): string {
  return DOCUMENT_LABELS[kind];
}

export type DossierDocument = {
  kind: DocumentKind;
  /** Set once somebody has actually opened it and said it is genuine. */
  verifiedAt?: Date;
  verifiedBy?: string;
  note?: string;
};

export function requiredDocuments(kind: EstablishmentKind): DocumentKind[] {
  const common: DocumentKind[] = [
    DocumentKind.REGISTRE_COMMERCE,
    DocumentKind.PIECE_IDENTITE_GERANT,
    DocumentKind.RIB_MOBILE_MONEY,
  ];
  return kind === EstablishmentKind.PHARMACIE
    ? [...common, DocumentKind.ORDRE_PHARMACIENS]
    : [...common, DocumentKind.AUTORISATION_SANITAIRE];
}

/* --------------------------------------------------------- establishment */

export type Establishment = {
  id: string;
  kind: EstablishmentKind;
  name: string;
  /** Commune of Conakry, e.g. "Kaloum". */
  commune: string;
  addressDescription: string;
  licenceNumber: string;
  ownerName: string;
  ownerPhone: string;
  status: EstablishmentStatus;
  submittedAt: Date;
  decidedAt?: Date;
  decidedBy?: string;
  /** Why it was refused, suspended or terminated. */
  statusReason?: string;
  documents: DossierDocument[];
  /** What DÔCTÔLI takes, in basis points. See `domain/billing`. */
  commissionBps: Bps;
  /** Rolling 30-day figures, for the register. Aggregates only. */
  ordersLast30d: number;
  volumeLast30d: Gnf;
};

/**
 * Whether this establishment may be activated, and if not, precisely what is
 * missing.
 *
 * Returns the outstanding documents rather than a boolean because "vous ne
 * pouvez pas activer" sends somebody hunting through a dossier, while "il
 * manque l'inscription à l'Ordre" is a task. The check is the same one the
 * store runs on the write, so the screen cannot offer an activation the store
 * will refuse.
 */
export type ActivationCheck = { ok: true } | { ok: false; missing: DocumentKind[] };

export function checkActivation(establishment: Establishment): ActivationCheck {
  const required = requiredDocuments(establishment.kind);
  const missing = required.filter((kind) => {
    const document = establishment.documents.find((d) => d.kind === kind);
    return !document?.verifiedAt;
  });
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}

export function verifiedCount(establishment: Establishment): {
  verified: number;
  required: number;
} {
  const required = requiredDocuments(establishment.kind);
  const verified = required.filter(
    (kind) => establishment.documents.find((d) => d.kind === kind)?.verifiedAt,
  ).length;
  return { verified, required: required.length };
}

/* ---------------------------------------------------------------- format */

export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
