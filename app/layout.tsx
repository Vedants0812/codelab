import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { Header } from '@/components/Chrome';
import './globals.css';

const sans = Geist({ subsets: ['latin'], variable: '--font-sans' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });

const title = 'CodeLab: see exactly what your code does';
const description = 'Paste any Python program. Watch it run, read every step in plain English, then find what breaks it and what slows it down. Free, no sign-up.';

export const metadata: Metadata = {
  metadataBase: new URL('https://codelab-six-tau.vercel.app'),
  title: { default: title, template: '%s | CodeLab' },
  description,
  // The picture comes from opengraph-image.jpg. See scripts/stills.
  openGraph: { type: 'website', siteName: 'CodeLab', title, description },
  twitter: { card: 'summary_large_image', title, description },
};
export const viewport: Viewport = { themeColor: '#07090c' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body><Header />{children}</body>
    </html>
  );
}
