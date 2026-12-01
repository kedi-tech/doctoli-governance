import { describe, expect, it } from 'vitest';

import { establishmentProblem, staffAccountProblem, staffRoleLabel } from './staff';

const base = { app: 'pharmacy' as const, role: 'pharmacien', name: 'Sekou Keita', phone: '621000009' };

describe('staffAccountProblem', () => {
  it('accepts a complete pharmacist account', () => {
    expect(staffAccountProblem({ ...base, establishmentId: 'pha-dixinn' })).toBeNull();
  });

  it('requires the establishment for pharmacy and clinic accounts', () => {
    expect(staffAccountProblem(base)).toMatch(/établissement/);
    expect(staffAccountProblem({ ...base, app: 'clinic', role: 'medecin' })).toMatch(/établissement/);
  });

  it('requires the insurer for insurer staff, and nothing for couriers or ops', () => {
    expect(staffAccountProblem({ ...base, app: 'insurer', role: 'admin_assureur' })).toMatch(/assureur/);
    expect(staffAccountProblem({ ...base, app: 'courier', role: 'coursier' })).toBeNull();
    expect(staffAccountProblem({ ...base, app: 'ops', role: 'SUPERVISEUR' })).toBeNull();
  });

  it('refuses a role from another app, a bad phone or a blank name', () => {
    expect(staffAccountProblem({ ...base, role: 'medecin', establishmentId: 'x' })).toMatch(/rôle/);
    expect(staffAccountProblem({ ...base, phone: '521000009', establishmentId: 'x' })).toMatch(/Numéro/);
    expect(staffAccountProblem({ ...base, name: '  ', establishmentId: 'x' })).toMatch(/nom/);
  });

  it('labels the server role names in French', () => {
    expect(staffRoleLabel('ops', 'SUPERVISEUR')).toBe('Superviseur');
    expect(staffRoleLabel('clinic', 'accueil')).toBe('Accueil');
  });
});

describe('establishmentProblem', () => {
  const est = { kind: 'pharmacie' as const, name: 'Pharmacie Test', commune: 'Dixinn', address: 'Donka', phone: '+224 620 10 00 09', lat: 9.54, lng: -13.67 };

  it('accepts a complete establishment, phone with country code included', () => {
    expect(establishmentProblem(est)).toBeNull();
  });

  it('refuses a missing address and an impossible position', () => {
    expect(establishmentProblem({ ...est, address: '' })).toMatch(/adresse/);
    expect(establishmentProblem({ ...est, lat: Number.NaN })).toMatch(/Latitude/);
  });
});
