-- 1. Add columns to orders table
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'online';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS cash_payment_confirmed BOOLEAN DEFAULT false;

-- 2. Drop the old report_swap_issue function if it exists
DROP FUNCTION IF EXISTS public.report_swap_issue(UUID, TEXT);

-- 3. Create the generalized report_order_issue function
CREATE OR REPLACE FUNCTION report_order_issue(target_order_id UUID, reason TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_my_order RECORD;
  v_service RECORD;
BEGIN
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL THEN
    RAISE EXCEPTION 'Invalid order.';
  END IF;

  -- For swap orders, only the buyer_id (the person who placed the linked order) can dispute their side
  -- For paid orders, the buyer can dispute it OR the seller can dispute it (e.g. buyer didn't pay cash)
  IF v_my_order.type = 'swap' THEN
    IF v_my_order.buyer_id != auth.uid() THEN
      RAISE EXCEPTION 'Not authorized to report an issue for this swap order.';
    END IF;
  ELSE
    SELECT * INTO v_service FROM public.services WHERE id = v_my_order.service_id;
    IF v_my_order.buyer_id != auth.uid() AND v_service.seller_id != auth.uid() THEN
      RAISE EXCEPTION 'Not authorized to report an issue for this order.';
    END IF;
  END IF;

  UPDATE public.orders SET status = 'disputed', dispute_reason = reason WHERE id = target_order_id;
END;
$$;

-- 4. Generalize get_user_disputes to count ALL disputes where the user was acting as the provider/seller
CREATE OR REPLACE FUNCTION get_user_disputes(target_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  dispute_count INTEGER;
BEGIN
  -- Count 1: Swap disputes where the target user was supposed to provide a service (they are the receiver of the disputed order)
  -- Count 2: Paid order disputes where the target user was the seller
  SELECT count(*) INTO dispute_count
  FROM public.orders o
  LEFT JOIN public.swap_offers so1 ON o.swap_offer_id = so1.id
  LEFT JOIN public.swap_offers so2 ON so1.matched_offer_id = so2.id
  LEFT JOIN public.services s ON o.service_id = s.id
  WHERE o.status = 'disputed' 
  AND (
    (o.type = 'swap' AND so2.user_id = target_user_id) OR
    (o.type = 'paid' AND s.seller_id = target_user_id)
  );
  
  RETURN dispute_count;
END;
$$;

-- 5. Create get_buyer_disputes to count disputes where the user was the buyer
CREATE OR REPLACE FUNCTION get_buyer_disputes(target_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  dispute_count INTEGER;
BEGIN
  SELECT count(*) INTO dispute_count
  FROM public.orders o
  WHERE o.status = 'disputed' 
  AND o.buyer_id = target_user_id;
  
  RETURN dispute_count;
END;
$$;
