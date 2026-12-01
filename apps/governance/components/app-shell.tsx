'use client';

import {
  Building2,
  Eye,
  Landmark,
  LogOut,
  ScrollText,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Avatar, AvatarFallback } from '@doctoli/console-ui/avatar';
import { Button } from '@doctoli/console-ui/button';
import { PlatformRole, isActive, roleLabel } from '@/lib/domain/accounts';
import { PayoutStatus } from '@/lib/domain/billing';
import { EstablishmentStatus } from '@/lib/domain/governance';
import { useSession } from '@/lib/session';
import { useStore } from '@/lib/store';
import { cn } from '@doctoli/console-ui/utils';

/**
 * The console frame: a fixed 240px rail, a docked header, content on the right
 * — the structure every DÔCTÔLI console shares.
 *
 * The counts in the rail are the queue of decisions waiting on somebody, not a
 * summary of the platform: dossiers to instruct and payouts to release. A
 * number that nobody has to act on does not belong in navigation.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { establishments, payouts, accounts } = useStore();
  const { session, signOut } = useSession();
  const account = session?.account;

  const pendingDossiers = establishments.filter(
    (establishment) =>
      establishment.status === EstablishmentStatus.CANDIDAT ||
      establishment.status === EstablishmentStatus.EN_VERIFICATION,
  ).length;
  const duePayouts = payouts.filter((payout) => payout.status === PayoutStatus.DU).length;
  const activeAccounts = accounts.filter(isActive).length;
  const suspended = establishments.filter(
    (establishment) => establishment.status === EstablishmentStatus.SUSPENDU,
  ).length;

  const items = [
    { href: '/', label: 'Plateforme', icon: Landmark, count: 0 },
    { href: '/etablissements', label: 'Établissements', icon: Building2, count: pendingDossiers },
    { href: '/facturation', label: 'Facturation', icon: Wallet, count: duePayouts },
    { href: '/comptes', label: 'Comptes', icon: Users, count: 0 },
    { href: '/journal', label: 'Journal', icon: ScrollText, count: 0 },
  ];

  const readOnly = account?.role === PlatformRole.LECTEUR;

  return (
    <div className="flex min-h-screen">
      <aside className="bg-card border-border p-gutter gap-stack-md fixed inset-y-0 left-0 z-50 hidden w-[240px] shrink-0 flex-col border-r md:flex">
        <div className="mb-stack-sm flex items-center gap-3 px-3 py-4">
          <div className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Landmark className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-headline-md text-primary leading-none font-bold">DÔCTÔLI</p>
            <p className="text-label-xs text-muted-foreground mt-1 truncate">Gouvernance</p>
          </div>
        </div>

        <nav className="gap-stack-md flex flex-col overflow-y-auto">
          <NavGroup items={items} pathname={pathname} />
        </nav>

        <div className="border-border mt-auto flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary-fixed text-on-primary-fixed text-label-md font-bold">
                {initials(account?.name ?? '')}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="text-body-sm truncate font-semibold">{account?.name}</p>
              <p className="text-label-xs text-muted-foreground truncate font-normal">
                {account ? roleLabel(account.role) : ''}
              </p>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="justify-start" onClick={signOut}>
            <LogOut className="size-4" />
            Quitter la session
          </Button>
        </div>
      </aside>

      {/* Five destinations may not fit a phone bar, so the small-screen nav
          scrolls rather than shrinking each target below a thumb. */}
      <nav className="bg-card border-border fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t md:hidden">
        {items.map((item) => {
          const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'text-label-xs relative flex min-w-[72px] flex-1 shrink-0 flex-col items-center gap-1 py-2.5 text-center',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <span className="relative">
                <item.icon className="size-5" />
                {item.count > 0 && (
                  <span className="bg-primary border-card absolute -top-1 -right-1.5 size-2.5 rounded-full border-2" />
                )}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col md:ml-[240px]">
        <header className="bg-surface/85 border-border px-container-margin sticky top-0 z-40 flex h-16 items-center justify-between gap-4 border-b backdrop-blur-md">
          <p className="text-body-md text-muted-foreground flex min-w-0 items-center gap-2">
            <Building2 className="size-4 shrink-0" />
            <span className="truncate">
              {establishments.filter((e) => e.status === EstablishmentStatus.ACTIF).length}{' '}
              établissements actifs · {activeAccounts} comptes
            </span>
          </p>
          <div className="gap-stack-md flex items-center">
            {suspended > 0 && (
              <Link
                href="/etablissements"
                className="bg-error-container text-on-error-container text-label-md hover:bg-error-container/70 hidden items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors sm:flex"
              >
                {suspended} suspendu{suspended > 1 ? 's' : ''}
              </Link>
            )}
            {/* A read-only session says so permanently. Discovering the
                limitation one greyed-out button at a time reads as a bug. */}
            {readOnly && (
              <span className="bg-secondary text-secondary-foreground text-label-md hidden items-center gap-1.5 rounded-full px-3 py-1.5 sm:flex">
                <Eye className="size-3.5" />
                Consultation seule
              </span>
            )}
            <div className="bg-border hidden h-8 w-px md:block" />
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary-fixed text-on-primary-fixed text-label-md font-bold">
                {initials(account?.name ?? '')}
              </AvatarFallback>
            </Avatar>
            <Button
              variant="ghost"
              size="icon"
              onClick={signOut}
              aria-label="Quitter la session"
              className="md:hidden"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        <main className="min-w-0 flex-1 pb-16 md:pb-0">{children}</main>
      </div>
    </div>
  );
}

type NavItem = { href: string; label: string; icon: typeof Landmark; count: number };

/** One labelled block of the rail. */
function NavGroup({
  items,
  pathname,
  label,
}: {
  items: NavItem[];
  pathname: string;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <p className="text-label-xs text-muted-foreground mb-1 px-3 uppercase">{label}</p>
      )}
      {items.map((item) => {
        const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'text-label-md flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors duration-200',
              active
                ? 'bg-primary text-primary-foreground font-semibold'
                : 'text-muted-foreground hover:bg-surface-container-high hover:text-foreground',
            )}
          >
            <item.icon className="size-[18px] shrink-0" />
            <span className="flex-1">{item.label}</span>
            {item.count > 0 && (
              <span
                className={cn(
                  'tabular text-label-xs flex h-5 min-w-5 items-center justify-center rounded-full px-1.5',
                  active
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-surface-container-high text-on-surface-variant',
                )}
              >
                {item.count}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/**
 * "Mamadou Sylla" -> "MS". Falls back to the first two letters for a single
 * word, so an account entered under one name still gets a sensible avatar
 * rather than a blank circle.
 */
function initials(name: string): string {
  const parts = name
    .replace(/^(Dr|Hadja|Hadj)\.?\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
