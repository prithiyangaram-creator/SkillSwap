import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// Load env vars manually
const envPath = path.resolve(process.cwd(), '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const envVars = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    const key = match[1].trim();
    let val = match[2].trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    envVars[key] = val;
  }
});

const supabaseUrl = envVars.VITE_SUPABASE_URL;
const supabaseKey = envVars.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase URL or Key");
  process.exit(1);
}

// NOTE: Usually you need a SERVICE_ROLE_KEY to bypass RLS and insert without a logged in user.
// However, the policies we created might allow inserting, or we might need to authenticate.
// Since the anon key has limited privileges depending on RLS, let's temporarily authenticate a dummy user, or just rely on RLS being open. 
// Wait, our RLS policies: 
// Categories: "Categories are viewable by everyone." (No INSERT policy, so it will fail!)
// Services: "Sellers can insert their own services."

// To seed properly from a client without service role, we need an admin key, or we can just disable RLS temporarily, OR output SQL.
// Since the user ran the SQL script, we can generate a SQL seed script for them to run in Supabase SQL editor! This is much more reliable and avoids needing the service role key.

console.log("Since RLS is enabled, please execute the generated 'seed_data.sql' in your Supabase SQL Editor.");
