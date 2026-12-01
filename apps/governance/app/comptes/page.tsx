'use client';

import { Info, ShieldOff, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { DangerAction } from '@/components/danger-action';
import { Page, PageHeader } from '@doctoli/console-ui/page-header';
import { StaffAccountsSection } from '@/components/staff-accounts';
import { RoleBadge } from '@/components/status-badge';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@doctoli/console-ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@doctoli/console-ui/table';
import {
  PlatformRole,
  can,
  checkCanGrant,
  checkNotLastOwner,
  checkNotSelf,
  isActive,
  roleDescription,
  roleLabel,
  type PlatformAccount,
} from '@/lib/domain/accounts';
import { formatDate, formatDateTime } from '@/lib/domain/governance';
import { formatPhone, useAccount } from '@/lib/session';
import { useStore } from '@/lib/store';

const ROLES: PlatformRole[] = [
  PlatformRole.LECTEUR,
  PlatformRole.ADMINISTRATEUR,
  PlatformRole.PROPRIETAIRE,
];

export default function AccountsPage() {
  const { accounts } = useStore();
  const account = useAccount();
  const [createOpen, setCreateOpen] = useState(false);

  const mayManage = can(account.role, 'account.manage');
  const active = accounts.filter(isActive);
  const revoked = accounts.filter((a) => !isActive(a));

  return (
    <Page>
      <PageHeader
        title="Comptes plateforme"
        description="Qui peut entrer dans cette console, et jusqu’où. Un compte révoqué reste au registre : le journal le nomme et doit continuer à le résoudre."
        actions={
          mayManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <UserPlus className="size-4" />
              Créer un compte
            </Button>
          ) : undefined
        }
      />

      <div className="gap-gutter mb-stack-lg grid md:grid-cols-3">
        {ROLES.map((role) => (
          <div key={role} className="surface-card p-4">
            <div className="mb-stack-sm">
              <RoleBadge role={role} />
            </div>
            <p className="text-body-sm text-muted-foreground">{roleDescription(role)}</p>
          </div>
        ))}
      </div>

      <div className="surface-card mb-stack-lg overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Compte</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>Depuis</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {active.map((row) => (
                <AccountRow key={row.id} account={row} accounts={accounts} />
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {revoked.length > 0 && (
        <section>
          <h2 className="text-title-md text-on-surface mb-stack-md">Comptes révoqués</h2>
          <div className="surface-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Compte</TableHead>
                  <TableHead>Rôle au moment de la révocation</TableHead>
                  <TableHead>Révoqué</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {revoked.map((row) => (
                  <TableRow key={row.id} className="opacity-70">
                    <TableCell>
                      <p className="text-body-md">{row.name}</p>
                      <p className="text-label-xs text-muted-foreground tabular mt-0.5 font-normal">
                        {formatPhone(row.phone)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <RoleBadge role={row.role} />
                    </TableCell>
                    <TableCell className="text-body-sm text-muted-foreground">
                      {row.revokedAt && formatDateTime(row.revokedAt)}
                      {row.revokedBy && <> · par {row.revokedBy}</>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      <StaffAccountsSection />

      <p className="text-label-md text-muted-foreground mt-stack-lg flex items-start gap-1.5 font-normal">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Personne ne modifie son propre compte, et le dernier propriétaire actif ne peut être ni
        rétrogradé ni révoqué — sans quoi la plateforme se retrouve sans personne pouvant attribuer
        un rôle.
      </p>

      <CreateAccountDialog open={createOpen} onOpenChange={setCreateOpen} />
    </Page>
  );
}

function AccountRow({
  account: row,
  accounts,
}: {
  account: PlatformAccount;
  accounts: PlatformAccount[];
}) {
  const me = useAccount();
  const { changeRole } = useStore();
  const [revokeOpen, setRevokeOpen] = useState(false);
  const { revokeAccount } = useStore();

  const mayManage = can(me.role, 'account.manage');
  // Previewed with the same functions the store calls on the write, so a
  // control is never offered for something the store will refuse.
  const self = checkNotSelf(me.id, row.id);
  const lastOwner = checkNotLastOwner(accounts, row.id);

  const blocked = !self.allowed ? self : !lastOwner.allowed ? lastOwner : undefined;

  return (
    <TableRow>
      <TableCell>
        <p className="text-body-md font-semibold">
          {row.name}
          {row.id === me.id && (
            <span className="text-label-xs text-muted-foreground ml-2 font-normal">vous</span>
          )}
        </p>
        <p className="text-label-xs text-muted-foreground tabular mt-0.5 font-normal">
          {formatPhone(row.phone)}
        </p>
      </TableCell>

      <TableCell>
        {mayManage && !blocked ? (
          <Select
            value={row.role}
            onValueChange={async (value) => {
              if (!value) return;
              const result = await changeRole(row.id, value as PlatformRole);
              if (result.ok) toast.success(`${row.name} est désormais ${roleLabel(value as PlatformRole)}`);
              else toast.error(result.message);
            }}
          >
            <SelectTrigger className="w-[180px]" aria-label={`Rôle de ${row.name}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((role) => {
                const grant = checkCanGrant(me.role, role);
                return (
                  <SelectItem key={role} value={role} disabled={!grant.allowed}>
                    {roleLabel(role)}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        ) : (
          <RoleBadge role={row.role} />
        )}
      </TableCell>

      <TableCell className="text-body-sm text-muted-foreground">
        {formatDate(row.createdAt)}
      </TableCell>

      <TableCell className="text-right">
        {mayManage &&
          (blocked ? (
            // The reason is written next to the missing button rather than left
            // to be guessed at.
            <span className="text-label-xs text-muted-foreground font-normal">{blocked.reason}</span>
          ) : (
            <Button variant="destructive" size="sm" onClick={() => setRevokeOpen(true)}>
              <ShieldOff className="size-3.5" />
              Révoquer
            </Button>
          ))}
      </TableCell>

      <DangerAction
        open={revokeOpen}
        onOpenChange={setRevokeOpen}
        title={`Révoquer ${row.name}`}
        description="Le compte perd immédiatement l’accès à la gouvernance. Il reste au registre pour que le journal continue de le nommer."
        confirmPhrase={row.name}
        confirmLabel="Révoquer le compte"
        reasonPlaceholder="Départ, changement de fonction, incident de sécurité…"
        onConfirm={async (reason) => {
          const result = await revokeAccount(row.id, reason);
          if (result.ok) toast.success(`${row.name} révoqué`);
          else toast.error(result.message);
        }}
      />
    </TableRow>
  );
}

function CreateAccountDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const me = useAccount();
  const { createAccount } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<PlatformRole>(PlatformRole.LECTEUR);

  const digits = phone.replace(/\D/g, '').slice(0, 9);
  const validPhone = /^6\d{8}$/.test(digits);
  const grant = checkCanGrant(me.role, role);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Créer un compte</DialogTitle>
          <DialogDescription>
            La personne se connectera avec ce numéro et un code à usage unique. Aucun mot de passe
            n’est créé.
          </DialogDescription>
        </DialogHeader>

        <div className="gap-stack-md flex flex-col">
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-name">Nom complet</Label>
            <Input
              id="account-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="account-phone">Numéro de téléphone</Label>
            <Input
              id="account-phone"
              inputMode="tel"
              placeholder="6XX XX XX XX"
              className="tabular"
              value={formatPhone(phone)}
              onChange={(event) => setPhone(event.target.value)}
              aria-invalid={phone.length > 0 && !validPhone}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="account-role">Rôle</Label>
            <Select
              value={role}
              onValueChange={(value) => value && setRole(value as PlatformRole)}
            >
              <SelectTrigger id="account-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((item) => (
                  <SelectItem
                    key={item}
                    value={item}
                    disabled={!checkCanGrant(me.role, item).allowed}
                  >
                    {roleLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-label-xs text-muted-foreground font-normal">
              {roleDescription(role)}
            </p>
            {!grant.allowed && <p className="text-destructive text-label-md">{grant.reason}</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={!name.trim() || !validPhone || !grant.allowed}
            onClick={async () => {
              const result = await createAccount({ name, phone: digits, role });
              if (result.ok) {
                toast.success(`${name.trim()} peut désormais se connecter`);
                setName('');
                setPhone('');
                setRole(PlatformRole.LECTEUR);
                onOpenChange(false);
              } else {
                toast.error(result.message);
              }
            }}
          >
            Créer le compte
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
