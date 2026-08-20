ALTER TABLE public.orders 
ADD COLUMN IF NOT EXISTS swap_offer_id UUID REFERENCES public.swap_offers(id);

-- Update RLS for orders to allow swap participants to see each other's linked orders
DROP POLICY IF EXISTS "Users can view their own orders." ON public.orders;
CREATE POLICY "Users can view their own orders." ON public.orders FOR SELECT USING (
  auth.uid() = buyer_id 
  OR auth.uid() IN (SELECT seller_id FROM public.services WHERE id = service_id)
  OR swap_offer_id IN (SELECT matched_offer_id FROM public.swap_offers WHERE user_id = auth.uid())
);

-- Update the existing accept_swap function
CREATE OR REPLACE FUNCTION accept_swap(my_offer_id UUID, match_offer_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  my_user_id UUID;
  match_user_id UUID;
BEGIN
  -- 1. Get user IDs and ensure offers exist and are open
  SELECT user_id INTO my_user_id FROM public.swap_offers WHERE id = my_offer_id AND status = 'open';
  SELECT user_id INTO match_user_id FROM public.swap_offers WHERE id = match_offer_id AND status = 'open';

  IF my_user_id IS NULL OR match_user_id IS NULL THEN
    RAISE EXCEPTION 'One or both swap offers are invalid or not open.';
  END IF;

  -- 2. Ensure the caller owns the "my_offer" (Security check)
  IF my_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to accept this swap.';
  END IF;

  -- 3. Update both swap offers to matched status
  UPDATE public.swap_offers SET status = 'matched', matched_offer_id = match_offer_id WHERE id = my_offer_id;
  UPDATE public.swap_offers SET status = 'matched', matched_offer_id = my_offer_id WHERE id = match_offer_id;

  -- 4. Create the two linked orders
  INSERT INTO public.orders (buyer_id, service_id, swap_offer_id, status, payment_status, type)
  VALUES (my_user_id, NULL, my_offer_id, 'placed', 'released', 'swap');

  INSERT INTO public.orders (buyer_id, service_id, swap_offer_id, status, payment_status, type)
  VALUES (match_user_id, NULL, match_offer_id, 'placed', 'released', 'swap');
END;
$$;

-- cancel_swap: Handles cancellation of a swap order
CREATE OR REPLACE FUNCTION cancel_swap(target_order_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_my_order RECORD;
  v_other_order RECORD;
  v_my_offer RECORD;
BEGIN
  -- 1. Fetch my order
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL OR v_my_order.type != 'swap' THEN
    RAISE EXCEPTION 'Invalid swap order.';
  END IF;

  -- 2. Security check
  IF v_my_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to cancel this swap.';
  END IF;

  -- 3. Fetch the linked swap offer
  SELECT * INTO v_my_offer FROM public.swap_offers WHERE id = v_my_order.swap_offer_id;
  IF v_my_offer IS NULL OR v_my_offer.matched_offer_id IS NULL THEN
    -- If it's already unlinked (e.g., from a previous failed cancellation), just cancel the order directly
    UPDATE public.orders SET status = 'cancelled' WHERE id = target_order_id;
    RETURN;
  END IF;

  -- 4. Fetch the other party's order (most recent)
  SELECT * INTO v_other_order FROM public.orders 
  WHERE swap_offer_id = v_my_offer.matched_offer_id 
  ORDER BY created_at DESC LIMIT 1;

  -- 5. Determine cancellation path
  IF v_my_order.status = 'placed' AND v_other_order.status = 'placed' THEN
    -- INSTANT CANCEL
    UPDATE public.orders SET status = 'cancelled' WHERE id IN (v_my_order.id, v_other_order.id);
    UPDATE public.swap_offers 
      SET status = 'open', matched_offer_id = NULL 
      WHERE id IN (v_my_offer.id, v_my_offer.matched_offer_id);
  ELSE
    -- MUTUAL CANCEL REQUEST
    -- Ensure it's not already completed/cancelled
    IF v_my_order.status IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION 'Cannot cancel an order in % status', v_my_order.status;
    END IF;
    UPDATE public.orders SET status = 'cancellation_requested' WHERE id = target_order_id;
  END IF;
END;
$$;

-- approve_swap_cancellation: Approves a pending cancellation request
CREATE OR REPLACE FUNCTION approve_swap_cancellation(target_order_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_my_order RECORD;
  v_other_order RECORD;
  v_my_offer RECORD;
BEGIN
  -- 1. Fetch my order
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL OR v_my_order.type != 'swap' THEN
    RAISE EXCEPTION 'Invalid swap order.';
  END IF;

  -- 2. Security check
  IF v_my_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to approve cancellation for this order.';
  END IF;

  -- 3. Fetch the linked swap offer and other order
  SELECT * INTO v_my_offer FROM public.swap_offers WHERE id = v_my_order.swap_offer_id;
  SELECT * INTO v_other_order FROM public.orders 
  WHERE swap_offer_id = v_my_offer.matched_offer_id 
  ORDER BY created_at DESC LIMIT 1;

  -- 4. Verify the other party requested cancellation
  IF v_other_order.status != 'cancellation_requested' THEN
    RAISE EXCEPTION 'No pending cancellation request from the other party.';
  END IF;

  -- 5. Execute full cancellation
  UPDATE public.orders SET status = 'cancelled' WHERE id IN (v_my_order.id, v_other_order.id);
  UPDATE public.swap_offers 
    SET status = 'open', matched_offer_id = NULL 
    WHERE id IN (v_my_offer.id, v_my_offer.matched_offer_id);
END;
$$;
