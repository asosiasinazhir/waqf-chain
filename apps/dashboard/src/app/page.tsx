async function getStats() {
  const res = await fetch('http://localhost:3001/api/v1/dashboard/stats', {
    next: { revalidate: 10 },
  });
  return res.json();
}

export default async function HomePage() {
  const stats = await getStats();

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard title="Total Blocks" value={stats.data?.totalBlocks || 0} />
        <StatCard title="Active Programs" value={stats.data?.totalPrograms || 0} />
        <StatCard title="Latest Index" value={stats.data?.latestBlockIndex || 0} />
      </div>

      <div className="bg-slate-900 rounded-lg p-6 border border-slate-800">
        <h2 className="text-lg font-semibold mb-4 text-emerald-400">Latest Block Hash</h2>
        <code className="text-xs break-all text-slate-400 font-mono">
          {stats.data?.latestBlockHash || 'No blocks yet'}
        </code>
      </div>
    </div>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="bg-slate-900 rounded-lg p-6 border border-slate-800">
      <p className="text-sm text-slate-400">{title}</p>
      <p className="text-3xl font-bold text-white mt-2">{value.toLocaleString()}</p>
    </div>
  );
}
