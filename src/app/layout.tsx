import type { Metadata } from 'next';
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { TKAProvider } from '@/components/TKAProvider';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: '--font-plex-mono',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'TKA Mockup | Platform CMS, LMS, dan Diagnostik Adaptif TKA',
  description:
    'Mockup terpadu manajemen bank soal (CMS), simulasi CBT Tes Kemampuan Akademik (LMS), serta pemetaan kelemahan dan latihan adaptif berbasis JSON.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F4F7FB] text-[#0F172A] flex flex-col">
        <TKAProvider>{children}</TKAProvider>
      </body>
    </html>
  );
}
