import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

import { corsHeaders, json, requireEnv } from "../_shared/http.ts";

// Confirms a fee settlement the moment Razorpay Checkout returns success in the
// app — the reliable path, independent of the webhook. The client hands us the
// order id, payment id and the checkout signature; we verify that signature with
// our KEY SECRET (so it cannot be forged), re-check the payment is actually
// captured straight from Razorpay, then post the ledger credit via the same
// exactly-once RPC the webhook uses. The webhook stays on as a backup.

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });

  let body: { orderId?: string; paymentId?: string; signature?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Invalid JSON body." });
  }
  const { orderId, paymentId, signature } = body;
  if (!orderId || !paymentId || !signature) {
    return json(400, { error: "Missing orderId, paymentId or signature." });
  }

  let supabaseUrl: string, serviceRoleKey: string, keyId: string, keySecret: string;
  try {
    supabaseUrl = requireEnv("SUPABASE_URL");
    serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
    keyId = requireEnv("RAZORPAY_KEY_ID");
    keySecret = requireEnv("RAZORPAY_KEY_SECRET");
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : "Server not configured." });
  }

  // 1. Verify the checkout signature: HMAC_SHA256(order_id|payment_id, keySecret).
  const expected = await hmacHex(keySecret, `${orderId}|${paymentId}`);
  if (!timingSafeEqual(expected, signature)) {
    return json(400, { error: "Signature verification failed." });
  }

  // 2. Re-fetch the payment from Razorpay (never trust the client) and require it
  // to be captured for this exact order before crediting anything.
  const payRes = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
    headers: { authorization: "Basic " + btoa(`${keyId}:${keySecret}`) },
  });
  const payment = await payRes.json().catch(() => null);
  if (!payRes.ok || !payment?.id) {
    return json(502, { error: "Could not verify payment with Razorpay." });
  }
  if (payment.order_id !== orderId) {
    return json(400, { error: "Payment does not match the order." });
  }
  if (payment.status !== "captured") {
    // Authorized-but-not-captured, failed, etc. — don't credit; the webhook will
    // finalize if/when it captures.
    return json(200, { pending: true, status: payment.status });
  }

  // 3. Post the ledger credit via the exactly-once, amount-checked RPC.
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { data: outcome, error: rpcErr } = await admin.rpc("apply_fee_settlement_payment", {
    p_order_id: orderId,
    p_payment_id: paymentId,
    p_amount_paise: typeof payment.amount === "number" ? payment.amount : null,
  });
  if (rpcErr) return json(500, { error: "Could not record the settlement." });

  // 'ok' and 'already_processed' both mean the ledger is settled for this order.
  const settled = outcome === "ok" || outcome === "already_processed";
  return json(200, { settled, outcome });
});
