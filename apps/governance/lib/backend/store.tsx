'use client';

/**
 * The governance console's store against the backend (FRONTEND-API §4.8).
 *
 * Same `StoreValue` as the mock, so no screen changes. The register, the
 * current month's settlements, the governance accounts and the audit log are
 * read from the server, reloaded every 30 seconds and after each action. The
 * rules (reader is read-only, an administrator cannot name an owner nor touch
 * commissions, the last owner stays) are the server's; its French message is
 * what the user sees.
 *
 * The governance endpoints were not observable when this was written (no
 * governance login), so rows are read defensively.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { isApiError } from '@doctoli/api-client';
import { bps, gnf } from '@doctoli/domain/money';

import { PlatformRole, type PlatformAccount } from '@/lib/domain/accounts';
import { AuditAction, type AuditEntry } from '@/lib/domain/audit';
import { PayoutStatus, type Payout } from '@/lib/domain/billing';
import {
  DocumentKind,
  EstablishmentStatus,
  type DossierDocument,
  type Establishment,
} from '@/lib/domain/governance';
import { StoreContext, type ActionResult, type StoreValue } from '@/lib/store';
import { STAFF_APPS, type StaffAccount, type StaffApp } from '@/lib/domain/staff';

import { backend } from './client';

type Loose = Record<string, unknown>;

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const obj = (v: unknown): Loose | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Loose) : undefined);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : ((obj(v)?.items as unknown[] | undefined) ?? []));
const int = (v: unknown) => Math.max(0, Math.round(num(v) ?? 0));
const date = (v: unknown) => {
  const d = typeof v === 'string' ? new Date(v) : undefined;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

/* ------------------------------------------------------------------ roles */

const ROLE_FROM_SERVER: Record<string, PlatformRole> = {
  owner: PlatformRole.PROPRIETAIRE,
  administrator: PlatformRole.ADMINISTRATEUR,
  reader: PlatformRole.LECTEUR,
};
const ROLE_TO_SERVER: Record<PlatformRole, string> = {
  proprietaire: 'owner',
  administrateur: 'administrator',
  lecteur: 'reader',
};

export function platformRoleOf(serverRole: string): PlatformRole {
  return ROLE_FROM_SERVER[serverRole] ?? PlatformRole.LECTEUR;
}

/* ---------------------------------------------------------------- mappers */

const STATUSES = new Set<string>(Object.values(EstablishmentStatus));
const DOC_KINDS = new Set<string>(Object.values(DocumentKind));

/** Server document ids, per establishment and kind: a decision needs the id. */
type DocIds = Map<string, Map<string, string>>;

function toEstablishment(raw: unknown, docIds: DocIds): Establishment | null {
  const e = obj(raw);
  const id = e && str(e.id);
  if (!e || !id) return null;
  const kind = str(e.kind);
  const status = str(e.status) ?? 'candidat';
  const owner = obj(e.owner) ?? {};
  const stats = obj(e.stats) ?? obj(e.last30d) ?? {};
  const ids = new Map<string, string>();
  const documents = arr(e.documents).flatMap((d): DossierDocument[] => {
    const o = obj(d);
    const type = o && (str(o.type) ?? str(o.kind));
    if (!o || !type || !DOC_KINDS.has(type)) return [];
    if (str(o.id)) ids.set(type, str(o.id)!);
    const approved = o.status === 'approuve' || o.status === 'verifie' || o.approved === true || !!str(o.verifiedAt);
    return [
      {
        kind: type as DocumentKind,
        verifiedAt: approved ? (date(o.verifiedAt) ?? date(o.decidedAt) ?? new Date()) : undefined,
        verifiedBy: str(o.verifiedBy) ?? str(o.decidedBy),
        note: str(o.note),
      },
    ];
  });
  docIds.set(id, ids);
  return {
    id,
    kind: kind === 'clinique' || kind === 'hopital' ? kind : 'pharmacie',
    name: str(e.name) ?? id,
    commune: str(e.commune) ?? '',
    addressDescription: str(e.address) ?? '',
    licenceNumber: str(e.licenceNumber) ?? '',
    ownerName: str(owner.fullName) ?? str(e.ownerName) ?? '',
    ownerPhone: str(owner.phone) ?? str(e.ownerPhone) ?? str(e.phone) ?? '',
    status: (STATUSES.has(status) ? status : 'candidat') as Establishment['status'],
    submittedAt: date(e.submittedAt) ?? date(e.createdAt) ?? new Date(),
    decidedAt: date(e.decidedAt) ?? date(e.statusChangedAt),
    decidedBy: str(e.decidedBy),
    statusReason: str(e.statusReason) ?? str(e.reason),
    documents,
    commissionBps: bps(Math.min(10_000, int(e.commissionBps))),
    ordersLast30d: int(stats.orders ?? e.ordersLast30d),
    volumeLast30d: gnf(int(stats.volume ?? e.volumeLast30d)),
  };
}

const PAYOUT_STATUSES = new Set<string>(Object.values(PayoutStatus));

function toPayout(raw: unknown, names: Map<string, string>): Payout | null {
  const p = obj(raw);
  const id = p && str(p.id);
  if (!p || !id) return null;
  const establishmentId = str(p.establishmentId) ?? str(obj(p.establishment)?.id) ?? '';
  const status = str(p.status) ?? (date(p.paidAt) ? 'regle' : 'du');
  const volume = int(p.volume);
  const commission = int(p.commission);
  return {
    id,
    establishmentId,
    establishmentName: str(obj(p.establishment)?.name) ?? names.get(establishmentId) ?? establishmentId,
    period: str(p.period) ?? '',
    rateBps: bps(Math.min(10_000, int(p.commissionBps ?? p.rateBps))),
    settlement: {
      volume: gnf(volume),
      commission: gnf(commission),
      payout: gnf(int(p.payout ?? p.amount ?? volume - commission)),
    },
    status: (PAYOUT_STATUSES.has(status) ? status : status === 'paye' ? 'regle' : 'du') as Payout['status'],
    sentAt: date(p.paidAt) ?? date(p.sentAt),
  };
}

function toAccount(raw: unknown): PlatformAccount | null {
  const a = obj(raw);
  const id = a && str(a.id);
  if (!a || !id) return null;
  const inactive = a.active === false;
  return {
    id,
    phone: str(a.phone) ?? '',
    name: str(a.fullName) ?? str(a.name) ?? '',
    role: platformRoleOf(str(a.role) ?? ''),
    createdAt: date(a.createdAt) ?? new Date(),
    revokedAt: inactive ? (date(a.deactivatedAt) ?? date(a.updatedAt) ?? new Date()) : undefined,
    revokedBy: inactive ? str(a.deactivatedBy) : undefined,
  };
}

const STAFF_APP_NAMES = new Set<string>(Object.keys(STAFF_APPS));

function toStaffAccount(raw: unknown): StaffAccount | null {
  const a = obj(raw);
  const id = a && str(a.id);
  const app = a && str(a.app);
  if (!a || !id || !app || !STAFF_APP_NAMES.has(app)) return null;
  return {
    id,
    app: app as StaffApp,
    role: str(a.role) ?? '',
    name: str(a.fullName) ?? str(a.name) ?? '',
    phone: str(a.phone) ?? '',
    establishmentId: str(a.establishmentId) ?? str(obj(a.establishment)?.id),
    insurerId: str(a.insurerId) ?? str(obj(a.insurer)?.id),
    active: a.active !== false,
    createdAt: date(a.createdAt) ?? new Date(),
  };
}

const ACTIONS = new Set<string>(Object.values(AuditAction));

function toAuditEntry(raw: unknown): AuditEntry | null {
  const e = obj(raw);
  const id = e && str(e.id);
  if (!e || !id) return null;
  const action = str(e.action) ?? '';
  const actor = obj(e.actor);
  return {
    id,
    at: date(e.at) ?? date(e.createdAt) ?? new Date(),
    actor: str(actor?.fullName) ?? str(e.actorName) ?? str(e.actorId) ?? '',
    // Server actions outside the console's vocabulary are shown as reviews.
    action: (ACTIONS.has(action) ? action : AuditAction.ESTABLISHMENT_REVIEWED) as AuditEntry['action'],
    subject: str(e.subjectName) ?? str(e.subjectId) ?? '',
    reason: str(e.reason),
    before: typeof e.before === 'string' ? e.before : e.before !== undefined ? JSON.stringify(e.before) : undefined,
    after: typeof e.after === 'string' ? e.after : e.after !== undefined ? JSON.stringify(e.after) : undefined,
  };
}

/* ------------------------------------------------------------------ store */

const RELOAD_MS = 30_000;

const currentPeriod = () => new Date().toISOString().slice(0, 7);

export function BackendStoreProvider({ children }: { children: React.ReactNode }) {
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>([]);
  const [insurers, setInsurers] = useState<{ id: string; name: string }[]>([]);
  const [docIds] = useState<DocIds>(() => new Map());

  const reload = useCallback(async () => {
    const { http } = backend;
    const [list, settlements, accountRows, auditRows] = await Promise.all([
      http.get<unknown>('/governance/establishments').catch(() => undefined),
      http.get<unknown>('/governance/settlements', { query: { period: currentPeriod() } }).catch(() => undefined),
      http.get<unknown>('/governance/accounts').catch(() => undefined),
      http.get<unknown>('/governance/audit', { query: { limit: 200, offset: 0 } }).catch(() => undefined),
    ]);
    if (list !== undefined) {
      // The list may omit the dossier; read each establishment's detail for it.
      const details = await Promise.all(
        arr(list).map((row) => {
          const id = str(obj(row)?.id);
          if (!id || arr(obj(row)?.documents).length > 0) return row;
          return http.get<unknown>(`/governance/establishments/${encodeURIComponent(id)}`).catch(() => row);
        }),
      );
      const mapped = details.flatMap((d) => toEstablishment(d, docIds) ?? []);
      setEstablishments(mapped);
      const names = new Map(mapped.map((e) => [e.id, e.name]));
      if (settlements !== undefined) setPayouts(arr(settlements).flatMap((p) => toPayout(p, names) ?? []));
    }
    if (accountRows !== undefined) {
      const rows = arr(accountRows);
      setAccounts(rows.filter((a) => str(obj(a)?.app) === 'governance' || !str(obj(a)?.app)).flatMap((a) => toAccount(a) ?? []));
      setStaffAccounts(
        rows
          .flatMap((a) => toStaffAccount(a) ?? [])
          .sort((p, q) => q.createdAt.getTime() - p.createdAt.getTime()),
      );
    }
    const insurerRows = await http.get<unknown>('/insurers', { auth: false }).catch(() => undefined);
    if (insurerRows !== undefined) {
      setInsurers(
        arr(insurerRows).flatMap((i) => {
          const o = obj(i);
          const id = o && str(o.id);
          return o && id ? [{ id, name: str(o.name) ?? id }] : [];
        }),
      );
    }
    if (auditRows !== undefined) setAudit(arr(auditRows).flatMap((a) => toAuditEntry(a) ?? []));
  }, [docIds]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- an external load: state is set once the server answers
    void reload();
    const timer = setInterval(() => void reload(), RELOAD_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const act = useCallback(
    async (fn: () => Promise<unknown>): Promise<ActionResult> => {
      try {
        await fn();
      } catch (error) {
        if (isApiError(error)) return { ok: false, message: error.message };
        if (error instanceof Error) return { ok: false, message: error.message };
        throw error;
      }
      await reload();
      return { ok: true };
    },
    [reload],
  );

  const value = useMemo<StoreValue>(() => {
    const { http } = backend;
    const est = (id: string) => `/governance/establishments/${encodeURIComponent(id)}`;
    const setStatus = (id: string, status: string, reason?: string) =>
      act(() => http.post(`${est(id)}/status`, { status, reason }));
    return {
      establishments,
      payouts,
      accounts,
      audit,
      establishmentById: (id) => establishments.find((e) => e.id === id),
      // Opening a dossier is a read on the server; nothing to record.
      reviewDossier: async () => ({ ok: true }),
      verifyDocument: (id, kind) =>
        act(async () => {
          let docId = docIds.get(id)?.get(kind);
          if (!docId) {
            // Checked on paper by the reviewer: record the document (no file),
            // then approve it, so the dossier can be completed from here.
            const created = await http.post<{ id?: string; document?: { id?: string } }>(`${est(id)}/documents`, {
              type: kind,
            });
            docId = created?.id ?? created?.document?.id;
            if (!docId) throw new Error('Document enregistré, mais sans identifiant : rechargez la page.');
          }
          await http.post(`${est(id)}/documents/${encodeURIComponent(docId)}/decision`, { approved: true });
        }),
      activate: (id) => setStatus(id, 'actif'),
      refuse: (id, reason) => setStatus(id, 'refuse', reason),
      suspend: (id, reason) => setStatus(id, 'suspendu', reason),
      reinstate: (id, reason) => setStatus(id, 'actif', reason),
      terminate: (id, reason) => setStatus(id, 'resilie', reason),
      setCommission: (id, rateBps) => act(() => http.put(`${est(id)}/commission`, { commissionBps: rateBps })),
      sendPayout: (payoutId) => act(() => http.post(`/governance/settlements/${encodeURIComponent(payoutId)}/paid`)),
      createAccount: ({ name, phone, role }) =>
        act(() =>
          http.post('/governance/accounts', { phone, app: 'governance', role: ROLE_TO_SERVER[role], fullName: name }),
        ),
      changeRole: (accountId, role) =>
        act(() => http.patch(`/governance/accounts/${encodeURIComponent(accountId)}`, { role: ROLE_TO_SERVER[role] })),
      staffAccounts,
      insurers,
      createStaffAccount: (input) =>
        act(() =>
          http.post('/governance/accounts', {
            phone: input.phone,
            app: input.app,
            role: input.role,
            fullName: input.name.trim(),
            establishmentId: input.establishmentId,
            insurerId: input.insurerId,
          }),
        ),
      deactivateStaffAccount: (accountId) =>
        act(() => http.patch(`/governance/accounts/${encodeURIComponent(accountId)}`, { active: false })),
      createEstablishment: (input) =>
        act(() =>
          http.post('/governance/establishments', {
            kind: input.kind,
            name: input.name.trim(),
            commune: input.commune.trim(),
            address: input.address.trim(),
            phone: input.phone.replace(/\D/g, '').replace(/^224/, ''),
            lat: input.lat,
            lng: input.lng,
            specialties: [],
            // Default opening hours; edited later on the establishment's side.
            weeklyHours: { lun: '08:00-20:00', mar: '08:00-20:00', mer: '08:00-20:00', jeu: '08:00-20:00', ven: '08:00-20:00', sam: '09:00-18:00' },
          }),
        ),
      revokeAccount: (accountId) =>
        act(() => http.patch(`/governance/accounts/${encodeURIComponent(accountId)}`, { active: false })),
    };
  }, [establishments, payouts, accounts, audit, staffAccounts, insurers, act, docIds]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
