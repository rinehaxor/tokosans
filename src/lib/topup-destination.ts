import type { ProductPackage } from './packages';
import type { ManagedProduct } from './products';

export const topupDestinationFormats = {
  generic: 'ID atau nomor tujuan',
  mobile_legends: 'Mobile Legends — User ID + Zone ID',
  free_fire: 'Free Fire — Player ID',
} as const;

export type TopupDestinationFormat = keyof typeof topupDestinationFormats;
const playerIdPattern = '[0-9]{4,32}';
export const zoneIdPattern = '[0-9]{1,32}';

export function isTopupDestinationFormat(value: unknown): value is TopupDestinationFormat {
  return typeof value === 'string' && Object.hasOwn(topupDestinationFormats, value);
}

function detectGame(value: string): TopupDestinationFormat | undefined {
  const words = value.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (/\b(?:mobile ?legends?|mlbb|top ?up ml)(?=\b|\d)/.test(words)) return 'mobile_legends';
  if (/\b(?:free ?fire|top ?up ff)(?=\b|\d)/.test(words)) return 'free_fire';
}

export function getTopupDestination(product: ManagedProduct, item: ProductPackage) {
  let format = item.customer_no_format;
  if (!isTopupDestinationFormat(format)) {
    const sku = item.digiflazz_sku?.trim().toLowerCase() ?? '';
    format = detectGame(`${item.name} ${item.duration}`)
      ?? detectGame(`${product.id} ${product.name} ${product.brand ?? ''}`)
      ?? detectGame(sku);
    if (!format && /^ml[-_]?\d/.test(sku)) format = 'mobile_legends';
    if (!format && /^ff(?:max)?[-_]?\d/.test(sku)) format = 'free_fire';
  }

  if (format === 'mobile_legends') return {
    format, label: 'User ID Mobile Legends', placeholder: '123456789', pattern: playerIdPattern, maxLength: 32,
    help: 'Lihat ID di profil game. Jika tertulis 123456789 (1234), isi User ID 123456789 dan Zone ID 1234.',
  };
  if (format === 'free_fire') return {
    format, label: 'Player ID Free Fire', placeholder: '1234567890', pattern: playerIdPattern, maxLength: 32,
    help: 'Salin Player ID (UID) dari profil Free Fire.',
  };
  return {
    format: 'generic' as const, label: item.customer_no_label?.trim() || topupDestinationFormats.generic,
    placeholder: '', pattern: '', maxLength: 64, help: 'Periksa ID atau nomor tujuan sebelum membayar.',
  };
}

export function parseTopupDestination(destination: ReturnType<typeof getTopupDestination>, form: FormData) {
  const customerNo = String(form.get('customer_no') ?? '').trim();
  const zoneId = String(form.get('zone_id') ?? '').trim();
  if (!customerNo) return { error: `${destination.label} wajib diisi.` };

  if (destination.format === 'generic') {
    const normalized = customerNo.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9][A-Za-z0-9().:_-]{3,63}$/.test(normalized)) return { error: 'Format nomor tujuan tidak valid.' };
    return { customerNo: normalized };
  }

  if (!new RegExp(`^${destination.pattern}$`).test(customerNo)) {
    return { error: `${destination.label} harus 4–32 digit angka.` };
  }
  if (destination.format === 'free_fire') return { customerNo };

  if (!zoneId) return { error: 'Zone ID (Server) Mobile Legends wajib diisi.' };
  if (!new RegExp(`^${zoneIdPattern}$`).test(zoneId)) return { error: 'Zone ID (Server) Mobile Legends harus 1–32 digit angka.' };
  return { customerNo: customerNo + zoneId };
}
