-- 1. Create a function to update the status of a paid order
CREATE OR REPLACE FUNCTION update_paid_order_status(target_order_id UUID, new_status TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order RECORD;
  v_service RECORD;
BEGIN
  -- Validate inputs
  IF new_status NOT IN ('in_progress', 'delivered') THEN
    RAISE EXCEPTION 'Invalid status transition. Allowed: in_progress, delivered.';
  END IF;

  -- Fetch the order
  SELECT * INTO v_order FROM public.orders WHERE id = target_order_id;
  IF v_order IS NULL OR v_order.type != 'paid' THEN
    RAISE EXCEPTION 'Invalid or non-paid order.';
  END IF;

  -- Fetch the associated service to check seller permissions
  SELECT * INTO v_service FROM public.services WHERE id = v_order.service_id;
  IF v_service IS NULL THEN
    RAISE EXCEPTION 'Associated service not found.';
  END IF;

  -- Security check: only the seller can update status to in_progress or delivered
  IF v_service.seller_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to update this order status.';
  END IF;

  -- Ensure valid transitions (placed -> in_progress -> delivered)
  IF new_status = 'in_progress' AND v_order.status != 'placed' THEN
    RAISE EXCEPTION 'Order must be placed to mark as in_progress.';
  END IF;
  
  IF new_status = 'delivered' AND v_order.status != 'in_progress' THEN
    RAISE EXCEPTION 'Order must be in_progress to mark as delivered.';
  END IF;

  -- Update the status
  UPDATE public.orders SET status = new_status WHERE id = target_order_id;
END;
$$;

-- 2. Create a function for buyers to confirm receipt of a paid order
CREATE OR REPLACE FUNCTION confirm_paid_receipt(target_order_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order RECORD;
BEGIN
  -- Fetch the order
  SELECT * INTO v_order FROM public.orders WHERE id = target_order_id;
  IF v_order IS NULL OR v_order.type != 'paid' THEN
    RAISE EXCEPTION 'Invalid or non-paid order.';
  END IF;

  -- Security check: only the buyer can confirm receipt
  IF v_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to confirm receipt for this order.';
  END IF;

  IF v_order.status != 'delivered' THEN
    RAISE EXCEPTION 'Order must be delivered before confirming receipt.';
  END IF;

  -- Update the order fields
  -- For cash orders, mark cash_paid, for online, released
  IF v_order.payment_method = 'cash' THEN
    UPDATE public.orders SET 
      status = 'completed', 
      payment_status = 'cash_paid',
      receiver_confirmed = true,
      cash_payment_confirmed = true
    WHERE id = target_order_id;
  ELSE
    UPDATE public.orders SET 
      status = 'completed', 
      payment_status = 'released',
      receiver_confirmed = true
    WHERE id = target_order_id;
  END IF;
END;
$$;

-- 3. Create the trigger function to block direct client updates
CREATE OR REPLACE FUNCTION enforce_order_rpc_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only enforce this restriction for authenticated or anonymous clients,
  -- NOT for postgres/service_role which run SECURITY DEFINER RPCs.
  IF current_role IN ('authenticated', 'anon') THEN
    -- Check if protected columns are being modified directly
    IF NEW.status IS DISTINCT FROM OLD.status OR
       NEW.payment_status IS DISTINCT FROM OLD.payment_status OR
       NEW.receiver_confirmed IS DISTINCT FROM OLD.receiver_confirmed OR
       NEW.cash_payment_confirmed IS DISTINCT FROM OLD.cash_payment_confirmed THEN
       
      RAISE EXCEPTION 'Direct updates to status, payment_status, or confirmation flags are not allowed. Please use the appropriate RPC (e.g., update_paid_order_status, confirm_paid_receipt).';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Attach the trigger to the orders table
DROP TRIGGER IF EXISTS tr_enforce_order_rpc_mutations ON public.orders;
CREATE TRIGGER tr_enforce_order_rpc_mutations
BEFORE UPDATE ON public.orders
FOR EACH ROW
EXECUTE FUNCTION enforce_order_rpc_mutations();
