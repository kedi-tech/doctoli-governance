'use client';

import { Send, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Page, PageHeader } from '@doctoli/console-ui/page-header';
import { PayoutStatusBadge } from '@/components/status-badge';
import { StatCard } from '@doctoli/console-ui/stat-card';
import { Button } from '@doctoli/console-ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@doctoli/console-ui/table';
import { Tabs, TabsList, TabsTrigger } from '@doctoli/console-ui/tabs';
import { can } from '@/lib/domain/accounts';
import { PayoutStatus, formatBps, formatPeriod } from '@/lib/domain/billing';
import { formatDateTime } from '@/lib/domain/governance';
import { addGnf, formatGnf, gnf } from '@doctoli/domain/money';
import { useAccount } from '@/lib/session';
import { useStore } from '@/lib/store';

/**
 * Payouts.
 *
 * Every row shows volume, commission and payout side by side rather than only
 * the amount being sent, because the number an establishment queries is never
 * the payout on its own — it is the arithmetic that produced it.
 */
export default function BillingPage() {
  const { payouts } = useStore();
  const account = useAccount();
  const [filter, setFilter] = useState<'du' | 'tous'>('du');

  const maySend = can(account.role, 'payout.send');

  const visible = useMemo(
    () =>
      payouts
        .filter((payout) => (filter === 'du' ? payout.status === PayoutStatus.DU : true))
        .sort((a, b) => b.period.localeCompare(a.period)),
    [payouts, filter],
  );

  const due = payouts.filter((payout) => payout.status === PayoutStatus.DU);
  const dueTotal = due.length ? addGnf(...due.map((p) => p.settlement.payout)) : gnf(0);
  const commissionTotal = payouts.length
    ? addGnf(...payouts.map((p) => p.settlement.commission))
    : gnf(0);

  return (
    <Page>
      <PageHeader
        title="Facturation"
        description="Ce qui est dû aux établissements, période par période. Un règlement garde le taux qui s’appliquait au moment où il a été arrêté."
      />

      <div className="gap-gutter mb-stack-lg grid grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Règlements dus"
          value={due.length}
          icon={Wallet}
          tone={due.length > 0 ? 'alert' : 'neutral'}
          hint={formatGnf(dueTotal)}
        />
        <StatCard
          label="Commission cumulée"
          value={formatGnf(commissionTotal)}
          icon={Wallet}
          hint="Toutes périodes du tableau"
        />
        <StatCard label="Règlements au total" value={payouts.length} icon={Send} />
      </div>

      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as 'du' | 'tous')}
        className="mb-stack-md"
      >
        <TabsList>
          <TabsTrigger value="du">
            À régler
            <span className="tabular text-label-xs text-muted-foreground ml-1.5 font-normal">
              {due.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="tous">
            Tous
            <span className="tabular text-label-xs text-muted-foreground ml-1.5 font-normal">
              {payouts.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <div className="surface-card text-body-md text-muted-foreground p-10 text-center">
          Aucun règlement en attente.
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Établissement</TableHead>
                  <TableHead>Période</TableHead>
                  <TableHead className="text-right">Volume</TableHead>
                  <TableHead className="text-right">Taux</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                  <TableHead className="text-right">Reversé</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((payout) => (
                  <TableRow key={payout.id}>
                    <TableCell className="text-body-md font-semibold">
                      {payout.establishmentName}
                    </TableCell>
                    <TableCell className="text-body-md">{formatPeriod(payout.period)}</TableCell>
                    <TableCell className="tabular text-body-md text-right">
                      {formatGnf(payout.settlement.volume)}
                    </TableCell>
                    <TableCell className="tabular text-body-md text-right">
                      {formatBps(payout.rateBps)}
                    </TableCell>
                    <TableCell className="tabular text-body-md text-muted-foreground text-right">
                      {formatGnf(payout.settlement.commission)}
                    </TableCell>
                    <TableCell className="tabular text-body-md text-right font-semibold">
                      {formatGnf(payout.settlement.payout)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <PayoutStatusBadge status={payout.status} />
                        {payout.sentAt && (
                          <span className="text-label-xs text-muted-foreground font-normal">
                            {formatDateTime(payout.sentAt)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {payout.status === PayoutStatus.DU && (
                        <SendButton payoutId={payout.id} disabled={!maySend} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <p className="text-label-md text-muted-foreground mt-stack-md font-normal">
        Commission arrondie à l’inférieur, l’établissement absorbant le reste : commission + reversé
        = volume exactement, sur chaque ligne, sans écart à rattraper en fin de mois.
      </p>
    </Page>
  );
}

function SendButton({ payoutId, disabled }: { payoutId: string; disabled: boolean }) {
  const { sendPayout } = useStore();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={disabled}
      onClick={async () => {
        const result = await sendPayout(payoutId);
        if (result.ok) toast.success('Règlement envoyé');
        else toast.error(result.message);
      }}
    >
      <Send className="size-3.5" />
      Régler
    </Button>
  );
}
