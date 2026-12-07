import { LedgerExplorer } from '@/components/LedgerExplorer';
import { getBlocks, getPrograms } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function LedgerPage() {
  const [blocksRes, programsRes] = await Promise.all([
    getBlocks({ limit: 15, offset: 0 }),
    getPrograms(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Buku Besar Wakaf (Immutable Ledger)</h1>
        <p className="text-sm text-slate-400 mt-1">
          Setiap blok diurutkan secara sekuensial dan terikat ke hash blok sebelumnya. Klik{' '}
          <span className="text-emerald-300">Verifikasi</span> untuk memeriksa bukti kriptografis Merkle langsung di browser.
        </p>
      </div>

      <LedgerExplorer
        initialBlocks={blocksRes.blocks}
        initialTotal={blocksRes.total}
        programs={programsRes.data ?? []}
      />
    </div>
  );
}
