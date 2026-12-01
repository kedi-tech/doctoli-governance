import { Landmark } from 'lucide-react';

/**
 * Shown while the stored session is read back.
 *
 * Same wordmark as the rest of the platform, in the governance violet. The
 * colour is doing real work here rather than decorating: somebody with three
 * DÔCTÔLI consoles open should know, before a single word has loaded, that this
 * is the one that can suspend a pharmacy.
 */
export function BrandSplash({ subtitle = 'Gouvernance' }: { subtitle?: string }) {
  return (
    <div className="bg-primary fixed inset-0 z-50 flex flex-col items-center justify-center gap-4">
      <div className="flex size-16 items-center justify-center rounded-xl bg-white/15">
        <Landmark className="size-8 text-white" />
      </div>
      <span className="text-display-lg tracking-[2px] text-white">DÔCTÔLI</span>
      <div className="h-0.5 w-12 rounded-full bg-white/70" />
      <p className="text-label-md text-white/90 uppercase">{subtitle}</p>
    </div>
  );
}
