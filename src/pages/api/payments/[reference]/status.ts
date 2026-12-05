import type { APIRoute } from 'astro';
import { getSupabaseAdmin } from '../../../../lib/supabase';
import { assignAccount, markOrderPaid, triggerEmailDelivery } from '../../../../lib/order-fulfillment';
import { checkTokopayOrder, isTokopaySuccessful } from '../../../../lib/tokopay';
import { processTopupFulfillment } from '../../../../lib/topup';

export const GET: APIRoute = async ({ params }) => {
  const reference = params.reference;
  if (!reference) return Response.json({ message: 'Pembayaran tidak ditemukan.' }, { status: 404 });

  try {
    const db = getSupabaseAdmin();
    const { data, error } = await db.from('payments')
      .select('id,amount,status,provider,qr_string,qr_image_url,order_id,created_at,orders!inner(customer_email,status)')
      .eq('reference_id', reference).maybeSingle();
    if (error) throw error;
    if (!data) return Response.json({ message: 'Pembayaran tidak ditemukan.' }, { status: 404 });

    const expiresAt = new Date(data.created_at).getTime() + 15 * 60 * 1000;
    if (data.provider === 'tokopay' && data.status !== 'paid') {
      const tokopay = await checkTokopayOrder(reference).catch((error) => {
        console.error('[Tokopay] Gagal cek pembayaran:', error instanceof Error ? error.name : 'UnknownError');
        return null;
      });
      if (tokopay && isTokopaySuccessful(tokopay.status)) {
        const { error: paymentError } = await db.from('payments')
          .update({ status: 'paid', provider_transaction_id: tokopay.trx_id ?? null, paid_at: new Date().toISOString() })
          .eq('id', data.id).neq('status', 'paid');
        if (paymentError) throw paymentError;
        data.status = 'paid';
      } else if (data.status === 'pending' && Date.now() >= expiresAt) {
        const { data: cancelled, error: expireError } = await db.from('payments')
          .update({ status: 'cancelled', qr_string: null, qr_image_url: null })
          .eq('id', data.id).eq('status', 'pending').select('id').maybeSingle();
        if (expireError) throw expireError;
        if (cancelled) {
          const { error: orderError } = await db.from('orders').update({ status: 'cancelled' }).eq('id', data.order_id).eq('status', 'pending');
          if (orderError) throw orderError;
          data.status = 'cancelled';
        } else {
          const { data: current, error: statusError } = await db.from('payments').select('status').eq('id', data.id).single();
          if (statusError) throw statusError;
          data.status = current.status;
        }
      }
    }

    const order = Array.isArray(data.orders) ? data.orders[0] : data.orders;
    const response: Record<string, unknown> = {
      amount: data.amount,
      status: data.status,
      customerEmail: order?.customer_email ?? null,
      qrString: data.status === 'pending' ? data.qr_string : null,
      qrImageUrl: data.status === 'pending' ? data.qr_image_url : null,
      expiresAt: new Date(expiresAt).toISOString(),
    };

    if (data.status === 'paid') {
      let topup = null;
      if (data.provider === 'tokopay') {
        if (!['paid', 'processing', 'completed'].includes(order?.status)) await markOrderPaid(db, data.order_id, reference);
        topup = await processTopupFulfillment(db, data.order_id, reference, data.created_at);
      }
      if (topup) {
        response.topup = topup;
      } else {
        const account = await assignAccount(db, data.order_id);
        triggerEmailDelivery(db, data.order_id, account).catch((error) => console.error('[Email] Pengiriman akun gagal:', error));
        response.account = account ? { login: account.login, password: account.password, terms: account.terms } : null;
      }
    }

    return Response.json(response, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Status pembayaran]', error);
    return Response.json({ message: 'Gagal mengambil status pembayaran.' }, { status: 500 });
  }
};
