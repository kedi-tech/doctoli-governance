'use client';

import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';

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
import { Textarea } from '@doctoli/console-ui/textarea';

/**
 * The confirmation used for anything this console cannot take back.
 *
 * Two deliberate frictions, and they do different jobs:
 *
 *  - **Type the name.** A confirm dialog is dismissed by muscle memory; having
 *    to copy "Pharmacie Ratoma" is what catches the case where the wrong row
 *    was open. It defends against the mistake, not against the intent.
 *  - **Give a reason, always.** The reason is not paperwork — it is the field
 *    somebody reads in the journal a year later when an establishment asks why
 *    it lost a week of trading. The action cannot proceed without one, which is
 *    why the store also refuses a blank reason rather than trusting this form.
 *
 * Both are cheap for a decision taken deliberately and expensive for one taken
 * by accident, which is exactly the asymmetry wanted.
 */
export function DangerAction({
  open,
  onOpenChange,
  title,
  description,
  confirmPhrase,
  confirmLabel,
  reasonLabel = 'Motif',
  reasonPlaceholder,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Usually the establishment's name. Must be typed back exactly. */
  confirmPhrase: string;
  confirmLabel: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onConfirm: (reason: string) => void;
}) {
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');

  const phraseMatches = typed.trim() === confirmPhrase;
  const ready = phraseMatches && reason.trim().length > 0;

  function close() {
    setTyped('');
    setReason('');
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="text-destructive size-5" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="gap-stack-md flex flex-col">
          <div className="flex flex-col gap-2">
            <Label htmlFor="danger-reason">{reasonLabel}</Label>
            <Textarea
              id="danger-reason"
              rows={3}
              autoFocus
              placeholder={reasonPlaceholder}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <p className="text-label-xs text-muted-foreground font-normal">
              Inscrit au journal, sous votre nom, sans possibilité de modification.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="danger-phrase">
              Tapez <span className="font-semibold">{confirmPhrase}</span> pour confirmer
            </Label>
            <Input
              id="danger-phrase"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-invalid={typed.length > 0 && !phraseMatches}
              autoComplete="off"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Annuler
          </Button>
          <Button
            variant="destructive"
            disabled={!ready}
            onClick={() => {
              onConfirm(reason.trim());
              close();
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
