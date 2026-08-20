import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseKey);

async function testInsert() {
  console.log("Testing insert...");
  // We need an order ID and user ID.
  // Let's first fetch an order and a user.
  const { data: users, error: uErr } = await supabase.from('users').select('id').limit(1);
  if (uErr || !users.length) { console.error("No users found", uErr); return; }
  
  const { data: orders, error: oErr } = await supabase.from('orders').select('id').limit(1);
  if (oErr || !orders.length) { console.error("No orders found", oErr); return; }

  console.log(`Using order ${orders[0].id} and user ${users[0].id}`);

  const { data, error } = await supabase.from('messages').insert({
    order_id: orders[0].id,
    sender_id: users[0].id,
    content: "Test message"
  }).select();

  if (error) {
    console.error("INSERT ERROR:", error);
  } else {
    console.log("INSERT SUCCESS:", data);
  }
}

testInsert();
