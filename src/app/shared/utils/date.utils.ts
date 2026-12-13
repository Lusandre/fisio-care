export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatIsoDate(dt);
}

export function isWeekendIso(iso: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  if (!match) return false;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const day = dt.getDay();
  return day === 0 || day === 6;
}

export function nextWeekdayIso(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  if (!match) return iso;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const day = dt.getDay();
  if (day === 6) {
    dt.setDate(dt.getDate() + 2);
  } else if (day === 0) {
    dt.setDate(dt.getDate() + 1);
  }
  return formatIsoDate(dt);
}
