import type { APIRoute } from 'astro';
import { getSupabaseAdmin } from '../../../../lib/supabase';
import { isTokopayCancelled, isTokopaySuccessful } from '../../../../lib/tokopay';
import { assignAccount, markOrderPaid, triggerEmailDelivery } from '../../../../lib/order-fulfillment';
import { processTopupFulfillment } from '../../../../lib/topup';

export const POST: APIRoute = async ({ request, url }) => {
  const token = request.headers.get('x-webhook-token') ?? url.searchParams.get('token');
  const configuredToken = process.env.TOKOPAY_WEBHOOK_TOKEN ?? import.meta.env.TOKOPAY_WEBHOOK_TOKEN;
  if (!configuredToken || token !== configuredToken) return new Response('Unauthorized', { status: 401 });

  let payload;
  try {
    payload = await request.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const data = payload?.data ?? payload;
  const reference = String(data?.reff_id ?? data?.ref_id ?? data?.reference_id ?? payload?.reff_id ?? payload?.ref_id ?? payload?.reference_id ?? '');
  const status = data?.status ?? payload?.status;
  const transactionId = String(data?.trx_id ?? data?.transaction_id ?? payload?.trx_id ?? payload?.transaction_id ?? '');
  if (!reference) return new Response('Missing reference', { status: 400 });

  try {
    const db = getSupabaseAdmin();
    const { data: payment, error: paymentError } = await db.from('payments').select('id,order_id,status,created_at')
      .eq('reference_id', reference).eq('provider', 'tokopay').maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment) return new Response('Unknown reference', { status: 404 });

    if (isTokopaySuccessful(status)) {
      if (payment.status !== 'paid') {
        const { error } = await db.from('payments')
          .update({ status: 'paid', provider_transaction_id: transactionId || null, paid_at: new Date().toISOString() })
          .eq('id', payment.id).neq('status', 'paid');
        if (error) throw error;
      }
      await markOrderPaid(db, payment.order_id, reference);
      const topup = await processTopupFulfillment(db, payment.order_id, reference, payment.created_at);
      if (!topup) {
        const account = await assignAccount(db, payment.order_id);
        triggerEmailDelivery(db, payment.order_id, account).catch((error) => console.error('[Email] Pengiriman akun gagal:', error));
      }
    } else if (isTokopayCancelled(status) && payment.status === 'pending') {
      const { data: cancelled, error } = await db.from('payments')
        .update({ status: 'cancelled', qr_string: null, qr_image_url: null })
        .eq('id', payment.id).eq('status', 'pending').select('id').maybeSingle();
      if (error) throw error;
      if (cancelled) {
        const { error: orderError } = await db.from('orders').update({ status: 'cancelled' }).eq('id', payment.order_id).eq('status', 'pending');
        if (orderError) throw orderError;
      }
    }

    return new Response('OK');
  } catch (error) {
    console.error('[Tokopay webhook]', error);
    return new Response('Failed to update payment', { status: 500 });
  }
};
