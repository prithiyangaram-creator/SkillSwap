import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ShieldCheck, Loader2 } from 'lucide-react';

type Service = {
  id: string;
  title: string;
  price: number;
  users: { name: string };
};

export default function Checkout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'online' | 'cash'>('online');
  
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }
      setUser(session.user);

      if (id) {
        const { data } = await supabase
          .from('services')
          .select('id, title, price, users:seller_id(name)')
          .eq('id', id)
          .single();
        if (data) setService(data as unknown as Service);
      }
      setLoading(false);
    };
    init();
  }, [id, navigate]);

  const handleMockPayment = async () => {
    setProcessing(true);
    setError(null);
    
    if (paymentMethod === 'online') {
      // Simulate payment delay
      await new Promise(resolve => setTimeout(resolve, 1500));
    }

    try {
      const { error: insertError } = await supabase.from('orders').insert({
        buyer_id: user.id,
        service_id: service!.id,
        status: 'placed',
        payment_status: paymentMethod === 'online' ? 'held' : 'pending_cash',
        payment_method: paymentMethod,
        type: 'paid'
      });

      if (insertError) throw insertError;

      // Navigate to orders page on success
      navigate('/orders');
    } catch (err: any) {
      console.error(err);
      setError("Payment simulation failed: " + err.message);
      setProcessing(false);
    }
  };

  if (loading) return <div className="flex-1 bg-background p-12 flex justify-center"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>;
  if (!service) return <div className="flex-1 p-12 text-center text-xl font-serif">Service not found</div>;

  return (
    <div className="flex-1 bg-background py-12">
      <div className="max-w-2xl mx-auto px-6">
        <h1 className="text-4xl font-serif mb-8 text-center">Complete your booking</h1>
        
        <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
          {/* Order Summary */}
          <div className="p-8 border-b border-border bg-[#FAF7F2]/50">
            <h2 className="text-lg font-medium text-muted-foreground mb-4 uppercase tracking-wider text-sm">Order Summary</h2>
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-xl font-serif">{service.title}</h3>
              <span className="text-xl font-medium">${service.price}</span>
            </div>
            <p className="text-muted-foreground">by {service.users?.name || 'Unknown Seller'}</p>
          </div>

          {/* Payment Form (Mock) */}
          <div className="p-8">
            <h2 className="text-lg font-medium text-foreground mb-6">Payment Details</h2>
            
            {error && <div className="bg-destructive/10 text-destructive p-4 rounded-lg mb-6">{error}</div>}

            <div className="flex gap-4 mb-6">
              <button 
                onClick={() => setPaymentMethod('online')}
                className={`flex-1 p-4 rounded-xl border-2 text-left transition-colors ${paymentMethod === 'online' ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/30'}`}
              >
                <div className="font-bold mb-1">Online Secure Escrow</div>
                <div className="text-xs text-muted-foreground">Funds held safely by platform until delivery</div>
              </button>
              <button 
                onClick={() => setPaymentMethod('cash')}
                className={`flex-1 p-4 rounded-xl border-2 text-left transition-colors ${paymentMethod === 'cash' ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/30'}`}
              >
                <div className="font-bold mb-1">Cash on Delivery</div>
                <div className="text-xs text-muted-foreground">Pay directly after service is completed</div>
              </button>
            </div>

            {paymentMethod === 'online' ? (
              <>
                <div className="bg-blue-50 text-blue-800 p-4 rounded-lg mb-6 flex items-start gap-3 border border-blue-100">
                  <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-bold mb-1">Demo Mode Active</p>
                    <p>This is a mock checkout. No real money will be charged. Clicking "Pay Securely" will simulate a successful transaction and put funds in escrow.</p>
                  </div>
                </div>

                <div className="space-y-4 mb-8 opacity-50 pointer-events-none">
                  <div>
                    <label className="block text-sm font-medium mb-1">Card Number</label>
                    <input type="text" value="•••• •••• •••• 4242" readOnly className="w-full px-4 py-3 rounded-lg border border-input bg-gray-50" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">Expiry</label>
                      <input type="text" value="12/26" readOnly className="w-full px-4 py-3 rounded-lg border border-input bg-gray-50" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">CVC</label>
                      <input type="text" value="•••" readOnly className="w-full px-4 py-3 rounded-lg border border-input bg-gray-50" />
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-amber-50 text-amber-800 p-4 rounded-lg mb-8 flex items-start gap-3 border border-amber-200">
                <div className="text-sm">
                  <p className="font-bold mb-1">Reputation Trail Only</p>
                  <p>Cash transactions happen outside the platform. We track this for your reputation and dispute history, but cannot enforce refunds or recover physical cash.</p>
                </div>
              </div>
            )}

            <button 
              onClick={handleMockPayment}
              disabled={processing}
              className="w-full flex justify-center items-center gap-2 bg-foreground text-background py-4 rounded-full font-medium text-lg hover:bg-primary transition-colors disabled:opacity-70"
            >
              {processing ? (
                <><Loader2 className="animate-spin w-5 h-5" /> Processing...</>
              ) : (
                paymentMethod === 'online' ? `Pay Securely $${service.price}` : 'Confirm Booking (Pay later)'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
