-- Create a debug function
CREATE OR REPLACE FUNCTION get_debug_state()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  res json;
BEGIN
  SELECT json_build_object(
    'orders', (SELECT json_agg(o) FROM public.orders o),
    'swap_offers', (SELECT json_agg(s) FROM public.swap_offers s)
  ) INTO res;
  RETURN res;
END;
$$;
