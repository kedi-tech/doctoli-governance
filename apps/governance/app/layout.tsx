import type { Metadata } from 'next';
import { Geist_Mono, Inter } from 'next/font/google';

import { AppShell } from '@/components/app-shell';
import { AuthGate } from '@/components/sign-in';
import { Toaster } from '@doctoli/console-ui/sonner';
import { SessionProvider } from '@/lib/session';
import { StoreProvider } from '@/lib/store';

import './globals.css';

/* Inter, per the design system: registers and ledgers are what this console
   is, and it has to stay legible at 13px in a long column. */
const inter = Inter({ variable: '--font-inter', subsets: ['latin', 'latin-ext'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'DÔCTÔLI — Gouvernance',
  description:
    'Registre des établissements, comptes plateforme, commissions et journal des décisions DÔCTÔLI.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="fr" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="bg-background min-h-full">
        {/* The store mounts inside the gate, not outside it: the register and
            the journal are not fetched or held before there is a named account
            accountable for reading them. */}
        <SessionProvider>
          <AuthGate>
            <StoreProvider>
              <AppShell>{children}</AppShell>
            </StoreProvider>
          </AuthGate>
          <Toaster />
        </SessionProvider>
      </body>
    </html>
  );
}
