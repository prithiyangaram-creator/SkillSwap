import { createClient } from '@supabase/supabase-js';
import fs from 'fs';

const url = process.env.VITE_SUPABASE_URL || 'https://plvqqeapyshyhqhetcru.supabase.co';
const key = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_vYmWP5hRXLcAgQ4eHHMZjA_g1BsWA-_';
const supabase = createClient(url, key);

async function check() {
  const { data: orders, error: ordersErr } = await supabase.from('orders').select('*');
  const { data: offers, error: offersErr } = await supabase.from('swap_offers').select('*');
  console.log("ORDERS:", JSON.stringify(orders, null, 2));
  console.log("OFFERS:", JSON.stringify(offers, null, 2));
}

check();
