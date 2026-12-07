import localFont from 'next/font/local';
import './globals.css';
import { Navbar } from '@/components/Navbar';

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-geist-sans',
  weight: '100 900',
});

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
  weight: '100 900',
});

export const metadata = {
  title: 'WAQF CHAIN — Portal Transparansi & Audit Nazhir',
  description:
    'Buku besar kriptografis tamper-evident & pelaporan publik wakaf produktif standar PSAK 112 dan BWI.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="bg-slate-950 text-slate-100 min-h-screen flex flex-col font-sans antialiased">
        <Navbar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
          {children}
        </main>
        <footer className="border-t border-slate-800/80 bg-slate-950/80 py-6 mt-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-400">
            <div>
              <span className="font-semibold text-slate-200">WAQF CHAIN</span> ·
              Standar Kepatuhan UU No. 41/2004, SKKNI 47/2021, &amp; PSAK 112 (ANI Smart Nazhir Ecosystem)
            </div>
            <div className="font-mono text-slate-500">
              Zero-Trust Public Verification · SHA-256 + Merkle Proof
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
