'use client';

import {
  ArrowLeft,
  Ban,
  Check,
  CircleAlert,
  FileCheck2,
  MapPin,
  PauseCircle,
  Percent,
  Phone,
  PlayCircle,
  ShieldCheck,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { DangerAction } from '@/components/danger-action';
import { Page } from '@doctoli/console-ui/page-header';
import { EstablishmentStatusBadge, KindBadge } from '@/components/status-badge';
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
import { Separator } from '@doctoli/console-ui/separator';
import { Textarea } from '@doctoli/console-ui/textarea';
import { can } from '@/lib/domain/accounts';
import { COMMISSION_CEILING_BPS, checkRate, formatBps, settle } from '@/lib/domain/billing';
import {
  EstablishmentStatus,
  checkActivation,
  documentLabel,
  formatDate,
  formatDateTime,
  requiredDocuments,
  type Establishment,
} from '@/lib/domain/governance';
import { formatGnf, type Bps } from '@doctoli/domain/money';
import { useAccount } from '@/lib/session';
import { useStore, type ActionResult } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

export function EstablishmentDetail({ id }: { id: string }) {
  const { establishmentById } = useStore();
  const establishment = establishmentById(id);

  if (!establishment) {
    return (
      <Page>
        <div className="surface-card gap-stack-md flex flex-col items-center p-12 text-center">
          <p className="text-headline-md text-on-surface">Établissement introuvable</p>
          <p className="text-body-md text-muted-foreground">
            L’identifiant {id} ne correspond à aucun établissement du registre.
          </p>
          <Button variant="outline" render={<Link href="/etablissements" />}>
            <ArrowLeft className="size-4" />
            Retour au registre
          </Button>
        </div>
      </Page>
    );
  }

  return <EstablishmentBody establishment={establishment} />;
}

function EstablishmentBody({ establishment }: { establishment: Establishment }) {
  const account = useAccount();
  const { reviewDossier, verifyDocument, activate, refuse, suspend, reinstate, terminate } =
    useStore();

  const [commissionOpen, setCommissionOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [terminateOpen, setTerminateOpen] = useState(false);
  const [refuseOpen, setRefuseOpen] = useState(false);
  const [reinstateOpen, setReinstateOpen] = useState(false);
  const [reinstateReason, setReinstateReason] = useState('');

  async function run(pending: Promise<ActionResult>, success: string) {
    const result = await pending;
    if (result.ok) toast.success(success);
    else toast.error(result.message);
  }

  const activation = checkActivation(establishment);
  const settlement = settle(establishment.volumeLast30d, establishment.commissionBps);

  const isCandidate = establishment.status === EstablishmentStatus.CANDIDAT;
  const isUnderReview = establishment.status === EstablishmentStatus.EN_VERIFICATION;
  const isActiveNow = establishment.status === EstablishmentStatus.ACTIF;
  const isSuspended = establishment.status === EstablishmentStatus.SUSPENDU;

  const mayReview = can(account.role, 'establishment.review');
  const mayActivate = can(account.role, 'establishment.activate');
  const maySuspend = can(account.role, 'establishment.suspend');
  const mayTerminate = can(account.role, 'establishment.terminate');
  const mayPrice = can(account.role, 'commission.change');

  return (
    <Page>
      <Link
        href="/etablissements"
        className="text-label-md text-muted-foreground hover:text-foreground mb-stack-md inline-flex items-center gap-1.5"
      >
        <ArrowLeft className="size-4" />
        Registre
      </Link>

      <div className="mb-stack-lg">
        <div className="gap-stack-sm mb-1 flex flex-wrap items-center">
          <h1 className="text-headline-lg text-on-surface">{establishment.name}</h1>
          <EstablishmentStatusBadge status={establishment.status} />
          <KindBadge kind={establishment.kind} />
        </div>
        <p className="text-body-md text-muted-foreground">
          {establishment.addressDescription} · dossier déposé le{' '}
          {formatDate(establishment.submittedAt)}
        </p>
      </div>

      {establishment.statusReason && (
        <div
          className={cn(
            'mb-stack-lg text-body-md rounded-lg p-4',
            isSuspended
              ? 'bg-error-container text-on-error-container'
              : 'bg-surface-container-low text-on-surface-variant',
          )}
        >
          <p className="mb-1 flex items-center gap-1.5 font-semibold">
            <CircleAlert className="size-4" />
            {establishment.decidedBy} · {establishment.decidedAt && formatDateTime(establishment.decidedAt)}
          </p>
          {establishment.statusReason}
        </div>
      )}

      <div className="gap-gutter grid lg:grid-cols-[1fr_340px]">
        <div className="gap-gutter flex flex-col">
          {/* ------------------------------------------------------ dossier */}
          <section className="surface-card p-5">
            <div className="mb-stack-md flex items-center justify-between gap-3">
              <h2 className="text-title-md text-on-surface">Dossier</h2>
              {activation.ok ? (
                <span className="text-label-md text-on-success-container bg-success-container flex items-center gap-1.5 rounded-full px-3 py-1">
                  <Check className="size-3.5" />
                  Complet
                </span>
              ) : (
                <span className="text-label-md text-on-warning-container bg-warning-container flex items-center gap-1.5 rounded-full px-3 py-1">
                  <CircleAlert className="size-3.5" />
                  {activation.missing.length} pièce{activation.missing.length > 1 ? 's' : ''} manquante
                  {activation.missing.length > 1 ? 's' : ''}
                </span>
              )}
            </div>

            <ul className="flex flex-col">
              {requiredDocuments(establishment.kind).map((kind, index, list) => {
                const document = establishment.documents.find((d) => d.kind === kind);
                const verified = !!document?.verifiedAt;
                return (
                  <li key={kind}>
                    <div className="gap-stack-md flex items-center justify-between py-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-full',
                            verified
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container-high text-muted-foreground',
                          )}
                        >
                          {verified ? (
                            <Check className="size-3.5" />
                          ) : (
                            <CircleAlert className="size-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-body-md text-on-surface">{documentLabel(kind)}</p>
                          {document?.verifiedAt && (
                            <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                              Vérifié par {document.verifiedBy} le{' '}
                              {formatDateTime(document.verifiedAt)}
                            </p>
                          )}
                        </div>
                      </div>
                      {!verified && mayReview && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            run(
                              verifyDocument(establishment.id, kind),
                              `${documentLabel(kind)} vérifié`,
                            )
                          }
                        >
                          <FileCheck2 className="size-3.5" />
                          Valider
                        </Button>
                      )}
                    </div>
                    {index < list.length - 1 && <Separator />}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* ------------------------------------------------------ actions */}
          <section className="surface-card p-5">
            <h2 className="text-title-md text-on-surface mb-stack-md">Décisions</h2>

            {account.role === 'lecteur' ? (
              <p className="text-body-md text-muted-foreground">
                Votre rôle est en consultation seule. Aucune décision ne peut être prise depuis
                cette session.
              </p>
            ) : (
              <div className="gap-stack-sm flex flex-wrap">
                {isCandidate && mayReview && (
                  <Button
                    onClick={() =>
                      run(reviewDossier(establishment.id), 'Dossier mis en vérification')
                    }
                  >
                    <FileCheck2 className="size-4" />
                    Instruire le dossier
                  </Button>
                )}

                {isUnderReview && (
                  <Button
                    disabled={!activation.ok || !mayActivate}
                    onClick={() => run(activate(establishment.id), `${establishment.name} activée`)}
                  >
                    <PlayCircle className="size-4" />
                    Activer
                  </Button>
                )}

                {(isCandidate || isUnderReview) && mayReview && (
                  <Button variant="outline" onClick={() => setRefuseOpen(true)}>
                    <Ban className="size-4" />
                    Refuser la candidature
                  </Button>
                )}

                {isSuspended && maySuspend && (
                  <Button onClick={() => setReinstateOpen(true)}>
                    <ShieldCheck className="size-4" />
                    Réactiver
                  </Button>
                )}

                {mayPrice && (
                  <Button variant="outline" onClick={() => setCommissionOpen(true)}>
                    <Percent className="size-4" />
                    Modifier la commission
                  </Button>
                )}
              </div>
            )}

            {/* The one thing that blocks activation, spelled out. A greyed
                button with no sentence next to it sends somebody to Slack. */}
            {isUnderReview && !activation.ok && (
              <p className="text-label-md text-on-warning-container bg-warning-container mt-stack-md rounded-md p-3 font-normal">
                Activation impossible tant que ces pièces ne sont pas vérifiées :{' '}
                {activation.missing.map(documentLabel).join(', ')}.
              </p>
            )}
          </section>

          {/* --------------------------------------------------- danger zone */}
          {(isActiveNow || isSuspended) && (maySuspend || mayTerminate) && (
            <section className="danger-zone p-5">
              <h2 className="text-title-md text-destructive mb-1">Zone sensible</h2>
              <p className="text-body-sm text-muted-foreground mb-stack-md">
                Ces actions arrêtent l’activité de l’établissement. Elles demandent un motif et la
                saisie du nom, et sont inscrites au journal.
              </p>
              <div className="gap-stack-sm flex flex-wrap">
                {isActiveNow && maySuspend && (
                  <Button variant="destructive" onClick={() => setSuspendOpen(true)}>
                    <PauseCircle className="size-4" />
                    Suspendre
                  </Button>
                )}
                {mayTerminate && (
                  <Button variant="destructive" onClick={() => setTerminateOpen(true)}>
                    <Ban className="size-4" />
                    Résilier définitivement
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>

        {/* --------------------------------------------------------- aside */}
        <aside className="gap-gutter flex flex-col">
          <section className="surface-card p-5">
            <h2 className="text-title-md text-on-surface mb-stack-md">Identité</h2>
            <dl className="gap-stack-md flex flex-col">
              <Field icon={User} label="Gérant" value={establishment.ownerName} />
              <Field icon={Phone} label="Téléphone" value={establishment.ownerPhone} mono />
              <Field icon={ShieldCheck} label="Licence" value={establishment.licenceNumber} mono />
              <Field icon={MapPin} label="Commune" value={establishment.commune} />
            </dl>
          </section>

          <section className="surface-card p-5">
            <h2 className="text-title-md text-on-surface mb-stack-md">Économie (30 j)</h2>
            <dl className="gap-stack-sm flex flex-col">
              <Row label="Commandes" value={String(establishment.ordersLast30d)} />
              <Row label="Volume" value={formatGnf(settlement.volume)} />
              <Row label="Taux" value={formatBps(establishment.commissionBps)} />
              <Separator className="my-stack-xs" />
              <Row label="Commission DÔCTÔLI" value={formatGnf(settlement.commission)} />
              <Row label="Reversé" value={formatGnf(settlement.payout)} strong />
            </dl>
            {/* The invariant, stated where the numbers are: commission and
                payout always sum back to the volume exactly. */}
            <p className="text-label-xs text-muted-foreground mt-stack-md font-normal">
              Commission arrondie à l’inférieur ; l’établissement absorbe le reste, si bien que
              commission + reversé = volume, au franc près.
            </p>
          </section>
        </aside>
      </div>

      {/* ----------------------------------------------------------- dialogs */}
      <CommissionDialog
        open={commissionOpen}
        onOpenChange={setCommissionOpen}
        establishment={establishment}
      />

      <DangerAction
        open={suspendOpen}
        onOpenChange={setSuspendOpen}
        title={`Suspendre ${establishment.name}`}
        description="L’établissement cesse de recevoir de nouvelles commandes. Celles en cours vont à leur terme. La suspension est réversible."
        confirmPhrase={establishment.name}
        confirmLabel="Suspendre"
        reasonPlaceholder="Ce qui a été constaté, et ce qui est attendu pour lever la suspension."
        onConfirm={(reason) =>
          run(suspend(establishment.id, reason), `${establishment.name} suspendue`)
        }
      />

      <DangerAction
        open={terminateOpen}
        onOpenChange={setTerminateOpen}
        title={`Résilier ${establishment.name}`}
        description="Définitif. L’établissement quitte la plateforme et ne peut pas être réactivé — il faudra une nouvelle candidature."
        confirmPhrase={establishment.name}
        confirmLabel="Résilier définitivement"
        reasonPlaceholder="Le motif de la résiliation."
        onConfirm={(reason) =>
          run(terminate(establishment.id, reason), `${establishment.name} résiliée`)
        }
      />

      <DangerAction
        open={refuseOpen}
        onOpenChange={setRefuseOpen}
        title={`Refuser ${establishment.name}`}
        description="La candidature est close. Le gérant est informé du motif. Une nouvelle candidature reste possible plus tard."
        confirmPhrase={establishment.name}
        confirmLabel="Refuser la candidature"
        reasonPlaceholder="Ce qui manque ou ce qui ne va pas dans le dossier."
        onConfirm={(reason) =>
          run(refuse(establishment.id, reason), `Candidature de ${establishment.name} refusée`)
        }
      />

      <Dialog open={reinstateOpen} onOpenChange={setReinstateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Réactiver {establishment.name}</DialogTitle>
            <DialogDescription>
              L’établissement recommence à recevoir des commandes immédiatement.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="reinstate-reason">Motif</Label>
            <Textarea
              id="reinstate-reason"
              rows={3}
              autoFocus
              placeholder="Ce qui a été corrigé depuis la suspension."
              value={reinstateReason}
              onChange={(event) => setReinstateReason(event.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReinstateOpen(false)}>
              Annuler
            </Button>
            <Button
              disabled={!reinstateReason.trim()}
              onClick={async () => {
                const result = await reinstate(establishment.id, reinstateReason);
                if (result.ok) {
                  toast.success(`${establishment.name} réactivée`);
                  setReinstateReason('');
                  setReinstateOpen(false);
                } else {
                  toast.error(result.message);
                }
              }}
            >
              Réactiver
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  );
}

/* ------------------------------------------------------------ sub-blocks */

function Field({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: typeof User;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="text-outline mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        <dt className="text-label-xs text-muted-foreground font-normal">{label}</dt>
        <dd className={cn('text-body-md text-on-surface', mono && 'tabular font-mono')}>{value}</dd>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd
        className={cn('tabular text-body-md', strong ? 'font-semibold' : 'text-on-surface-variant')}
      >
        {value}
      </dd>
    </div>
  );
}

function CommissionDialog({
  open,
  onOpenChange,
  establishment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  establishment: Establishment;
}) {
  const { setCommission } = useStore();
  const [percent, setPercent] = useState((establishment.commissionBps / 100).toString());
  const [reason, setReason] = useState('');

  // Entered as a percentage because that is how the contract reads, stored as
  // basis points because that is the only way it stays an integer.
  const bps = Math.round(Number(percent.replace(',', '.')) * 100);
  const check = Number.isFinite(bps) ? checkRate(bps) : { ok: false as const, reason: 'Taux invalide' };
  const preview = check.ok ? settle(establishment.volumeLast30d, bps as Bps) : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Commission — {establishment.name}</DialogTitle>
          <DialogDescription>
            Actuellement {formatBps(establishment.commissionBps)}. Le nouveau taux s’applique aux
            périodes à venir ; les règlements déjà émis gardent le leur.
          </DialogDescription>
        </DialogHeader>

        <div className="gap-stack-md flex flex-col">
          <div className="flex flex-col gap-2">
            <Label htmlFor="commission-rate">Taux en pourcentage</Label>
            <Input
              id="commission-rate"
              inputMode="decimal"
              className="tabular"
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
              aria-invalid={!check.ok}
            />
            <p className="text-label-xs text-muted-foreground font-normal">
              Plafond {formatBps(COMMISSION_CEILING_BPS)}. Enregistré en points de base ({bps || 0}{' '}
              bps) pour rester un entier.
            </p>
            {!check.ok && <p className="text-destructive text-label-md">{check.reason}</p>}
          </div>

          {preview && (
            <div className="bg-surface-container-low gap-stack-xs flex flex-col rounded-md p-3">
              <p className="text-label-xs text-muted-foreground font-normal">
                Sur les 30 derniers jours, ce taux aurait donné :
              </p>
              <div className="flex justify-between">
                <span className="text-body-sm text-muted-foreground">Commission</span>
                <span className="tabular text-body-md">{formatGnf(preview.commission)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-body-sm text-muted-foreground">Reversé</span>
                <span className="tabular text-body-md font-semibold">
                  {formatGnf(preview.payout)}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="commission-reason">Motif</Label>
            <Textarea
              id="commission-reason"
              rows={2}
              placeholder="Avenant signé, exclusivité, remise de lancement…"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={!check.ok || !reason.trim()}
            onClick={async () => {
              const result = await setCommission(establishment.id, bps, reason.trim());
              if (result.ok) {
                toast.success('Commission modifiée');
                setReason('');
                onOpenChange(false);
              } else {
                toast.error(result.message);
              }
            }}
          >
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
