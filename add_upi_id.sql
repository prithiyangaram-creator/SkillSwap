-- Run this SQL in your Supabase SQL Editor to add the upi_id column to the users table
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS upi_id TEXT;
