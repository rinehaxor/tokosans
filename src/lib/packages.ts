import { getSupabaseAdmin } from './supabase';
import type { ManagedProduct } from './products';
import type { TopupDestinationFormat } from './topup-destination';

export type ProductPackage = { id: string; product_id: string; name: string; duration: string; price: number; active: boolean; digiflazz_sku?: string | null; requires_customer_no?: boolean; customer_no_label?: string | null; customer_no_format?: TopupDestinationFormat | null };

export async function getProductPackages(product: ManagedProduct): Promise<ProductPackage[]> {
  try {
    const { data, error } = await getSupabaseAdmin().from('product_packages').select('*').eq('product_id', product.id).order('price');
    if (error) throw error;
    if (data?.length) return data as ProductPackage[];
  } catch (error) { console.error('Packages query error:', error); }
  return [{ id: product.id, product_id: product.id, name: product.duration, duration: product.duration, price: product.price, active: product.active !== false }];
}

export function getDefaultProductPackage(product: ManagedProduct, packages: ProductPackage[]): ProductPackage | undefined {
  const activePackages = packages.filter((item) => item.active);
  return activePackages.find((item) => item.duration.trim().toLowerCase() === product.duration.trim().toLowerCase()) ?? activePackages[0];
}

export function isTopupPackage(item: ProductPackage): boolean {
  return Boolean(item.digiflazz_sku?.trim());
}

export async function getTopupCatalog() {
  const catalog = new Map<string, { topupPrice: number | null; hasTopup: boolean; hasPremium: boolean }>();
  try {
    const db = getSupabaseAdmin();
    const pageSize = 500;
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await db.from('product_packages')
        .select('product_id,price,active,digiflazz_sku').order('id').range(start, start + pageSize - 1);
      if (error) throw error;
      for (const row of data ?? []) {
        const product = catalog.get(row.product_id) ?? { topupPrice: null, hasTopup: false, hasPremium: false };
        if (row.digiflazz_sku?.trim()) {
          product.hasTopup = true;
          if (row.active) product.topupPrice = Math.min(product.topupPrice ?? row.price, row.price);
        } else if (row.active) {
          product.hasPremium = true;
        }
        catalog.set(row.product_id, product);
      }
      if (!data || data.length < pageSize) break;
    }
  } catch (error) {
    console.error('Topup catalog query error:', error);
  }
  return catalog;
}
