-- Run this SQL in your Supabase SQL Editor to fix the messages table RLS policies
DROP POLICY IF EXISTS "Participants can view messages." ON public.messages;
DROP POLICY IF EXISTS "Participants can insert messages." ON public.messages;

CREATE POLICY "Participants can view messages." ON public.messages FOR SELECT USING (
  order_id IN (SELECT id FROM public.orders)
);

CREATE POLICY "Participants can insert messages." ON public.messages FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND
  order_id IN (SELECT id FROM public.orders)
);
