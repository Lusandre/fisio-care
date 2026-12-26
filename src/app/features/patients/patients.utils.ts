export const STATUS_BADGE_CLASSES = {
  amber:
    'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200',
  emerald:
    'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200',
  sky: 'border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-200',
  rose: 'border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200',
} as const;

export function formatEsDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso ?? '').trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : iso;
}

export function evaBadgeClass(eva: number): string {
  if (eva >= 7) return STATUS_BADGE_CLASSES.rose;
  if (eva >= 4) return STATUS_BADGE_CLASSES.amber;
  return STATUS_BADGE_CLASSES.emerald;
}

export function isClinicalSafetyTag(tag: string): boolean {
  const lower = tag.toLowerCase();
  return (
    lower.includes('alergia') ||
    lower.includes('cirug') ||
    lower.includes('marcapaso') ||
    lower.includes('implante')
  );
}

export function normalizeSearchText(value: string): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeCompactId(value: string): string {
  return normalizeSearchText(value).replace(/[\s.\-()+]/g, '');
}

export function mimeTypeToExtension(mimeType: string): string {
  const clean = (mimeType ?? '').toLowerCase().trim();
  if (clean === 'application/pdf') return 'pdf';
  if (clean === 'image/png') return 'png';
  if (clean === 'image/jpeg' || clean === 'image/jpg') return 'jpg';
  if (clean === 'image/gif') return 'gif';
  if (clean === 'image/webp') return 'webp';
  return 'webp';
}
