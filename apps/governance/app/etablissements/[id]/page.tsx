import { EstablishmentDetail } from '@/components/establishment-detail';

/**
 * `params` is a promise in this version of Next, so the segment is resolved
 * here — in a server component — and the interactive console below it stays a
 * client component with a plain string id.
 */
export default async function EstablishmentPage({ params }: PageProps<'/etablissements/[id]'>) {
  const { id } = await params;
  return <EstablishmentDetail id={id} />;
}
