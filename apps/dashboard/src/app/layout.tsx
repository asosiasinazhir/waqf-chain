export const metadata = {
  title: 'WAQF CHAIN — Nazhir Transparency',
  description: 'Immutable ledger dashboard for wakaf accountability',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-slate-950 text-slate-100 min-h-screen">
        <header className="border-b border-slate-800 p-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between">
            <h1 className="text-xl font-bold text-emerald-400">WAQF CHAIN</h1>
            <nav className="text-sm text-slate-400">
              <span className="px-3">Dashboard</span>
              <span className="px-3">Programs</span>
              <span className="px-3">Audit</span>
            </nav>
          </div>
        </header>
        <main className="max-w-6xl mx-auto p-6">{children}</main>
      </body>
    </html>
  );
}
