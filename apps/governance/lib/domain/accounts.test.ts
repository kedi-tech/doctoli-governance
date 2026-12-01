import { describe, expect, it } from 'vitest';
import {
  PlatformRole,
  can,
  checkCanGrant,
  checkNotLastOwner,
  checkNotSelf,
  type PlatformAccount,
} from './accounts';

function account(id: string, name: string, role: PlatformRole, revoked = false): PlatformAccount {
  return {
    id,
    name,
    role,
    phone: '+224620000000',
    createdAt: new Date('2026-01-01'),
    revokedAt: revoked ? new Date('2026-06-01') : undefined,
  };
}

describe('governance accounts', () => {
  it('lets only owners grant the owner role', () => {
    expect(checkCanGrant(PlatformRole.ADMINISTRATEUR, PlatformRole.PROPRIETAIRE).allowed).toBe(false);
    expect(checkCanGrant(PlatformRole.LECTEUR, PlatformRole.PROPRIETAIRE).allowed).toBe(false);
    expect(checkCanGrant(PlatformRole.PROPRIETAIRE, PlatformRole.PROPRIETAIRE).allowed).toBe(true);
    expect(checkCanGrant(PlatformRole.ADMINISTRATEUR, PlatformRole.LECTEUR).allowed).toBe(true);
  });

  it('refuses touching the only active owner', () => {
    const accounts = [
      account('a', 'Diaby Ibrahim', PlatformRole.PROPRIETAIRE),
      account('b', 'Sekou Keita', PlatformRole.ADMINISTRATEUR),
    ];
    expect(checkNotLastOwner(accounts, 'a').allowed).toBe(false);
    expect(checkNotLastOwner(accounts, 'b').allowed).toBe(true);
  });

  it('does not count a revoked owner as a remaining owner', () => {
    const accounts = [
      account('a', 'Diaby Ibrahim', PlatformRole.PROPRIETAIRE),
      account('b', 'Aliou Diallo', PlatformRole.PROPRIETAIRE, true),
    ];
    expect(checkNotLastOwner(accounts, 'a').allowed).toBe(false);
  });

  it('allows touching an owner when another active owner remains', () => {
    const accounts = [
      account('a', 'Diaby Ibrahim', PlatformRole.PROPRIETAIRE),
      account('b', 'Jean Claude Kolie', PlatformRole.PROPRIETAIRE),
    ];
    expect(checkNotLastOwner(accounts, 'a').allowed).toBe(true);
  });

  it('refuses editing your own account', () => {
    expect(checkNotSelf('a', 'a').allowed).toBe(false);
    expect(checkNotSelf('a', 'b').allowed).toBe(true);
  });

  it('keeps the lecteur read-only and commission changes owner-only', () => {
    expect(can(PlatformRole.LECTEUR, 'establishment.activate')).toBe(false);
    expect(can(PlatformRole.ADMINISTRATEUR, 'commission.change')).toBe(false);
    expect(can(PlatformRole.PROPRIETAIRE, 'commission.change')).toBe(true);
  });
});
