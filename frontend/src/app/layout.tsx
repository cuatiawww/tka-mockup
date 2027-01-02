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
  title: {
    default: 'Garuda Cerdas | Try Out TKA SD, SMP & SMA/SMK',
    template: '%s | Garuda Cerdas',
  },
  description:
    'Try out TKA online untuk SD, SMP, dan SMA/SMK lengkap dengan CBT, latihan adaptif AI, dan pemetaan kompetensi.',
  icons: {
    icon: [
      { url: '/garuda-icon.png?v=garuda2', type: 'image/png', sizes: '128x128' },
      { url: '/favicon.ico?v=garuda2', sizes: 'any' },
    ],
    shortcut: '/garuda-icon.png?v=garuda2',
    apple: '/garuda-icon.png?v=garuda2',
  },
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
      <body className="min-h-full bg-[#F8FAFC] text-[#0F172A] flex flex-col">
        <TKAProvider>{children}</TKAProvider>
      </body>
    </html>
  );
}
