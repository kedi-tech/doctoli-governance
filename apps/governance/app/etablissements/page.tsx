'use client';

import { ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { NewEstablishmentButton } from '@/components/new-establishment';
import { Page, PageHeader } from '@doctoli/console-ui/page-header';
import { EstablishmentStatusBadge, KindBadge } from '@/components/status-badge';
import { Input } from '@doctoli/console-ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@doctoli/console-ui/table';
import { Tabs, TabsList, TabsTrigger } from '@doctoli/console-ui/tabs';
import { formatBps } from '@/lib/domain/billing';
import {
  EstablishmentStatus,
  verifiedCount,
  type Establishment,
} from '@/lib/domain/governance';
import { formatGnf } from '@doctoli/domain/money';
import { useStore } from '@/lib/store';

type Filter = 'dossiers' | 'actifs' | 'suspendus' | 'tous';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'dossiers', label: 'À instruire' },
  { value: 'actifs', label: 'Actifs' },
  { value: 'suspendus', label: 'Suspendus' },
  { value: 'tous', label: 'Tous' },
];

function matches(establishment: Establishment, filter: Filter): boolean {
  switch (filter) {
    case 'dossiers':
      return (
        establishment.status === EstablishmentStatus.CANDIDAT ||
        establishment.status === EstablishmentStatus.EN_VERIFICATION
      );
    case 'actifs':
      return establishment.status === EstablishmentStatus.ACTIF;
    case 'suspendus':
      return establishment.status === EstablishmentStatus.SUSPENDU;
    case 'tous':
      return true;
  }
}

export default function EstablishmentsPage() {
  const { establishments } = useStore();
  const [filter, setFilter] = useState<Filter>('dossiers');
  const [query, setQuery] = useState('');

  const counts = useMemo(
    () =>
      ({
        dossiers: establishments.filter((e) => matches(e, 'dossiers')).length,
        actifs: establishments.filter((e) => matches(e, 'actifs')).length,
        suspendus: establishments.filter((e) => matches(e, 'suspendus')).length,
        tous: establishments.length,
      }) as Record<Filter, number>,
    [establishments],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return establishments
      .filter((establishment) => matches(establishment, filter))
      .filter((establishment) => {
        if (!needle) return true;
        return (
          establishment.name.toLowerCase().includes(needle) ||
          establishment.commune.toLowerCase().includes(needle) ||
          establishment.licenceNumber.toLowerCase().includes(needle) ||
          establishment.ownerName.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
  }, [establishments, filter, query]);

  return (
    <Page>
      <PageHeader
        title="Établissements"
        description="Le registre. Un établissement ne peut recevoir d’ordonnance qu’une fois actif, et il ne devient actif qu’avec un dossier complet."
        actions={<NewEstablishmentButton />}
      />

      <div className="mb-stack-md gap-stack-md flex flex-wrap items-center justify-between">
        <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
          <TabsList>
            {FILTERS.map((item) => (
              <TabsTrigger key={item.value} value={item.value}>
                {item.label}
                <span className="tabular text-label-xs text-muted-foreground ml-1.5 font-normal">
                  {counts[item.value]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="text-outline pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Nom, commune, licence, gérant…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Rechercher un établissement"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="surface-card text-body-md text-muted-foreground p-10 text-center">
          {query ? `Aucun établissement ne correspond à « ${query} ».` : 'Aucun établissement.'}
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Établissement</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Dossier</TableHead>
                  <TableHead className="text-right">Commission</TableHead>
                  <TableHead className="text-right">Volume 30 j</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((establishment) => {
                  const dossier = verifiedCount(establishment);
                  const complete = dossier.verified === dossier.required;
                  return (
                    <TableRow key={establishment.id} className="group">
                      <TableCell>
                        <Link
                          href={`/etablissements/${establishment.id}`}
                          className="text-body-md hover:text-primary font-semibold"
                        >
                          {establishment.name}
                        </Link>
                        <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                          {establishment.commune} · {establishment.licenceNumber}
                        </p>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <EstablishmentStatusBadge status={establishment.status} />
                          <KindBadge kind={establishment.kind} />
                        </div>
                      </TableCell>

                      <TableCell>
                        {/* Written as a fraction rather than a tick: "2 / 4" is
                            actionable, a red cross is not. */}
                        <span
                          className={
                            complete
                              ? 'tabular text-body-md text-on-surface'
                              : 'tabular text-body-md text-on-warning-container'
                          }
                        >
                          {dossier.verified} / {dossier.required}
                        </span>
                        <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                          pièces vérifiées
                        </p>
                      </TableCell>

                      <TableCell className="tabular text-body-md text-right">
                        {formatBps(establishment.commissionBps)}
                      </TableCell>

                      <TableCell className="tabular text-body-md text-right">
                        {formatGnf(establishment.volumeLast30d)}
                        <p className="text-label-xs text-muted-foreground mt-0.5 font-normal">
                          {establishment.ordersLast30d} commandes
                        </p>
                      </TableCell>

                      <TableCell>
                        <Link
                          href={`/etablissements/${establishment.id}`}
                          aria-label={`Ouvrir ${establishment.name}`}
                          className="text-muted-foreground group-hover:text-primary inline-flex"
                        >
                          <ArrowRight className="size-4" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </Page>
  );
}
