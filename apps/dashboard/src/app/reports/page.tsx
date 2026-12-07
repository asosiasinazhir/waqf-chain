import { LpjReportViewer } from '@/components/LpjReportViewer';
import { getLpjReport } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function ReportsPage() {
  const res = await getLpjReport();
  const report = res.data;
  const today = new Date().toISOString().slice(0, 10);
  const defaultFrom = report?.period.from || `${new Date().getUTCFullYear()}-01-01`;
  const defaultTo = report?.period.to || today;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">
          Laporan Pertanggungjawaban (LPJ BWI &amp; PSAK 112)
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Laporan posisi keuangan, aktivitas, dan kartu skor kepatuhan syariah yang disertai sidik jari SHA-256 terikat langsung ke buku besar.
        </p>
      </div>

      <LpjReportViewer
        initialReport={report}
        initialFrom={defaultFrom}
        initialTo={defaultTo}
      />
    </div>
  );
}
