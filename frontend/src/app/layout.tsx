import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';
import { Geist } from 'next/font/google';
import { cn } from '@/lib/utils';
import { AppShell } from '@/components/app-shell';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'DeployCraft',
  description: 'Deployment and release platform',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={cn('font-sans', geist.variable)} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
