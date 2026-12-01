import {
  Ban,
  Building2,
  Hospital,
  Check,
  CircleDot,
  Clock,
  Eye,
  PauseCircle,
  Stethoscope,
  X,
} from 'lucide-react';

import { Badge } from '@doctoli/console-ui/badge';
import { PlatformRole, roleLabel } from '@/lib/domain/accounts';
import { PayoutStatus, payoutStatusLabel } from '@/lib/domain/billing';
import { EstablishmentKind, EstablishmentStatus, kindLabel, statusLabel } from '@/lib/domain/governance';

/**
 * Status is carried by a tinted chip and an icon, never by colour alone — the
 * design system's accessibility rule, and the reason every row below names a
 * glyph as well as a variant.
 */
type Variant = 'info' | 'success' | 'warning' | 'danger' | 'secondary' | 'outline';

const ESTABLISHMENT_STYLE: Record<
  EstablishmentStatus,
  { variant: Variant; icon: typeof Check }
> = {
  candidat: { variant: 'info', icon: CircleDot },
  en_verification: { variant: 'warning', icon: Clock },
  actif: { variant: 'success', icon: Check },
  suspendu: { variant: 'danger', icon: PauseCircle },
  refuse: { variant: 'secondary', icon: X },
  resilie: { variant: 'secondary', icon: Ban },
};

export function EstablishmentStatusBadge({ status }: { status: EstablishmentStatus }) {
  const { variant, icon: Icon } = ESTABLISHMENT_STYLE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {statusLabel(status)}
    </Badge>
  );
}

export function KindBadge({ kind }: { kind: EstablishmentKind }) {
  const Icon =
    kind === EstablishmentKind.PHARMACIE
      ? Building2
      : kind === EstablishmentKind.HOPITAL
        ? Hospital
        : Stethoscope;
  return (
    <Badge variant="outline">
      <Icon aria-hidden />
      {kindLabel(kind)}
    </Badge>
  );
}

const PAYOUT_STYLE: Record<PayoutStatus, { variant: Variant; icon: typeof Check }> = {
  du: { variant: 'warning', icon: Clock },
  envoye: { variant: 'info', icon: CircleDot },
  regle: { variant: 'success', icon: Check },
};

export function PayoutStatusBadge({ status }: { status: PayoutStatus }) {
  const { variant, icon: Icon } = PAYOUT_STYLE[status];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {payoutStatusLabel(status)}
    </Badge>
  );
}

const ROLE_STYLE: Record<PlatformRole, { variant: Variant; icon: typeof Check }> = {
  // The owner chip is the only filled one on the page: it is the role that can
  // create more of itself, and it should be visible in a list at a glance.
  proprietaire: { variant: 'info', icon: Check },
  administrateur: { variant: 'secondary', icon: CircleDot },
  lecteur: { variant: 'outline', icon: Eye },
};

export function RoleBadge({ role }: { role: PlatformRole }) {
  const { variant, icon: Icon } = ROLE_STYLE[role];
  return (
    <Badge variant={variant}>
      <Icon aria-hidden />
      {roleLabel(role)}
    </Badge>
  );
}
