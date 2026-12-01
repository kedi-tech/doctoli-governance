import { describe, expect, it } from 'vitest';
import { gnf, type Bps } from '@doctoli/domain/money';
import {
  EstablishmentKind,
  EstablishmentStatus,
  InvalidTransitionError,
  assertTransition,
  canTransition,
  checkActivation,
  isTerminalStatus,
  isTrading,
  kindLabel,
  requiredDocuments,
  type Establishment,
} from './governance';

const ALL_STATUSES = Object.values(EstablishmentStatus);

function establishment(kind: EstablishmentKind, verified: number): Establishment {
  const required = requiredDocuments(kind);
  return {
    id: 'e1',
    kind,
    name: 'Etablissement Test',
    commune: 'Kaloum',
    addressDescription: 'Pres du marche',
    licenceNumber: 'L-001',
    ownerName: 'Mamadou Saliou Diallo',
    ownerPhone: '+224620000000',
    status: EstablishmentStatus.EN_VERIFICATION,
    submittedAt: new Date('2026-01-01'),
    documents: required.map((docKind, i) => ({
      kind: docKind,
      verifiedAt: i < verified ? new Date('2026-01-02') : undefined,
    })),
    commissionBps: 1200 as Bps,
    ordersLast30d: 0,
    volumeLast30d: gnf(0),
  };
}

describe('establishment lifecycle', () => {
  it('refuses every move out of a terminal status', () => {
    const terminal = ALL_STATUSES.filter(isTerminalStatus);
    expect(terminal.length).toBeGreaterThan(0);
    for (const from of terminal) {
      for (const to of ALL_STATUSES) {
        expect(canTransition(from, to), `${from} -> ${to}`).toBe(false);
        expect(() => assertTransition(from, to)).toThrow(InvalidTransitionError);
      }
    }
  });

  it('treats refuse and resilie as terminal, and nothing else', () => {
    expect(ALL_STATUSES.filter(isTerminalStatus).sort()).toEqual(['refuse', 'resilie']);
  });

  it('allows the documented happy path and reversible suspension', () => {
    expect(canTransition('candidat', 'en_verification')).toBe(true);
    expect(canTransition('en_verification', 'actif')).toBe(true);
    expect(canTransition('actif', 'suspendu')).toBe(true);
    expect(canTransition('suspendu', 'actif')).toBe(true);
  });

  it('does not let a candidate skip verification', () => {
    expect(canTransition('candidat', 'actif')).toBe(false);
  });

  it('only trades while active', () => {
    expect(ALL_STATUSES.filter(isTrading)).toEqual(['actif']);
  });
});

describe('checkActivation', () => {
  for (const kind of Object.values(EstablishmentKind)) {
    it(`blocks a ${kind} while any required document is unverified`, () => {
      const required = requiredDocuments(kind);
      for (let verified = 0; verified < required.length; verified++) {
        const result = checkActivation(establishment(kind, verified));
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.missing).toHaveLength(required.length - verified);
      }
    });

    it(`allows a ${kind} once every required document is verified`, () => {
      expect(checkActivation(establishment(kind, requiredDocuments(kind).length)).ok).toBe(true);
    });
  }

  it('blocks when a required document is absent from the dossier entirely', () => {
    const e = establishment(EstablishmentKind.PHARMACIE, 4);
    e.documents = e.documents.slice(1);
    expect(checkActivation(e).ok).toBe(false);
  });

  it('demands the Ordre for pharmacies and the sanitary authorisation for clinics', () => {
    expect(requiredDocuments('pharmacie')).toContain('ordre_pharmaciens');
    expect(requiredDocuments('pharmacie')).not.toContain('autorisation_sanitaire');
    expect(requiredDocuments('clinique')).toContain('autorisation_sanitaire');
    expect(requiredDocuments('clinique')).not.toContain('ordre_pharmaciens');
  });

  it('asks a hospital for exactly the documents a clinic gives', () => {
    expect(EstablishmentKind.HOPITAL).toBe('hopital');
    expect(requiredDocuments(EstablishmentKind.HOPITAL)).toEqual(
      requiredDocuments(EstablishmentKind.CLINIQUE),
    );
  });
});

describe('kindLabel', () => {
  it('names each kind in French', () => {
    expect(kindLabel(EstablishmentKind.PHARMACIE)).toBe('Pharmacie');
    expect(kindLabel(EstablishmentKind.CLINIQUE)).toBe('Clinique');
    expect(kindLabel(EstablishmentKind.HOPITAL)).toBe('Hôpital');
  });
});
