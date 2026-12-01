'use client';

import { Building2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@doctoli/console-ui/select';
import { can } from '@/lib/domain/accounts';
import { kindLabel, type EstablishmentKind } from '@/lib/domain/governance';
import { COMMUNES, CONAKRY, establishmentProblem } from '@/lib/domain/staff';
import { useAccount } from '@/lib/session';
import { useStore } from '@/lib/store';

const KINDS: EstablishmentKind[] = ['pharmacie', 'clinique', 'hopital'];

/**
 * Registers a pharmacy, clinic or hospital as a candidate. It then goes
 * through the usual dossier review and activation before it can receive
 * anything; staff accounts can be attached to it straight away.
 */
export function NewEstablishmentButton() {
  const me = useAccount();
  const [open, setOpen] = useState(false);
  if (!can(me.role, 'establishment.review')) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Building2 className="size-4" />
        Nouvel établissement
      </Button>
      <NewEstablishmentDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function NewEstablishmentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { createEstablishment } = useStore();
  const [kind, setKind] = useState<EstablishmentKind>('pharmacie');
  const [name, setName] = useState('');
  const [commune, setCommune] = useState<string>(COMMUNES[0]);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [lat, setLat] = useState(String(CONAKRY.lat));
  const [lng, setLng] = useState(String(CONAKRY.lng));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const input = {
    kind,
    name,
    commune,
    address,
    phone: phone.replace(/\D/g, '').replace(/^224/, ''),
    lat: Number(lat.replace(',', '.')),
    lng: Number(lng.replace(',', '.')),
  };
  const problem = establishmentProblem(input);

  function reset() {
    setName('');
    setAddress('');
    setPhone('');
    setLat(String(CONAKRY.lat));
    setLng(String(CONAKRY.lng));
    setError(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouvel établissement</DialogTitle>
          <DialogDescription>
            Enregistré comme candidat : il faudra vérifier son dossier puis l’activer avant qu’il reçoive des
            commandes ou des patients.
          </DialogDescription>
        </DialogHeader>

        <div className="gap-stack-md flex flex-col">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="est-kind">Type</Label>
              <Select value={kind} onValueChange={(v) => v && setKind(v as EstablishmentKind)}>
                <SelectTrigger id="est-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {kindLabel(k)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="est-commune">Commune</Label>
              <Select value={commune} onValueChange={(v) => v && setCommune(v)}>
                <SelectTrigger id="est-commune">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMMUNES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="est-name">Nom</Label>
            <Input id="est-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="est-address">Adresse</Label>
            <Input
              id="est-address"
              placeholder="Quartier, rue, repère"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="est-phone">Téléphone</Label>
            <Input
              id="est-phone"
              inputMode="tel"
              placeholder="6XX XX XX XX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="est-lat">Latitude</Label>
              <Input id="est-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="est-lng">Longitude</Label>
              <Input id="est-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} />
            </div>
          </div>
          <p className="text-label-md text-muted-foreground font-normal">
            La position sert au rayon de 100 m du retrait coursier : prenez-la sur place (Google Maps, appui long).
          </p>

          {error && (
            <p role="alert" className="text-destructive text-body-sm">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            disabled={!!problem || busy}
            title={problem ?? undefined}
            onClick={async () => {
              setBusy(true);
              const result = await createEstablishment(input);
              setBusy(false);
              if (!result.ok) return setError(result.message);
              toast.success(`${name.trim()} enregistré`, { description: 'Candidature à instruire dans « Dossiers ».' });
              reset();
              onOpenChange(false);
            }}
          >
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
