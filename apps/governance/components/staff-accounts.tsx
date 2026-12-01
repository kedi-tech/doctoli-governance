'use client';

import { UserPlus, UserX } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@doctoli/console-ui/badge';
import { Button } from '@doctoli/console-ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@doctoli/console-ui/dialog';
import { Input } from '@doctoli/console-ui/input';
import { Label } from '@doctoli/console-ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@doctoli/console-ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@doctoli/console-ui/table';
import { can } from '@/lib/domain/accounts';
import { formatDate } from '@/lib/domain/governance';
import {
  STAFF_APP_ORDER,
  STAFF_APPS,
  staffAccountProblem,
  staffRoleLabel,
  type StaffAccount,
  type StaffApp,
} from '@/lib/domain/staff';
import { formatPhone, useAccount } from '@/lib/session';
import { useStore } from '@/lib/store';

/**
 * The accounts people use to sign in to the other apps: pharmacists, doctors
 * and reception, couriers, ops agents, insurer staff. Created here because
 * none of those apps lets anyone register themselves.
 */
export function StaffAccountsSection() {
  const { staffAccounts, establishments, insurers, deactivateStaffAccount } = useStore();
  const me = useAccount();
  const [open, setOpen] = useState(false);
  const mayManage = can(me.role, 'account.manage');

  const attachment = (a: StaffAccount) =>
    a.establishmentId
      ? (establishments.find((e) => e.id === a.establishmentId)?.name ?? a.establishmentId)
      : a.insurerId
        ? (insurers.find((i) => i.id === a.insurerId)?.name ?? a.insurerId)
        : '—';

  return (
    <section className="mb-stack-lg">
      <div className="mb-stack-md flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-title-md text-on-surface">Comptes des applications</h2>
          <p className="text-body-sm text-muted-foreground">
            Pharmaciens, médecins et accueil, coursiers, exploitation, personnel des assureurs. Chacun se
            connecte avec son numéro et un code SMS.
          </p>
        </div>
        {mayManage && (
          <Button onClick={() => setOpen(true)}>
            <UserPlus className="size-4" />
            Nouveau compte d’application
          </Button>
        )}
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Compte</TableHead>
                <TableHead>Application · rôle</TableHead>
                <TableHead>Rattachement</TableHead>
                <TableHead>Depuis</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffAccounts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-body-sm text-muted-foreground py-6 text-center">
                    Aucun compte d’application pour l’instant.
                  </TableCell>
                </TableRow>
              )}
              {staffAccounts.map((a) => (
                <TableRow key={a.id} className={a.active ? undefined : 'opacity-60'}>
                  <TableCell>
                    <p className="text-body-md">{a.name}</p>
                    <p className="text-label-xs text-muted-foreground tabular mt-0.5 font-normal">
                      {formatPhone(a.phone)}
                    </p>
                  </TableCell>
                  <TableCell className="text-body-sm">
                    {STAFF_APPS[a.app].label} · {staffRoleLabel(a.app, a.role)}
                    {!a.active && (
                      <Badge variant="outline" className="ml-2">
                        Désactivé
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-body-sm">{attachment(a)}</TableCell>
                  <TableCell className="text-body-sm text-muted-foreground">{formatDate(a.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    {mayManage && a.active && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          const result = await deactivateStaffAccount(a.id);
                          if (result.ok) toast.success(`${a.name} désactivé`);
                          else toast.error(result.message);
                        }}
                      >
                        <UserX className="size-4" />
                        Désactiver
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <CreateStaffAccountDialog open={open} onOpenChange={setOpen} />
    </section>
  );
}

function CreateStaffAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { createStaffAccount, establishments, insurers } = useStore();
  const [app, setApp] = useState<StaffApp>('pharmacy');
  const [role, setRole] = useState(STAFF_APPS.pharmacy.roles[0]!.role);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [establishmentId, setEstablishmentId] = useState('');
  const [insurerId, setInsurerId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const spec = STAFF_APPS[app];
  const digits = phone.replace(/\D/g, '').replace(/^224/, '').slice(0, 9);
  const candidates = spec.establishmentKinds
    ? establishments.filter((e) => spec.establishmentKinds!.includes(e.kind) && e.status !== 'resilie' && e.status !== 'refuse')
    : [];
  const input = {
    app,
    role,
    name,
    phone: digits,
    establishmentId: spec.establishmentKinds ? establishmentId || undefined : undefined,
    insurerId: spec.needsInsurer ? insurerId || undefined : undefined,
  };
  const problem = staffAccountProblem(input);

  function chooseApp(next: StaffApp) {
    setApp(next);
    setRole(STAFF_APPS[next].roles[0]!.role);
    setEstablishmentId('');
    setInsurerId('');
    setError(null);
  }

  function reset() {
    setName('');
    setPhone('');
    setEstablishmentId('');
    setInsurerId('');
    setError(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau compte d’application</DialogTitle>
          <DialogDescription>
            La personne se connectera dans l’application choisie avec ce numéro et un code SMS.
          </DialogDescription>
        </DialogHeader>

        <div className="gap-stack-md flex flex-col">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-app">Application</Label>
            <Select value={app} onValueChange={(v) => v && chooseApp(v as StaffApp)}>
              <SelectTrigger id="staff-app">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAFF_APP_ORDER.map((a) => (
                  <SelectItem key={a} value={a}>
                    {STAFF_APPS[a].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-role">Rôle</Label>
            <Select value={role} onValueChange={(v) => v && setRole(v)}>
              <SelectTrigger id="staff-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {spec.roles.map((r) => (
                  <SelectItem key={r.role} value={r.role}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {spec.establishmentKinds && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-establishment">Établissement</Label>
              <Select value={establishmentId} onValueChange={(v) => setEstablishmentId(v ?? '')}>
                <SelectTrigger id="staff-establishment">
                  <SelectValue placeholder={candidates.length ? 'Choisir…' : 'Aucun établissement de ce type'} />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} · {e.commune}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {spec.needsInsurer && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="staff-insurer">Assureur</Label>
              <Select value={insurerId} onValueChange={(v) => setInsurerId(v ?? '')}>
                <SelectTrigger id="staff-insurer">
                  <SelectValue placeholder="Choisir…" />
                </SelectTrigger>
                <SelectContent>
                  {insurers.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-name">Nom complet</Label>
            <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="staff-phone">Téléphone</Label>
            <Input
              id="staff-phone"
              inputMode="tel"
              placeholder="6XX XX XX XX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-destructive text-body-sm">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={!!problem || busy}
            title={problem ?? undefined}
            onClick={async () => {
              setBusy(true);
              const result = await createStaffAccount(input);
              setBusy(false);
              if (!result.ok) return setError(result.message);
              toast.success(`Compte créé : ${name.trim()}`, {
                description: `${spec.label} · ${staffRoleLabel(app, role)}`,
              });
              reset();
              onOpenChange(false);
            }}
          >
            Créer le compte
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
