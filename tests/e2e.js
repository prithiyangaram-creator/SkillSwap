import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Parse .env.local to get Supabase URL and Key
const envPath = path.resolve(process.cwd(), '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)="?(.*?)"?$/);
  if (match) {
    env[match[1]] = match[2];
  }
});

const SUPABASE_URL = env['VITE_SUPABASE_URL'];
const SUPABASE_KEY = env['VITE_SUPABASE_ANON_KEY'];

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing Supabase URL or Key in .env.local");
  process.exit(1);
}

// Utility to create isolated Supabase clients for different users
function createClientForUser() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    }
  });
}

const results = [];
function reportResult(name, passed, details = '') {
  results.push({ name, passed, details });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name}`);
  if (!passed && details) {
    console.error(`       -> ${details}`);
  }
}

async function runTests() {
  console.log("Starting E2E and Security Test Pass...\n");

  const clientA = createClientForUser();
  const clientB = createClientForUser();
  const clientC = createClientForUser();

  const timestamp = Date.now();
  const emailA = `testA_${timestamp}@example.com`;
  const emailB = `testB_${timestamp}@example.com`;
  const emailC = `testC_${timestamp}@example.com`;
  const pass = 'password123';

  console.log("1. Setting up test users...");
  try {
    await clientA.auth.signUp({ email: emailA, password: pass });
    await clientB.auth.signUp({ email: emailB, password: pass });
    await clientC.auth.signUp({ email: emailC, password: pass });

    await clientA.auth.signInWithPassword({ email: emailA, password: pass });
    await clientB.auth.signInWithPassword({ email: emailB, password: pass });
    await clientC.auth.signInWithPassword({ email: emailC, password: pass });

    const userA = (await clientA.auth.getUser()).data.user;
    const userB = (await clientB.auth.getUser()).data.user;
    const userC = (await clientC.auth.getUser()).data.user;

    if (!userA || !userB || !userC) {
      throw new Error("Failed to authenticate test users. Is email confirmation required?");
    }

    reportResult("User Setup", true);

    console.log("\n2. Testing RLS & RPC Security Isolation...");

    // Setup: User A posts a service
    const { data: cat } = await clientA.from('categories').select('id').limit(1).single();
    const { data: service, error: sErr } = await clientA.from('services').insert({
      seller_id: userA.id,
      title: 'Test Service',
      category_id: cat?.id || null,
      price: 10
    }).select().single();

    if (sErr) throw sErr;

    // Setup: User B books the service (Paid order)
    const { data: order, error: oErr } = await clientB.from('orders').insert({
      buyer_id: userB.id,
      service_id: service.id,
      status: 'placed',
      payment_status: 'held',
      type: 'paid'
    }).select().single();

    if (oErr) throw oErr;

    // Test: User B tries to manually update the order to 'completed' (Bypassing confirmation)
    const { error: updErr } = await clientB.from('orders').update({ status: 'completed' }).eq('id', order.id);
    
    // Wait, participants CAN update orders (e.g. to set receiver_confirmed = true) according to RLS!
    // But does RLS prevent them from setting status = 'completed'?
    // Ah, the RLS policy is: "Participants can update orders." 
    // Wait! If they can update it directly, they CAN bypass the RPC unless we check in a trigger or the RLS policy prevents it.
    // Let's see what happens.
    if (!updErr) {
        // Did the update succeed?
        const { data: checkOrder } = await clientA.from('orders').select('status').eq('id', order.id).single();
        if (checkOrder.status === 'completed') {
            reportResult("Bypass Protection (Orders)", false, "User B was able to directly update order status to completed via RLS.");
        } else {
             reportResult("Bypass Protection (Orders)", true, "Update succeeded but status did not change? (Unexpected)");
        }
    } else {
        reportResult("Bypass Protection (Orders)", true, "RLS successfully blocked direct status update.");
    }

    // Test: User C tries to report issue on User B's order
    const { error: rpcErr } = await clientC.rpc('report_order_issue', { target_order_id: order.id, reason: 'test' });
    if (rpcErr) {
        reportResult("RPC Isolation (report_order_issue)", true, "User C successfully blocked from reporting issue on A/B order.");
    } else {
        reportResult("RPC Isolation (report_order_issue)", false, "User C was able to report an issue on an order they don't own.");
    }


    console.log("\n3. Testing Core Swap Flow...");
    // Setup: Skills
    const { data: skills } = await clientA.from('skills').select('id').limit(2);
    if (skills.length < 2) {
       reportResult("Core Swap Flow", false, "Not enough skills in database to test swaps.");
    } else {
        const skill1 = skills[0].id;
        const skill2 = skills[1].id;

        // User A offers Skill 1 for Skill 2
        const { data: offerA, error: oaErr } = await clientA.from('swap_offers').insert({
            user_id: userA.id, offering_skill_id: skill1, wanting_skill_id: skill2
        }).select().single();

        // User B offers Skill 2 for Skill 1
        const { data: offerB, error: obErr } = await clientB.from('swap_offers').insert({
            user_id: userB.id, offering_skill_id: skill2, wanting_skill_id: skill1
        }).select().single();

        if (oaErr || obErr) throw new Error("Failed to create swap offers");

        // User C tries to accept A's offer matching B's offer
        const { error: acceptCErr } = await clientC.rpc('accept_swap', { my_offer_id: offerA.id, match_offer_id: offerB.id });
        if (acceptCErr) {
             reportResult("RPC Isolation (accept_swap)", true, "User C successfully blocked from accepting A's swap.");
        } else {
             reportResult("RPC Isolation (accept_swap)", false, "User C was able to accept a swap they don't own.");
        }

        // User A accepts the swap
        const { error: acceptAErr } = await clientA.rpc('accept_swap', { my_offer_id: offerA.id, match_offer_id: offerB.id });
        if (acceptAErr) {
            reportResult("Core Swap Flow (Accept)", false, "User A failed to accept swap: " + acceptAErr.message);
        } else {
            // Check if orders were created
            const { data: swapOrders } = await clientA.from('orders').select('*').eq('swap_offer_id', offerA.id);
            if (swapOrders && swapOrders.length === 1) { // User A can only see their own order for their offer, but wait, they can see B's order if policy allows.
                reportResult("Core Swap Flow (Orders created)", true);
                
                // Let's test Race Condition! User B tries to accept the SAME offers now.
                const { error: raceErr } = await clientB.rpc('accept_swap', { my_offer_id: offerB.id, match_offer_id: offerA.id });
                if (raceErr) {
                    reportResult("Edge Case: Race Condition (Accept)", true, "Second accept correctly failed: " + raceErr.message);
                } else {
                    reportResult("Edge Case: Race Condition (Accept)", false, "Second accept succeeded, which shouldn't happen if already matched.");
                }

                const myOrder = swapOrders[0];
                
                // Test Chat Scoping
                await clientA.from('messages').insert({ order_id: myOrder.id, sender_id: userA.id, content: 'Hello' });
                const { data: cMsgs } = await clientC.from('messages').select('*').eq('order_id', myOrder.id);
                if (cMsgs && cMsgs.length === 0) {
                    reportResult("Chat Scoping", true, "User C cannot see messages from User A's order.");
                } else {
                    reportResult("Chat Scoping", false, "User C can see messages!");
                }

                // Test Confirm Receipt Flow
                await clientA.rpc('confirm_swap_receipt', { target_order_id: myOrder.id });
                
                // Get User B's order to confirm it
                const { data: bOrders } = await clientB.from('orders').select('*').eq('swap_offer_id', offerB.id);
                if (bOrders && bOrders.length > 0) {
                     await clientB.rpc('confirm_swap_receipt', { target_order_id: bOrders[0].id });
                     
                     // Check if completed
                     const { data: finalOrder } = await clientA.from('orders').select('status').eq('id', myOrder.id).single();
                     if (finalOrder.status === 'completed') {
                         reportResult("Core Swap Flow (Completion)", true, "Both parties confirmed and status changed to completed.");
                         
                         // Test: Cancel completed order
                         const { error: cancelErr } = await clientA.rpc('cancel_swap', { target_order_id: myOrder.id });
                         if (cancelErr) {
                              reportResult("Edge Case: Cancel Completed", true, "Correctly prevented cancellation of completed order: " + cancelErr.message);
                         } else {
                              reportResult("Edge Case: Cancel Completed", false, "Allowed cancellation of completed order!");
                         }

                     } else {
                         reportResult("Core Swap Flow (Completion)", false, "Status is not completed: " + finalOrder.status);
                     }
                }
                
            } else {
                reportResult("Core Swap Flow (Orders created)", false, "Expected orders to be created but didn't find them.");
            }
        }
    }

  } catch (err) {
    console.error("Test execution failed:", err);
  }

  console.log("\nFinished Test Pass.");
}

runTests();
