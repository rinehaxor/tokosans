import { createDigiflazzOrder, getDigiflazzStatus } from './digiflazz';
import { getSupabaseAdmin } from './supabase';

type Database = ReturnType<typeof getSupabaseAdmin>;
type TopupStatus = ReturnType<typeof getDigiflazzStatus>;
type TopupUpdate = { ref_id: string; buyer_sku_code: string; customer_no: string; status: string; sn?: string };
type TopupItem = {
  id: string;
  price: number;
  product_name: string;
  digiflazz_sku?: string | null;
  customer_no?: string | null;
  digiflazz_ref_id?: string | null;
  digiflazz_status?: string | null;
  digiflazz_last_attempt_at?: string | null;
};

const RETRY_INTERVAL = 60_000;
const REFERENCE_LIFETIME = 90 * 24 * 60 * 60 * 1000;

async function getOrderItem(db: Database, orderId: string): Promise<TopupItem | null> {
  const { data, error } = await db.from('order_items').select('*').eq('order_id', orderId).limit(1).maybeSingle();
  if (error) throw error;
  return data as TopupItem | null;
}

function topupDetails(item: TopupItem, status = getDigiflazzStatus(item.digiflazz_status)) {
  return { productName: item.product_name, status };
}

export async function applyDigiflazzUpdate(db: Database, update: TopupUpdate) {
  const status = getDigiflazzStatus(update.status);
  const { data: item, error } = await db.from('order_items').select('id,digiflazz_status')
    .eq('digiflazz_ref_id', update.ref_id)
    .eq('digiflazz_sku', update.buyer_sku_code)
    .eq('customer_no', update.customer_no)
    .maybeSingle();
  if (error) throw error;
  if (!item || status === 'pending' || getDigiflazzStatus(item.digiflazz_status) !== 'pending') return;

  const updateQuery = db.from('order_items')
    .update({ digiflazz_status: status, digiflazz_sn: status === 'success' ? update.sn ?? null : null })
    .eq('id', item.id)
    .eq('digiflazz_ref_id', update.ref_id);
  const result = await (item.digiflazz_status == null
    ? updateQuery.is('digiflazz_status', null)
    : updateQuery.eq('digiflazz_status', item.digiflazz_status));
  if (result.error) throw result.error;
}

/** Dipanggil setelah pembayaran Tokopay terkonfirmasi lunas. */
export async function processTopupFulfillment(
  db: Database,
  orderId: string,
  reference: string,
  createdAt: string
) {
  const item = await getOrderItem(db, orderId);
  const sku = item?.digiflazz_sku?.trim();
  if (!item || !sku) return null;
  if (!item.customer_no) return topupDetails(item, 'failed');

  const status: TopupStatus = getDigiflazzStatus(item.digiflazz_status);
  if (status !== 'pending') return topupDetails(item, status);

  const age = Date.now() - Date.parse(createdAt);
  // Digiflazz memperlakukan ref yang dipakai kembali setelah 90 hari sebagai transaksi baru.
  if (!Number.isFinite(age) || age >= REFERENCE_LIFETIME - RETRY_INTERVAL) return topupDetails(item, 'failed');

  const previousAttempt = item.digiflazz_last_attempt_at ?? (item.digiflazz_ref_id ? createdAt : null);
  if (previousAttempt && Date.now() - Date.parse(previousAttempt) < RETRY_INTERVAL) return topupDetails(item);

  const ref = item.digiflazz_ref_id ?? reference;
  let claim = db.from('order_items')
    .update({ digiflazz_ref_id: ref, digiflazz_status: 'pending', digiflazz_last_attempt_at: new Date().toISOString() })
    .eq('id', item.id);
  claim = item.digiflazz_ref_id ? claim.eq('digiflazz_ref_id', ref) : claim.is('digiflazz_ref_id', null);
  claim = item.digiflazz_status == null ? claim.is('digiflazz_status', null) : claim.eq('digiflazz_status', item.digiflazz_status);
  claim = item.digiflazz_last_attempt_at
    ? claim.eq('digiflazz_last_attempt_at', item.digiflazz_last_attempt_at)
    : claim.is('digiflazz_last_attempt_at', null);

  const { data: claimed, error } = await claim.select('id').maybeSingle();
  if (error) throw error;
  if (claimed) {
    try {
      const result = await createDigiflazzOrder(ref, sku, item.customer_no, item.price);
      if (result.status) {
        await applyDigiflazzUpdate(db, {
          ref_id: ref, buyer_sku_code: sku, customer_no: item.customer_no, status: result.status, sn: result.sn,
        });
      }
    } catch (error) {
      // Respons yang tidak pasti akan dicek lagi dengan ref yang sama.
      console.error('[Top Up] Gagal memproses transaksi Digiflazz:', ref, error);
    }
  }

  return topupDetails(await getOrderItem(db, orderId) ?? item);
}
