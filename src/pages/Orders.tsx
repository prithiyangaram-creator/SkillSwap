import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Link, useNavigate } from 'react-router-dom';
import { Package, Clock, CheckCircle, ShieldCheck, Loader2, RefreshCw } from 'lucide-react';

type Order = {
  id: string;
  status: string;
  payment_status: string;
  type: string;
  created_at: string;
  services: {
    title: string;
    image_url: string;
    users: { name: string; avatar_url: string };
  };
};

export default function Orders({ skillCoinRefresh }: { skillCoinRefresh?: () => void }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewingOrder, setReviewingOrder] = useState<Order | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchOrders = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }

      try {
        const { data } = await supabase
          .from('orders')
          .select(`
            id, status, payment_status, type, created_at,
            services:service_id(
              title, image_url,
              users:seller_id(name, avatar_url)
            )
          `)
          .eq('buyer_id', session.user.id)
          .order('created_at', { ascending: false });

        if (data) setOrders(data as unknown as Order[]);
      } catch (err) {
        console.error("Error fetching orders", err);
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [navigate]);

  if (loading) {
    return <div className="flex-1 flex justify-center items-center"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>;
  }

  const handleRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingOrder) return;
    setSubmittingReview(true);

    try {
      if (comment.trim() || rating) {
        await supabase.from('reviews').insert({
          order_id: reviewingOrder.id,
          rating,
          comment
        });
      }

      const { error: rpcErr } = await supabase.rpc('confirm_paid_receipt', { target_order_id: reviewingOrder.id });
      if (rpcErr) throw rpcErr;

      setOrders(orders.map(o => o.id === reviewingOrder.id ? { ...o, status: 'completed', payment_status: 'released' } : o));
      // Award SkillCoins cosmetically (10 coins per completed order)
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        await supabase.rpc('increment_skill_coins', { user_id_input: session.user.id, amount: 10 })
          .then(({ error }) => {
            // If RPC doesn't exist, just increment manually
            if (error) {
              supabase.from('users')
                .select('skill_coins')
                .eq('id', session.user.id)
                .maybeSingle()
                .then(({ data: coinData }) => {
                  if (coinData) {
                    supabase.from('users')
                      .update({ skill_coins: (coinData.skill_coins ?? 0) + 10 })
                      .eq('id', session.user.id);
                  }
                });
            }
          });
        skillCoinRefresh?.();
      }

      setReviewingOrder(null);
      setComment('');
      setRating(5);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="flex-1 bg-background py-12 px-6">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-4xl font-serif mb-8">My Orders</h1>

        {orders.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-2xl border border-border">
            <Package className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-2xl font-serif mb-2">No orders yet</h2>
            <p className="text-muted-foreground mb-6">When you book a service, it will appear here.</p>
            <Link to="/browse" className="inline-flex bg-foreground text-background px-6 py-3 rounded-full font-medium hover:bg-primary transition-colors">
              Browse Services
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map(order => {
              const isSwap = order.type === 'swap';
              return (
              <div key={order.id} className={`rounded-2xl border p-6 flex flex-col sm:flex-row gap-6 items-center ${isSwap ? 'bg-secondary/5 border-secondary/30' : 'bg-white border-border'}`}>
                {isSwap ? (
                  <div className="w-full sm:w-32 h-32 flex items-center justify-center bg-secondary/10 rounded-xl shrink-0">
                    <RefreshCw className="w-10 h-10 text-secondary" />
                  </div>
                ) : (
                  <img src={order.services?.image_url} alt={order.services?.title} className="w-full sm:w-32 h-32 object-cover rounded-xl shrink-0" />
                )}
                
                <div className="flex-1">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="text-xl font-serif">{isSwap ? 'Skill Exchange Match' : order.services?.title}</h3>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                      isSwap ? 'bg-[#7A8B7A]/20 text-[#7A8B7A]' :
                      order.status === 'completed' ? 'bg-secondary/20 text-secondary-foreground' : 'bg-primary/10 text-primary'
                    }`}>
                      {isSwap ? 'SWAP AGREED' : order.status.replace('_', ' ')}
                    </span>
                  </div>
                  
                  {!isSwap && order.services?.users && (
                    <div className="flex items-center gap-2 mb-4">
                      <img src={order.services.users.avatar_url} alt={order.services.users.name} className="w-6 h-6 rounded-full object-cover" />
                      <span className="text-sm text-muted-foreground">Sold by {order.services.users.name}</span>
                    </div>
                  )}
                  {isSwap && (
                    <div className="text-sm text-secondary font-medium mb-4">Direct Exchange • No money involved</div>
                  )}

                  <div className="flex items-center gap-6 text-sm">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Clock className="w-4 h-4" /> Ordered on {new Date(order.created_at).toLocaleDateString()}
                    </div>
                    {order.payment_status === 'held' && (
                      <div className="flex items-center gap-1.5 text-amber-600">
                        <ShieldCheck className="w-4 h-4" /> Payment in Escrow
                      </div>
                    )}
                    {order.status === 'completed' && (
                      <div className="flex items-center gap-1.5 text-secondary">
                        <CheckCircle className="w-4 h-4" /> Delivered & Released
                      </div>
                    )}
                  </div>
                </div>

                <div className="shrink-0 mt-4 sm:mt-0 w-full sm:w-auto flex flex-col gap-2">
                  {!isSwap && order.payment_status === 'held' && (
                    <button onClick={() => setReviewingOrder(order)} className="w-full text-center bg-foreground text-background px-6 py-2.5 rounded-full font-medium hover:bg-primary transition-colors whitespace-nowrap">
                      Release Funds
                    </button>
                  )}
                  <Link to={`/orders/${order.id}`} className="w-full inline-block text-center border border-border text-foreground px-6 py-2.5 rounded-full font-medium hover:bg-muted transition-colors whitespace-nowrap">
                    View Details
                  </Link>
                </div>
              </div>
            )})}
          </div>
        )}
        
        {reviewingOrder && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl">
              <h2 className="text-2xl font-serif mb-4">Release Funds & Review</h2>
              <p className="text-muted-foreground mb-6">You are releasing the escrowed funds for <strong>{reviewingOrder.services?.title}</strong>. How was your experience?</p>
              
              <form onSubmit={handleRelease} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium mb-2">Rating</label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button type="button" key={star} onClick={() => setRating(star)} className={`text-3xl transition-transform hover:scale-110 ${star <= rating ? 'text-yellow-400' : 'text-gray-200'}`}>
                        ★
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Review Comment (Optional)</label>
                  <textarea 
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none h-24"
                    placeholder="Tell others what you thought..."
                  />
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setReviewingOrder(null)} className="flex-1 py-3 border border-border rounded-full font-medium hover:bg-muted transition-colors">Cancel</button>
                  <button type="submit" disabled={submittingReview} className="flex-1 py-3 bg-foreground text-background rounded-full font-medium hover:bg-primary transition-colors disabled:opacity-50">
                    {submittingReview ? 'Processing...' : 'Submit & Release'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
