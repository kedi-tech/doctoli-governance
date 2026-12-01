/**
 * Accounts in the other DÔCTÔLI apps, created from governance.
 *
 * A pharmacist, a doctor, a courier, an ops agent or an insurer's staff
 * member signs in with their phone, and the account must exist first: there
 * is no self-registration outside the patient app (FRONTEND-API §2.2). The
 * roles are the server's own names (§1, demo accounts), so they are sent as is.
 *
 * Pure TypeScript, no React, so it runs under vitest.
 */

import type { EstablishmentKind } from './governance';

export const StaffApp = {
  PHARMACY: 'pharmacy',
  CLINIC: 'clinic',
  COURIER: 'courier',
  OPS: 'ops',
  INSURER: 'insurer',
} as const;

export type StaffApp = (typeof StaffApp)[keyof typeof StaffApp];

export type StaffRoleOption = { role: string; label: string };

type AppSpec = {
  label: string;
  roles: StaffRoleOption[];
  /** The kinds of establishment an account of this app belongs to; none when it has no establishment. */
  establishmentKinds?: EstablishmentKind[];
  /** True when the account belongs to an insurer. */
  needsInsurer?: boolean;
};

export const STAFF_APPS: Record<StaffApp, AppSpec> = {
  pharmacy: {
    label: 'Pharmacie (comptoir)',
    roles: [{ role: 'pharmacien', label: 'Pharmacien' }],
    establishmentKinds: ['pharmacie'],
  },
  clinic: {
    label: 'Clinique / hôpital',
    roles: [
      { role: 'medecin', label: 'Médecin' },
      { role: 'accueil', label: 'Accueil' },
    ],
    establishmentKinds: ['clinique', 'hopital'],
  },
  courier: {
    label: 'Coursier',
    roles: [{ role: 'coursier', label: 'Coursier' }],
  },
  ops: {
    label: 'Exploitation',
    roles: [
      { role: 'AGENT', label: 'Agent' },
      { role: 'SUPERVISEUR', label: 'Superviseur' },
    ],
  },
  insurer: {
    label: 'Assureur',
    roles: [
      { role: 'agent_sinistres', label: 'Agent de sinistres' },
      { role: 'admin_assureur', label: 'Administrateur assureur' },
    ],
    needsInsurer: true,
  },
};

export const STAFF_APP_ORDER: StaffApp[] = ['pharmacy', 'clinic', 'courier', 'ops', 'insurer'];

export type StaffAccount = {
  id: string;
  app: StaffApp;
  role: string;
  name: string;
  phone: string;
  establishmentId?: string;
  insurerId?: string;
  active: boolean;
  createdAt: Date;
};

export type NewStaffAccount = {
  app: StaffApp;
  role: string;
  name: string;
  phone: string;
  establishmentId?: string;
  insurerId?: string;
};

export function staffRoleLabel(app: StaffApp, role: string): string {
  return STAFF_APPS[app].roles.find((r) => r.role === role)?.label ?? role;
}

/** What is missing before the account can be created, in French; null when complete. */
export function staffAccountProblem(input: NewStaffAccount): string | null {
  const spec = STAFF_APPS[input.app];
  if (!input.name.trim()) return 'Le nom complet est obligatoire.';
  if (!/^6\d{8}$/.test(input.phone)) return 'Numéro invalide : 9 chiffres commençant par 6.';
  if (!spec.roles.some((r) => r.role === input.role)) return 'Choisissez un rôle.';
  if (spec.establishmentKinds && !input.establishmentId) return 'Choisissez l’établissement de rattachement.';
  if (spec.needsInsurer && !input.insurerId) return 'Choisissez l’assureur de rattachement.';
  return null;
}

/* ------------------------------------------------------------ establishments */

export type NewEstablishment = {
  kind: EstablishmentKind;
  name: string;
  commune: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
};

/** Conakry's centre, the default pin until the real one is entered. */
export const CONAKRY = { lat: 9.537, lng: -13.6773 } as const;

export const COMMUNES = ['Kaloum', 'Dixinn', 'Matam', 'Ratoma', 'Matoto'] as const;

export function establishmentProblem(input: NewEstablishment): string | null {
  if (!input.name.trim()) return 'Le nom est obligatoire.';
  if (!input.commune.trim()) return 'La commune est obligatoire.';
  if (!input.address.trim()) return 'L’adresse est obligatoire.';
  if (!/^6\d{8}$/.test(input.phone.replace(/\D/g, '').replace(/^224/, ''))) {
    return 'Téléphone invalide : 9 chiffres commençant par 6.';
  }
  if (!Number.isFinite(input.lat) || input.lat < -90 || input.lat > 90) return 'Latitude invalide.';
  if (!Number.isFinite(input.lng) || input.lng < -180 || input.lng > 180) return 'Longitude invalide.';
  return null;
}
