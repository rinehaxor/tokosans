import { createHmac, timingSafeEqual } from 'node:crypto';
import type { APIRoute } from 'astro';
import { getSupabaseAdmin } from '../../../../lib/supabase';
import { applyDigiflazzUpdate } from '../../../../lib/topup';

function matches(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const POST: APIRoute = async ({ request, url }) => {
  const body = Buffer.from(await request.arrayBuffer());
  const secret = process.env.DIGIFLAZZ_WEBHOOK_SECRET ?? import.meta.env.DIGIFLAZZ_WEBHOOK_SECRET;
  const token = process.env.DIGIFLAZZ_WEBHOOK_TOKEN ?? import.meta.env.DIGIFLAZZ_WEBHOOK_TOKEN;
  const providedToken = request.headers.get('x-webhook-token') ?? url.searchParams.get('token') ?? '';
  const signature = request.headers.get('x-hub-signature') ?? '';

  const authorized = secret
    ? matches(signature, 'sha1=' + createHmac('sha1', secret).update(body).digest('hex'))
    : Boolean(token && matches(providedToken, token));
  if (!authorized) return new Response('Unauthorized', { status: 401 });
  if (request.headers.get('x-digiflazz-event') === 'ping') return new Response('OK');

  let payload;
  try {
    payload = JSON.parse(body.toString('utf8'));
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }

  const { ref_id, buyer_sku_code, customer_no, status, sn } = payload?.data ?? payload ?? {};
  if (![ref_id, buyer_sku_code, customer_no, status].every((value) => typeof value === 'string' && value.trim())) {
    return new Response('Invalid transaction', { status: 400 });
  }

  try {
    await applyDigiflazzUpdate(getSupabaseAdmin(), { ref_id, buyer_sku_code, customer_no, status, sn: typeof sn === 'string' ? sn : undefined });
    return new Response('OK');
  } catch (error) {
    console.error('[Digiflazz webhook]', error);
    return new Response('Failed to update transaction', { status: 500 });
  }
};
