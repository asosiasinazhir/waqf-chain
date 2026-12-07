export function formatIDR(amount: number, currency = 'IDR'): string {
  if (!Number.isFinite(amount)) return 'Rp 0';
  if (currency === 'IDR') {
    return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
  }
  return `${currency} ${amount.toLocaleString('en-US')}`;
}

export function formatDateID(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function shortHash(hash?: string | null, start = 10, end = 8): string {
  if (!hash) return '-';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}...${hash.slice(-end)}`;
}

export function blockTypeBadge(type: string): { label: string; className: string } {
  switch (type) {
    case 'INCOME':
      return {
        label: 'Penerimaan Wakaf',
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      };
    case 'BATCH_SETTLEMENT':
      return {
        label: 'Batch Settlement',
        className: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
      };
    case 'MDR_SUBSIDY':
      return {
        label: 'Talangan MDR',
        className: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
      };
    case 'YIELD':
      return {
        label: 'Hasil Pengelolaan',
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      };
    case 'ALLOCATION':
      return {
        label: "Penyaluran Mauquf 'Alaih",
        className: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
      };
    case 'EXPENSE':
      return {
        label: 'Operasional Nazhir',
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    case 'CORRECTION':
      return {
        label: 'Koreksi Append-Only',
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      };
    default:
      return {
        label: type,
        className: 'bg-slate-700/40 text-slate-300 border-slate-600',
      };
  }
}

export function fundAccountLabel(account?: string | null): string {
  switch (account) {
    case 'WAKAF_ABADI':
      return 'Pokok Wakaf Abadi';
    case 'WAKAF_TEMPORER':
      return 'Pokok Wakaf Temporer';
    case 'HASIL_PENGELOLAAN':
      return 'Hasil Pengelolaan';
    case 'OPERASIONAL_NAZHIR':
      return 'Hak Operasional Nazhir';
    case 'INFAK_TALANGAN':
      return 'Infak Talangan MDR';
    default:
      return account || 'Umum';
  }
}

export function programTypeLabel(type: string): string {
  switch (type) {
    case 'WAKAF_PRODUKTIF':
      return 'Wakaf Produktif';
    case 'PENDIDIKAN':
      return 'Pendidikan';
    case 'MASJID':
      return 'Masjid & Sosial';
    case 'CSR':
      return 'CSR Syariah';
    default:
      return type;
  }
}

export function assetCategoryLabel(category: string): string {
  switch (category) {
    case 'FISIK':
      return 'Aset Fisik';
    case 'LIKUID':
      return 'Kas & Deposito LKS-PWU';
    case 'INVESTASI_SYARIAH':
      return 'Investasi Syariah (CWLS/Sukuk)';
    default:
      return category;
  }
}
