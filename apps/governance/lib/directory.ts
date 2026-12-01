/**
 * Who may sign into the governance console.
 *
 * Same credential model as the rest of the platform: the account is a person,
 * authenticated by their own number and a one-time code. There is no shared
 * "direction@doctoli" login, and that matters more here than anywhere else on
 * the platform — every entry in the journal names an account, and a shared
 * account is a name nobody has to answer for.
 *
 * Stands in for the staff registry the real API will own. This is the seed the
 * store starts from; accounts created or revoked in the console live there,
 * because they change during a session and this list does not.
 */

import { PlatformRole, type PlatformAccount } from '@/lib/domain/accounts';

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

export const SEED_ACCOUNTS: PlatformAccount[] = [
  {
    id: 'pf-sylla',
    phone: '628001122',
    name: 'Mamadou Sylla',
    role: PlatformRole.PROPRIETAIRE,
    createdAt: daysAgo(420),
  },
  {
    id: 'pf-bangoura',
    phone: '622556677',
    name: 'Aminata Bangoura',
    role: PlatformRole.ADMINISTRATEUR,
    createdAt: daysAgo(210),
  },
  {
    id: 'pf-camara',
    phone: '664332211',
    name: 'Ousmane Camara',
    role: PlatformRole.LECTEUR,
    createdAt: daysAgo(95),
  },
  {
    id: 'pf-toure',
    phone: '621887766',
    name: 'Hadja Fanta Touré',
    role: PlatformRole.ADMINISTRATEUR,
    createdAt: daysAgo(60),
    revokedAt: daysAgo(3),
    revokedBy: 'Mamadou Sylla',
  },
];

/**
 * Resolves a number to an account.
 *
 * A revoked account resolves to nothing at all rather than to a signed-out
 * user: the number is no longer an account here, and saying "compte révoqué"
 * to whoever is holding that SIM tells them more about the platform than they
 * are owed.
 */
export function findAccountByPhone(phone: string): PlatformAccount | undefined {
  return SEED_ACCOUNTS.find((account) => account.phone === phone && !account.revokedAt);
}

export function findAccountById(id: string): PlatformAccount | undefined {
  return SEED_ACCOUNTS.find((account) => account.id === id && !account.revokedAt);
}
