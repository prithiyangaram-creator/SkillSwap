-- SkillSwap Database Schema (Supabase Postgres)

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- USERS (Extends Supabase Auth users)
CREATE TABLE public.users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE,
  avatar_url TEXT,
  bio TEXT,
  role_seller_enabled BOOLEAN DEFAULT false,
  skill_coins INTEGER DEFAULT 0,
  upi_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- CATEGORIES
CREATE TABLE public.categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  icon TEXT,
  image_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- SKILLS (Fixed taxonomy for exchanges)
CREATE TABLE public.skills (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT UNIQUE NOT NULL,
  category_id UUID REFERENCES public.categories(id)
);

-- SERVICES (Listings by sellers)
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  description TEXT,
  price NUMERIC(10, 2) DEFAULT 0,
  duration_mins INTEGER DEFAULT 60,
  delivery_type TEXT,
  image_url TEXT,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- SWAP OFFERS (For the Skill Exchange feature)
CREATE TABLE public.swap_offers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  offering_skill_id UUID REFERENCES public.skills(id) NOT NULL,
  wanting_skill_id UUID REFERENCES public.skills(id) NOT NULL,
  status TEXT DEFAULT 'open', -- open, matched, completed, cancelled
  matched_offer_id UUID REFERENCES public.swap_offers(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ORDERS
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  buyer_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  swap_offer_id UUID REFERENCES public.swap_offers(id),
  status TEXT DEFAULT 'placed', -- placed, in_progress, delivered, completed, cancellation_requested, cancelled, disputed
  payment_status TEXT DEFAULT 'held', -- held, released, pending_cash, cash_paid
  payment_method TEXT DEFAULT 'online', -- online, cash
  type TEXT DEFAULT 'paid', -- paid, swap
  receiver_confirmed BOOLEAN DEFAULT false,
  cash_payment_confirmed BOOLEAN DEFAULT false,
  dispute_reason TEXT,
  scheduled_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- REVIEWS
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- MESSAGES (For order chat)
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.swap_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Basic Policies (For demo purposes, we can keep them fairly open or user-scoped)
-- USERS
CREATE POLICY "Public profiles are viewable by everyone." ON public.users FOR SELECT USING (true);
CREATE POLICY "Users can insert their own profile." ON public.users FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile." ON public.users FOR UPDATE USING (auth.uid() = id);

-- CATEGORIES
CREATE POLICY "Categories are viewable by everyone." ON public.categories FOR SELECT USING (true);

-- SERVICES
CREATE POLICY "Services are viewable by everyone." ON public.services FOR SELECT USING (true);
CREATE POLICY "Sellers can insert their own services." ON public.services FOR INSERT WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Sellers can update own services." ON public.services FOR UPDATE USING (auth.uid() = seller_id);

-- SWAP OFFERS
CREATE POLICY "Swap offers are viewable by everyone." ON public.swap_offers FOR SELECT USING (true);
CREATE POLICY "Users can manage their own swap offers." ON public.swap_offers FOR ALL USING (auth.uid() = user_id);

-- ORDERS
CREATE POLICY "Users can view their own orders." ON public.orders FOR SELECT USING (
  auth.uid() = buyer_id 
  OR auth.uid() IN (SELECT seller_id FROM public.services WHERE id = service_id)
  OR swap_offer_id IN (SELECT matched_offer_id FROM public.swap_offers WHERE user_id = auth.uid())
);
CREATE POLICY "Users can insert orders." ON public.orders FOR INSERT WITH CHECK (auth.uid() = buyer_id);
CREATE POLICY "Participants can update orders." ON public.orders FOR UPDATE USING (auth.uid() = buyer_id OR auth.uid() IN (SELECT seller_id FROM public.services WHERE id = service_id));

-- REVIEWS
CREATE POLICY "Reviews are viewable by everyone." ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Buyers can insert reviews." ON public.reviews FOR INSERT WITH CHECK (auth.uid() IN (SELECT buyer_id FROM public.orders WHERE id = order_id));

-- MESSAGES
CREATE POLICY "Participants can view messages." ON public.messages FOR SELECT USING (order_id IN (SELECT id FROM public.orders));
CREATE POLICY "Participants can insert messages." ON public.messages FOR INSERT WITH CHECK (auth.uid() = sender_id AND order_id IN (SELECT id FROM public.orders));

-- ─────────────────────────────────────────────
-- STORED PROCEDURES & RPC
-- ─────────────────────────────────────────────
-- accept_swap: Atomically matches offers and creates orders
CREATE OR REPLACE FUNCTION accept_swap(my_offer_id UUID, match_offer_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER -- Runs with elevated privileges, bypassing RLS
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
  VALUES (my_user_id, NULL, my_offer_id, 'placed', 'held', 'swap');

  INSERT INTO public.orders (buyer_id, service_id, swap_offer_id, status, payment_status, type)
  VALUES (match_user_id, NULL, match_offer_id, 'placed', 'held', 'swap');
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
    UPDATE public.orders SET status = 'cancelled' WHERE id = target_order_id;
    RETURN;
  END IF;

  -- 4. Fetch the other party's order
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

-- confirm_swap_receipt: Confirms receipt and completes swap if both confirmed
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
  SELECT * INTO v_my_order FROM public.orders WHERE id = target_order_id;
  IF v_my_order IS NULL OR v_my_order.type != 'swap' THEN
    RAISE EXCEPTION 'Invalid swap order.';
  END IF;

  IF v_my_order.buyer_id != auth.uid() THEN
    RAISE EXCEPTION 'Not authorized to confirm receipt for this order.';
  END IF;

  UPDATE public.orders SET receiver_confirmed = true WHERE id = target_order_id;

  SELECT * INTO v_my_offer FROM public.swap_offers WHERE id = v_my_order.swap_offer_id;
  IF v_my_offer IS NOT NULL AND v_my_offer.matched_offer_id IS NOT NULL THEN
    SELECT * INTO v_other_order FROM public.orders 
    WHERE swap_offer_id = v_my_offer.matched_offer_id 
    ORDER BY created_at DESC LIMIT 1;
    
    IF v_other_order.receiver_confirmed = true THEN
      UPDATE public.orders SET status = 'completed', payment_status = 'released' 
      WHERE id IN (v_my_order.id, v_other_order.id);
    END IF;
  END IF;
END;
$$;

-- report_order_issue: Marks an order as disputed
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

-- get_user_disputes: Gets count of disputes against a user as a seller
CREATE OR REPLACE FUNCTION get_user_disputes(target_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  dispute_count INTEGER;
BEGIN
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

-- get_buyer_disputes: Gets count of disputes filed against a user as a buyer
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
- -   1 .   C r e a t e   a   f u n c t i o n   t o   u p d a t e   t h e   s t a t u s   o f   a   p a i d   o r d e r  
 C R E A T E   O R   R E P L A C E   F U N C T I O N   u p d a t e _ p a i d _ o r d e r _ s t a t u s ( t a r g e t _ o r d e r _ i d   U U I D ,   n e w _ s t a t u s   T E X T )  
 R E T U R N S   v o i d  
 L A N G U A G E   p l p g s q l  
 S E C U R I T Y   D E F I N E R  
 A S   $ $  
 D E C L A R E  
     v _ o r d e r   R E C O R D ;  
     v _ s e r v i c e   R E C O R D ;  
 B E G I N  
     - -   V a l i d a t e   i n p u t s  
     I F   n e w _ s t a t u s   N O T   I N   ( ' i n _ p r o g r e s s ' ,   ' d e l i v e r e d ' )   T H E N  
         R A I S E   E X C E P T I O N   ' I n v a l i d   s t a t u s   t r a n s i t i o n .   A l l o w e d :   i n _ p r o g r e s s ,   d e l i v e r e d . ' ;  
     E N D   I F ;  
  
     - -   F e t c h   t h e   o r d e r  
     S E L E C T   *   I N T O   v _ o r d e r   F R O M   p u b l i c . o r d e r s   W H E R E   i d   =   t a r g e t _ o r d e r _ i d ;  
     I F   v _ o r d e r   I S   N U L L   O R   v _ o r d e r . t y p e   ! =   ' p a i d '   T H E N  
         R A I S E   E X C E P T I O N   ' I n v a l i d   o r   n o n - p a i d   o r d e r . ' ;  
     E N D   I F ;  
  
     - -   F e t c h   t h e   a s s o c i a t e d   s e r v i c e   t o   c h e c k   s e l l e r   p e r m i s s i o n s  
     S E L E C T   *   I N T O   v _ s e r v i c e   F R O M   p u b l i c . s e r v i c e s   W H E R E   i d   =   v _ o r d e r . s e r v i c e _ i d ;  
     I F   v _ s e r v i c e   I S   N U L L   T H E N  
         R A I S E   E X C E P T I O N   ' A s s o c i a t e d   s e r v i c e   n o t   f o u n d . ' ;  
     E N D   I F ;  
  
     - -   S e c u r i t y   c h e c k :   o n l y   t h e   s e l l e r   c a n   u p d a t e   s t a t u s   t o   i n _ p r o g r e s s   o r   d e l i v e r e d  
     I F   v _ s e r v i c e . s e l l e r _ i d   ! =   a u t h . u i d ( )   T H E N  
         R A I S E   E X C E P T I O N   ' N o t   a u t h o r i z e d   t o   u p d a t e   t h i s   o r d e r   s t a t u s . ' ;  
     E N D   I F ;  
  
     - -   E n s u r e   v a l i d   t r a n s i t i o n s   ( p l a c e d   - >   i n _ p r o g r e s s   - >   d e l i v e r e d )  
     I F   n e w _ s t a t u s   =   ' i n _ p r o g r e s s '   A N D   v _ o r d e r . s t a t u s   ! =   ' p l a c e d '   T H E N  
         R A I S E   E X C E P T I O N   ' O r d e r   m u s t   b e   p l a c e d   t o   m a r k   a s   i n _ p r o g r e s s . ' ;  
     E N D   I F ;  
      
     I F   n e w _ s t a t u s   =   ' d e l i v e r e d '   A N D   v _ o r d e r . s t a t u s   ! =   ' i n _ p r o g r e s s '   T H E N  
         R A I S E   E X C E P T I O N   ' O r d e r   m u s t   b e   i n _ p r o g r e s s   t o   m a r k   a s   d e l i v e r e d . ' ;  
     E N D   I F ;  
  
     - -   U p d a t e   t h e   s t a t u s  
     U P D A T E   p u b l i c . o r d e r s   S E T   s t a t u s   =   n e w _ s t a t u s   W H E R E   i d   =   t a r g e t _ o r d e r _ i d ;  
 E N D ;  
 $ $ ;  
  
 - -   2 .   C r e a t e   a   f u n c t i o n   f o r   b u y e r s   t o   c o n f i r m   r e c e i p t   o f   a   p a i d   o r d e r  
 C R E A T E   O R   R E P L A C E   F U N C T I O N   c o n f i r m _ p a i d _ r e c e i p t ( t a r g e t _ o r d e r _ i d   U U I D )  
 R E T U R N S   v o i d  
 L A N G U A G E   p l p g s q l  
 S E C U R I T Y   D E F I N E R  
 A S   $ $  
 D E C L A R E  
     v _ o r d e r   R E C O R D ;  
 B E G I N  
     - -   F e t c h   t h e   o r d e r  
     S E L E C T   *   I N T O   v _ o r d e r   F R O M   p u b l i c . o r d e r s   W H E R E   i d   =   t a r g e t _ o r d e r _ i d ;  
     I F   v _ o r d e r   I S   N U L L   O R   v _ o r d e r . t y p e   ! =   ' p a i d '   T H E N  
         R A I S E   E X C E P T I O N   ' I n v a l i d   o r   n o n - p a i d   o r d e r . ' ;  
     E N D   I F ;  
  
     - -   S e c u r i t y   c h e c k :   o n l y   t h e   b u y e r   c a n   c o n f i r m   r e c e i p t  
     I F   v _ o r d e r . b u y e r _ i d   ! =   a u t h . u i d ( )   T H E N  
         R A I S E   E X C E P T I O N   ' N o t   a u t h o r i z e d   t o   c o n f i r m   r e c e i p t   f o r   t h i s   o r d e r . ' ;  
     E N D   I F ;  
  
     I F   v _ o r d e r . s t a t u s   ! =   ' d e l i v e r e d '   T H E N  
         R A I S E   E X C E P T I O N   ' O r d e r   m u s t   b e   d e l i v e r e d   b e f o r e   c o n f i r m i n g   r e c e i p t . ' ;  
     E N D   I F ;  
  
     - -   U p d a t e   t h e   o r d e r   f i e l d s  
     - -   F o r   c a s h   o r d e r s ,   m a r k   c a s h _ p a i d ,   f o r   o n l i n e ,   r e l e a s e d  
     I F   v _ o r d e r . p a y m e n t _ m e t h o d   =   ' c a s h '   T H E N  
         U P D A T E   p u b l i c . o r d e r s   S E T    
             s t a t u s   =   ' c o m p l e t e d ' ,    
             p a y m e n t _ s t a t u s   =   ' c a s h _ p a i d ' ,  
             r e c e i v e r _ c o n f i r m e d   =   t r u e ,  
             c a s h _ p a y m e n t _ c o n f i r m e d   =   t r u e  
         W H E R E   i d   =   t a r g e t _ o r d e r _ i d ;  
     E L S E  
         U P D A T E   p u b l i c . o r d e r s   S E T    
             s t a t u s   =   ' c o m p l e t e d ' ,    
             p a y m e n t _ s t a t u s   =   ' r e l e a s e d ' ,  
             r e c e i v e r _ c o n f i r m e d   =   t r u e  
         W H E R E   i d   =   t a r g e t _ o r d e r _ i d ;  
     E N D   I F ;  
 E N D ;  
 $ $ ;  
  
 - -   3 .   C r e a t e   t h e   t r i g g e r   f u n c t i o n   t o   b l o c k   d i r e c t   c l i e n t   u p d a t e s  
 C R E A T E   O R   R E P L A C E   F U N C T I O N   e n f o r c e _ o r d e r _ r p c _ m u t a t i o n s ( )  
 R E T U R N S   T R I G G E R  
 L A N G U A G E   p l p g s q l  
 A S   $ $  
 B E G I N  
     - -   O n l y   e n f o r c e   t h i s   r e s t r i c t i o n   f o r   a u t h e n t i c a t e d   o r   a n o n y m o u s   c l i e n t s ,  
     - -   N O T   f o r   p o s t g r e s / s e r v i c e _ r o l e   w h i c h   r u n   S E C U R I T Y   D E F I N E R   R P C s .  
     I F   c u r r e n t _ r o l e   I N   ( ' a u t h e n t i c a t e d ' ,   ' a n o n ' )   T H E N  
         - -   C h e c k   i f   p r o t e c t e d   c o l u m n s   a r e   b e i n g   m o d i f i e d   d i r e c t l y  
         I F   N E W . s t a t u s   I S   D I S T I N C T   F R O M   O L D . s t a t u s   O R  
               N E W . p a y m e n t _ s t a t u s   I S   D I S T I N C T   F R O M   O L D . p a y m e n t _ s t a t u s   O R  
               N E W . r e c e i v e r _ c o n f i r m e d   I S   D I S T I N C T   F R O M   O L D . r e c e i v e r _ c o n f i r m e d   O R  
               N E W . c a s h _ p a y m e n t _ c o n f i r m e d   I S   D I S T I N C T   F R O M   O L D . c a s h _ p a y m e n t _ c o n f i r m e d   T H E N  
                
             R A I S E   E X C E P T I O N   ' D i r e c t   u p d a t e s   t o   s t a t u s ,   p a y m e n t _ s t a t u s ,   o r   c o n f i r m a t i o n   f l a g s   a r e   n o t   a l l o w e d .   P l e a s e   u s e   t h e   a p p r o p r i a t e   R P C   ( e . g . ,   u p d a t e _ p a i d _ o r d e r _ s t a t u s ,   c o n f i r m _ p a i d _ r e c e i p t ) . ' ;  
         E N D   I F ;  
     E N D   I F ;  
  
     R E T U R N   N E W ;  
 E N D ;  
 $ $ ;  
  
 - -   4 .   A t t a c h   t h e   t r i g g e r   t o   t h e   o r d e r s   t a b l e  
 D R O P   T R I G G E R   I F   E X I S T S   t r _ e n f o r c e _ o r d e r _ r p c _ m u t a t i o n s   O N   p u b l i c . o r d e r s ;  
 C R E A T E   T R I G G E R   t r _ e n f o r c e _ o r d e r _ r p c _ m u t a t i o n s  
 B E F O R E   U P D A T E   O N   p u b l i c . o r d e r s  
 F O R   E A C H   R O W  
 E X E C U T E   F U N C T I O N   e n f o r c e _ o r d e r _ r p c _ m u t a t i o n s ( ) ;  
 