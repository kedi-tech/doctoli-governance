'use client';

import { ArrowRight, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Page, PageHeader } from '@doctoli/console-ui/page-header';
import { Badge } from '@doctoli/console-ui/badge';
import { Input } from '@doctoli/console-ui/input';
import { Tabs, TabsList, TabsTrigger } from '@doctoli/console-ui/tabs';
import { actionLabel, isHighImpact } from '@/lib/domain/audit';
import { formatDateTime } from '@/lib/domain/governance';
import { useStore } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

/**
 * The journal.
 *
 * Append-only, newest first, and never filtered by who is reading it — a
 * lecteur sees exactly the same entries a propriétaire does. An audit log with
 * per-role visibility is not an audit log; the whole value of it is that the
 * person who took an action cannot decide who gets to see that they took it.
 */
export default function JournalPage() {
  const { audit } = useStore();
  const [filter, setFilter] = useState<'tout' | 'sensible'>('tout');
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return audit
      .filter((entry) => (filter === 'sensible' ? isHighImpact(entry.action) : true))
      .filter((entry) => {
        if (!needle) return true;
        return (
          entry.subject.toLowerCase().includes(needle) ||
          entry.actor.toLowerCase().includes(needle) ||
          actionLabel(entry.action).toLowerCase().includes(needle) ||
          (entry.reason?.toLowerCase().includes(needle) ?? false)
        );
      });
  }, [audit, filter, query]);

  const highImpact = audit.filter((entry) => isHighImpact(entry.action)).length;

  return (
    <Page>
      <PageHeader
        title="Journal"
        description="Chaque décision prise dans cette console, avec son auteur et son motif. Rien n’y est modifiable ni supprimable."
      />

      <div className="mb-stack-md gap-stack-md flex flex-wrap items-center justify-between">
        <Tabs value={filter} onValueChange={(value) => setFilter(value as 'tout' | 'sensible')}>
          <TabsList>
            <TabsTrigger value="tout">
              Tout
              <span className="tabular text-label-xs text-muted-foreground ml-1.5 font-normal">
                {audit.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="sensible">
              Actions sensibles
              <span className="tabular text-label-xs text-muted-foreground ml-1.5 font-normal">
                {highImpact}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="text-outline pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Auteur, établissement, motif…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Rechercher dans le journal"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="surface-card text-body-md text-muted-foreground p-10 text-center">
          {query ? `Aucune entrée ne correspond à « ${query} ».` : 'Le journal est vide.'}
        </div>
      ) : (
        <ol className="gap-stack-sm flex flex-col">
          {visible.map((entry) => {
            const sensitive = isHighImpact(entry.action);
            return (
              <li
                key={entry.id}
                className={cn('surface-card p-4', sensitive && 'border-destructive/30')}
              >
                <div className="gap-stack-sm mb-1 flex flex-wrap items-center">
                  {sensitive && (
                    <Badge variant="danger">
                      <ShieldAlert aria-hidden />
                      Sensible
                    </Badge>
                  )}
                  <span className="text-body-md text-on-surface font-semibold">
                    {actionLabel(entry.action)}
                  </span>
                  <span className="text-body-md text-muted-foreground">— {entry.subject}</span>
                </div>

                {(entry.before || entry.after) && (
                  <p className="text-body-sm text-on-surface-variant mt-1 flex items-center gap-2">
                    {entry.before && <span className="tabular line-through">{entry.before}</span>}
                    {entry.before && entry.after && <ArrowRight className="size-3.5 shrink-0" />}
                    {entry.after && <span className="tabular font-semibold">{entry.after}</span>}
                  </p>
                )}

                {entry.reason && (
                  <p className="text-body-sm text-on-surface-variant bg-surface-container-low mt-2 rounded-md p-2.5">
                    {entry.reason}
                  </p>
                )}

                <p className="text-label-xs text-muted-foreground mt-2 font-normal">
                  {entry.actor} · {formatDateTime(entry.at)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Page>
  );
}
