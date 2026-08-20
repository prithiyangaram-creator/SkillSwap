-- Run this SQL in your Supabase SQL Editor to fix the Chat Bot!
CREATE OR REPLACE FUNCTION simulate_bot_reply(p_order_id UUID, p_sender_id UUID, p_content TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.messages (order_id, sender_id, content)
  VALUES (p_order_id, p_sender_id, p_content);
END;
$$;
