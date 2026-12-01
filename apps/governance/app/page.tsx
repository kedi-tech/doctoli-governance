'use client';

import {
  Building2,
  FileClock,
  PauseCircle,
  ScrollText,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';

import { Page, PageHeader } from '@doctoli/console-ui/page-header';
import { StatCard } from '@doctoli/console-ui/stat-card';
import { EstablishmentStatusBadge, KindBadge } from '@/components/status-badge';
import { Button } from '@doctoli/console-ui/button';
import { Separator } from '@doctoli/console-ui/separator';
import { actionLabel, isHighImpact } from '@/lib/domain/audit';
import { settle } from '@/lib/domain/billing';
import { PayoutStatus } from '@/lib/domain/billing';
import { EstablishmentStatus, formatDateTime } from '@/lib/domain/governance';
import { addGnf, formatGnf, gnf } from '@doctoli/domain/money';
import { useStore } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

/**
 * The platform view.
 *
 * Aggregates only — counts, volumes and the decisions waiting on somebody. No
 * patient appears here, and not because it was left off: nothing on this page
 * needs one. Daily operations (orders, deliveries, incidents) belong to the Ops
 * console; this console holds no order data at all.
 */
export default function PlatformPage() {
  const { establishments, payouts, audit } = useStore();

  const active = establishments.filter((e) => e.status === EstablishmentStatus.ACTIF);
  const suspended = establishments.filter((e) => e.status === EstablishmentStatus.SUSPENDU);
  const pending = establishments.filter(
    (e) =>
      e.status === EstablishmentStatus.CANDIDAT || e.status === EstablishmentStatus.EN_VERIFICATION,
  );

  /**
   * Commission is summed per establishment at its own rate and only then
   * totalled — never by applying an average rate to a total volume, which is
   * how a figure that is nearly right ends up in a board pack.
   */
  const { volume, commission } = useMemo(() => {
    const settlements = active.map((e) => settle(e.volumeLast30d, e.commissionBps));
    return {
      volume: settlements.length ? addGnf(...settlements.map((s) => s.volume)) : gnf(0),
      commission: settlements.length ? addGnf(...settlements.map((s) => s.commission)) : gnf(0),
    };
  }, [active]);

  const due = payouts.filter((payout) => payout.status === PayoutStatus.DU);
  const dueTotal = due.length ? addGnf(...due.map((p) => p.settlement.payout)) : gnf(0);

  return (
    <Page>
      <PageHeader
        title="Plateforme"
        description="Trente derniers jours. Le registre et les règlements se décident sur des agrégats seuls — décider qui peut vendre n’exige jamais de savoir qui il a servi."
      />

      <div className="gap-gutter mb-stack-lg grid grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Établissements actifs"
          value={active.length}
          icon={Building2}
          hint={`${establishments.length} au registre`}
        />
        <StatCard
          label="Dossiers à instruire"
          value={pending.length}
          icon={FileClock}
          tone={pending.length > 0 ? 'alert' : 'neutral'}
        />
        <StatCard
          label="Suspendus"
          value={suspended.length}
          icon={PauseCircle}
          tone={suspended.length > 0 ? 'alert' : 'neutral'}
        />
        <StatCard
          label="Règlements dus"
          value={due.length}
          icon={Wallet}
          hint={formatGnf(dueTotal)}
        />
      </div>

      <div className="gap-gutter mb-stack-lg grid md:grid-cols-2">
        <div className="surface-card p-5">
          <p className="text-label-md text-muted-foreground mb-1">Volume traité (30 j)</p>
          <p className="tabular text-display-lg text-on-surface">{formatGnf(volume)}</p>
        </div>
        <div className="surface-card p-5">
          <p className="text-label-md text-muted-foreground mb-1">Commission DÔCTÔLI (30 j)</p>
          <p className="tabular text-display-lg text-primary">{formatGnf(commission)}</p>
          <p className="text-label-xs text-muted-foreground mt-1 font-normal">
            Somme par établissement, au taux de chacun.
          </p>
        </div>
      </div>

      <div className="gap-gutter grid lg:grid-cols-2">
        <section>
          <div className="mb-stack-md flex items-center justify-between">
            <h2 className="text-title-md text-on-surface">Dossiers en attente</h2>
            <Button variant="ghost" size="sm" render={<Link href="/etablissements" />}>
              Voir le registre
            </Button>
          </div>
          {pending.length === 0 ? (
            <div className="surface-card text-body-md text-muted-foreground p-8 text-center">
              Aucun dossier en attente.
            </div>
          ) : (
            <div className="gap-stack-sm flex flex-col">
              {pending.map((establishment) => (
                <Link
                  key={establishment.id}
                  href={`/etablissements/${establishment.id}`}
                  className="surface-card-interactive gap-stack-sm flex items-center justify-between p-4"
                >
                  <div className="min-w-0">
                    <p className="text-body-md text-on-surface font-semibold">
                      {establishment.name}
                    </p>
                    <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                      {establishment.commune} · déposé le{' '}
                      {formatDateTime(establishment.submittedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <EstablishmentStatusBadge status={establishment.status} />
                    <KindBadge kind={establishment.kind} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-stack-md flex items-center justify-between">
            <h2 className="text-title-md text-on-surface">Journal récent</h2>
            <Button variant="ghost" size="sm" render={<Link href="/journal" />}>
              <ScrollText className="size-3.5" />
              Tout le journal
            </Button>
          </div>
          <div className="surface-card p-5">
            <ul className="flex flex-col">
              {audit.slice(0, 6).map((entry, index, list) => (
                <li key={entry.id}>
                  <div className="flex items-start gap-3">
                    <span
                      className={cn(
                        'mt-1.5 size-2 shrink-0 rounded-full',
                        isHighImpact(entry.action) ? 'bg-destructive' : 'bg-outline-variant',
                      )}
                    />
                    <div className="min-w-0">
                      <p className="text-body-sm text-on-surface">
                        <span className="font-semibold">{actionLabel(entry.action)}</span> —{' '}
                        {entry.subject}
                      </p>
                      <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                        {entry.actor} · {formatDateTime(entry.at)}
                      </p>
                    </div>
                  </div>
                  {index < list.length - 1 && <Separator className="my-stack-sm" />}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </Page>
  );
}
