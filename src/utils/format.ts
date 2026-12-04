export function formatRupiah(amount: number): string {
  const isNegative = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  return `${isNegative ? '-' : ''}Rp ${formatted}`;
}

export function formatTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationSince(isoString: string, nowMs: number = Date.now()): string {
  const start = new Date(isoString).getTime();
  if (Number.isNaN(start)) return '0m';
  const diffMins = Math.max(0, Math.floor((nowMs - start) / 60000));
  if (diffMins < 60) {
    return `${diffMins} mnt`;
  }
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hours}j ${mins}m` : `${hours} jam`;
}

export function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function calculateOrderTotals(
  items: { price: number; quantity: number }[],
  discountType: 'nominal' | 'percent',
  discountValue: number,
  dpAmount: number = 0
) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  let discountAmount = 0;
  if (discountType === 'percent') {
    const pct = Math.max(0, Math.min(100, discountValue));
    discountAmount = Math.round((subtotal * pct) / 100);
  } else {
    discountAmount = Math.max(0, Math.min(subtotal, discountValue));
  }
  const totalAfterDiscount = Math.max(0, subtotal - discountAmount);
  const effectiveDp = Math.max(0, Math.min(totalAfterDiscount, dpAmount));
  const remainingDue = Math.max(0, totalAfterDiscount - dpAmount);

  return {
    subtotal,
    discountAmount,
    totalAfterDiscount,
    effectiveDp,
    remainingDue,
  };
}
