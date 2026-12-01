'use client';

import { Landmark } from 'lucide-react';

import { OtpSignIn, SessionGate } from '@doctoli/console-ui/otp-sign-in';
import { idleSignOutNotice } from '@doctoli/console-session';
import { BrandSplash } from '@/components/brand-splash';
import { USE_BACKEND } from '@/lib/backend/client';
import { requestOtp, useSession, verifyOtp } from '@/lib/session';

/**
 * A platform account signs in with its own number. Whether this session can
 * suspend an establishment is resolved server-side from that number.
 */
export function SignIn() {
  const { signIn, signOutReason } = useSession();
  return (
    <OtpSignIn
      icon={<Landmark className="size-7" />}
      eyebrow="Gouvernance"
      cardShadowClassName="shadow-[0_4px_24px_-8px_rgb(79_55_139_/_0.18)]"
      title="Connexion plateforme"
      intro="Toute action prise ici est inscrite au journal sous votre nom."
      openLabel="Ouvrir la gouvernance"
      unknownAccountMessage="Ce numéro n’a pas d’accès à la gouvernance."
      notice={signOutReason === 'idle' ? idleSignOutNotice('governance') : null}
      demoNumbers={
        USE_BACKEND
          ? undefined
          : '628 00 11 22 (propriétaire), 622 55 66 77 (administrateur), 664 33 22 11 (lecteur — consultation seule). Se connecter avec chacun montre trois consoles différentes.'
      }
      requestOtp={requestOtp}
      verifyOtp={verifyOtp}
      onSignedIn={signIn}
    />
  );
}

/** Splash, sign-in or console; the console never renders without an account (`useAgent()`). */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  return (
    <SessionGate status={status} splash={<BrandSplash />} signIn={<SignIn />}>
      {children}
    </SessionGate>
  );
}
