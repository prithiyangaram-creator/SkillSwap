-- 1. Add columns to orders table
ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS receiver_confirmed BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS dispute_reason TEXT;

-- 2. Modify accept_swap RPC to set payment_status to 'held'
CREATE OR REPLACE FUNCTION accept_swap(my_offer_id UUID, match_offer_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  my_user_id UUID;
  match_user_id UUID;
BEGIN
  SELECT user_id INTO my_user_id FROM public.swap_offers WHERE id = my_offer_id AND status = 'open';
  SELECT user_id INTO match_user_id FROM public.swap_offers WHERE id = match_offer_id AND status = 'open';

  IF my_user_id IS NULL OR match_user_id IS NULL THEN
    RAISE EXCEPTION 'One or both swap offers are invalid or not open.';
  END IF;

  IF my_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to accept this swap.';
  END IF;

  UPDATE public.swap_offers SET status = 'matched', matched_offer_id = match_offer_id WHERE id = my_offer_id;
  UPDATE public.swap_offers SET status = 'matched', matched_offer_id = my_offer_id WHERE id = match_offer_id;

  INSERT INTO public.orders (buyer_id, service_id, swap_offer_id, status, payment_status, type)
  VALUES (my_user_id, NULL, my_offer_id, 'placed', 'held', 'swap');

  INSERT INTO public.orders (buyer_id, service_id, swap_offer_id, status, payment_status, type)
  VALUES (match_user_id, NULL, match_offer_id, 'placed', 'held', 'swap');
END;
$$;

-- 3. New RPC to confirm receipt
CREATE OR REPLACE FUNCTION confirm_swap_receipt(target_order_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_my_order RECORD;
  v_other_order RECORD;
  v_my_offer RECORD;
BEGIN
  -- Fetch my order
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL OR v_my_order.type != 'swap' THEN
    RAISE EXCEPTION 'Invalid swap order.';
  END IF;

  -- Security check: only the buyer of the order (the receiver of the service) can confirm receipt
  IF v_my_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to confirm receipt for this order.';
  END IF;

  -- Mark my order as receiver_confirmed
  UPDATE public.orders SET receiver_confirmed = true WHERE id = target_order_id;

  -- Check the linked order
  SELECT * INTO v_my_offer FROM public.swap_offers WHERE id = v_my_order.swap_offer_id;
  IF v_my_offer IS NOT NULL AND v_my_offer.matched_offer_id IS NOT NULL THEN
    SELECT * INTO v_other_order FROM public.orders 
    WHERE swap_offer_id = v_my_offer.matched_offer_id 
    ORDER BY created_at DESC LIMIT 1;
    
    -- If both are confirmed, complete the swap
    IF v_other_order.receiver_confirmed = true THEN
      UPDATE public.orders SET status = 'completed', payment_status = 'released' 
      WHERE id IN (v_my_order.id, v_other_order.id);
    END IF;
  END IF;
END;
$$;

-- 4. New RPC to report an issue
CREATE OR REPLACE FUNCTION report_swap_issue(target_order_id UUID, reason TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_my_order RECORD;
BEGIN
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL OR v_my_order.type != 'swap' THEN
    RAISE EXCEPTION 'Invalid swap order.';
  END IF;

  IF v_my_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to report an issue for this order.';
  END IF;

  UPDATE public.orders SET status = 'disputed', dispute_reason = reason WHERE id = target_order_id;
END;
$$;

-- 5. New RPC to get user dispute count
CREATE OR REPLACE FUNCTION get_user_disputes(target_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  dispute_count INTEGER;
BEGIN
  -- Count orders that are disputed where the accused is target_user_id.
  -- The reporter is the buyer of the disputed order.
  -- The target_user_id is the user of the linked matched offer.
  SELECT count(*) INTO dispute_count
  FROM public.orders o
  JOIN public.swap_offers so1 ON o.swap_offer_id = so1.id
  JOIN public.swap_offers so2 ON so1.matched_offer_id = so2.id
  WHERE o.status = 'disputed' AND so2.user_id = target_user_id;
  
  RETURN dispute_count;
END;
$$;
