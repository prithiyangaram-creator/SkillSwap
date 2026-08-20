import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Loader2, Send, CheckCircle, ShieldCheck, ArrowLeft, Package } from 'lucide-react';
import { formatRelativeTime } from '../lib/utils';

type User = {
  id: string;
  name: string;
  avatar_url: string;
};

type Order = {
  id: string;
  buyer_id: string;
  service_id: string | null;
  swap_offer_id: string | null;
  status: string;
  payment_status: string;
  payment_method: string;
  type: string;
  created_at: string;
  services: {
    title: string;
    price: number;
    image_url: string;
    users: User; // Seller
  } | null;
  users: User; // Buyer
  receiver_confirmed: boolean;
  cash_payment_confirmed: boolean;
  dispute_reason: string | null;
  otherOrder?: { id: string; status: string; receiver_confirmed?: boolean } | null;
  swapOtherUser?: User | null;
};

type Message = {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

export default function OrderDetail({ skillCoinRefresh }: { skillCoinRefresh?: () => void }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  
  // Review state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Report state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    const fetchOrderAndMessages = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate('/auth');
        return;
      }
      
      const { data: userData } = await supabase.from('users').select('id, name, avatar_url').eq('id', session.user.id).single();
      setCurrentUser(userData as User);

      // Fetch order
      const { data: orderData, error: orderError } = await supabase
        .from('orders')
        .select(`
          id, buyer_id, service_id, swap_offer_id, status, payment_status, type, created_at, receiver_confirmed, dispute_reason,
          services:service_id(title, price, image_url, users:seller_id(id, name, avatar_url)),
          users:buyer_id(id, name, avatar_url)
        `)
        .eq('id', id)
        .single();

      if (orderError || !orderData) {
        navigate('/orders');
        return;
      }
      
      let otherOrderData = null;
      let swapOtherUser = null;
      if (orderData.type === 'swap' && orderData.swap_offer_id) {
        // Fetch the swap offer to get matched_offer_id
        const { data: swapData } = await supabase.from('swap_offers').select('matched_offer_id').eq('id', orderData.swap_offer_id).single();
        if (swapData?.matched_offer_id) {
          const { data: otherOrder } = await supabase.from('orders').select('id, status, receiver_confirmed, users:buyer_id(id, name, avatar_url)').eq('swap_offer_id', swapData.matched_offer_id).maybeSingle();
          if (otherOrder) {
            otherOrderData = { id: otherOrder.id, status: otherOrder.status, receiver_confirmed: otherOrder.receiver_confirmed };
            swapOtherUser = otherOrder.users;
          }
        }
      }

      setOrder({ ...orderData, otherOrder: otherOrderData, swapOtherUser } as unknown as Order);

      // Fetch messages
      const { data: msgData } = await supabase
        .from('messages')
        .select('*')
        .eq('order_id', id)
        .order('created_at', { ascending: true });
      
      if (msgData) {
        setMessages(msgData as Message[]);
      }
      setLoading(false);
    };

    fetchOrderAndMessages();

    // Subscribe to realtime messages
    const channel = supabase
      .channel(`order_chat_${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `order_id=eq.${id}`
        },
        (payload) => {
          setMessages((prev) => [...prev, payload.new as Message]);
        }
      )
      .subscribe();

    // Subscribe to order updates
    const orderChannel = supabase
      .channel(`order_status_${id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${id}`
        },
        (payload) => {
          setOrder((prev) => prev ? { ...prev, status: payload.new.status, payment_status: payload.new.payment_status } : null);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(orderChannel);
    };
  }, [id, navigate]);

  useEffect(() => {
    // Small delay to ensure DOM has updated before scrolling
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !currentUser || !order) return;
    
    const messageText = newMessage.trim();
    setNewMessage('');
    setSendingMsg(true);

    // Optimistic update so it appears instantly regardless of Realtime setup
    const tempId = crypto.randomUUID();
    const myMsg = {
      id: tempId,
      order_id: order.id,
      sender_id: currentUser.id,
      content: messageText,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, myMsg as any]);
    
    const { error } = await supabase.from('messages').insert({
      order_id: order.id,
      sender_id: currentUser.id,
      content: messageText
    });
    
    if (error) {
      console.error("Error sending message:", error);
      alert("Failed to send message. Please ensure your database policies are updated.");
      setMessages(prev => prev.filter(m => m.id !== tempId)); // revert on error
    } else {
      // Simulate an auto-reply from the other user (chat bot for demo)
      if (otherUser) {
        setTimeout(async () => {
          const lowerMsg = messageText.toLowerCase();
          let botResponse = "";

          if (lowerMsg.includes("status") || lowerMsg.includes("delivery") || lowerMsg.includes("when") || lowerMsg.includes("time") || lowerMsg.includes("progress")) {
            botResponse = "The service is on track! I will make sure everything is delivered as soon as possible. Let me know if you have specific deadlines.";
          } else if (lowerMsg.includes("hello") || lowerMsg.includes("hi") || lowerMsg.includes("hey")) {
            botResponse = "Hello! How can I help you with this order today?";
          } else if (lowerMsg.includes("thanks") || lowerMsg.includes("thank you")) {
            botResponse = "You're very welcome! Feel free to reach out if you need anything else.";
          } else if (lowerMsg.includes("payment") || lowerMsg.includes("pay") || lowerMsg.includes("cash") || lowerMsg.includes("money")) {
            botResponse = "I've noted the payment details. We can process that upon delivery as agreed.";
          } else if (lowerMsg.includes("faster") || lowerMsg.includes("quick") || lowerMsg.includes("urgent")) {
            botResponse = "I understand it's urgent. I'll do my absolute best to expedite this for you.";
          } else {
            const autoReply = [
              "Got it, thanks!",
              "I'll check on that and get back to you.",
              "Sounds good to me.",
              "Can you provide a bit more detail?",
              "Perfect, looking forward to it."
            ];
            botResponse = autoReply[Math.floor(Math.random() * autoReply.length)];
          }
          
          // Optimistic update for the bot reply to guarantee it shows up even without Realtime setup
          const botTempId = crypto.randomUUID();
          setMessages(prev => [...prev, {
            id: botTempId,
            order_id: order.id,
            sender_id: otherUser.id,
            content: botResponse,
            created_at: new Date().toISOString()
          } as any]);

          const { error: botError } = await supabase.rpc('simulate_bot_reply', {
            p_order_id: order.id,
            p_sender_id: otherUser.id,
            p_content: botResponse
          });

          if (botError) {
            console.error("Bot reply failed:", botError);
            alert("The chatbot reply couldn't be saved. Please make sure you ran the 'fix_chatbot_reply.sql' script in Supabase!");
            // Remove the optimistically added message
            setMessages(prev => prev.filter(m => m.id !== botTempId));
          }
        }, 1500 + Math.random() * 2000); // random delay 1.5s - 3.5s
      }
    }
    setSendingMsg(false);
  };

  const updateOrderStatus = async (newStatus: string) => {
    if (!order) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('update_paid_order_status', { target_order_id: order.id, new_status: newStatus });
      if (error) throw error;
    } catch (e: any) {
      alert(e.message || 'Error updating order status');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!order) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('cancel_swap', { target_order_id: order.id });
      if (error) throw error;
      // state will update via realtime listener
    } catch (e: any) {
      alert(e.message || 'Error cancelling swap');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleApproveCancel = async () => {
    if (!order) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('approve_swap_cancellation', { target_order_id: order.id });
      if (error) throw error;
    } catch (e: any) {
      alert(e.message || 'Error approving cancellation');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleConfirmReceipt = async () => {
    if (!order) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('confirm_swap_receipt', { target_order_id: order.id });
      if (error) throw error;
      // We also update local state just in case realtime is slow, or let realtime handle it.
      // We'll let realtime handle status/payment_status, but we might need to manually update receiver_confirmed
      setOrder(prev => prev ? { ...prev, receiver_confirmed: true } : null);
    } catch (e: any) {
      alert(e.message || 'Error confirming receipt');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleReportIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !reportReason.trim()) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('report_order_issue', { target_order_id: order.id, reason: reportReason.trim() });
      if (error) throw error;
      setShowReportForm(false);
    } catch (e: any) {
      alert(e.message || 'Error reporting issue');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleDemoCancelResponse = async (responseType: 'approve' | 'decline') => {
    if (!order) return;
    setStatusUpdating(true);
    try {
      const { error } = await supabase.rpc('demo_simulate_other_party_cancel_response', { 
        my_order_id: order.id, 
        response_type: responseType 
      });
      if (error) throw error;
      // Realtime listener should pick up the change
    } catch (e: any) {
      alert(e.message || 'Error simulating response (Did you run demo_schema.sql?)');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleReleaseFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !currentUser) return;
    setSubmittingReview(true);

    try {
      if (comment.trim() || rating) {
        await supabase.from('reviews').insert({
          order_id: order.id,
          rating,
          comment
        });
      }

      const { error: rpcErr } = await supabase.rpc('confirm_paid_receipt', { target_order_id: order.id });
      if (rpcErr) throw rpcErr;

      // Award SkillCoins
      await supabase.rpc('increment_skill_coins', { user_id_input: currentUser.id, amount: 10 })
        .then(({ error }) => {
          if (error) {
            supabase.from('users').select('skill_coins').eq('id', currentUser.id).maybeSingle()
              .then(({ data }) => {
                if (data) {
                  supabase.from('users').update({ skill_coins: (data.skill_coins ?? 0) + 10 }).eq('id', currentUser.id);
                }
              });
          }
        });
      skillCoinRefresh?.();

      setShowReviewForm(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return <div className="flex-1 flex justify-center items-center"><Loader2 className="animate-spin text-primary w-8 h-8" /></div>;
  }

  if (!order) return null;

  const isBuyer = currentUser?.id === order.buyer_id;
  const isSwap = order.type === 'swap';
  
  const seller = order.services?.users;
  const buyer = order.users;
  const otherUser = isSwap ? order.swapOtherUser : (isBuyer ? seller : buyer);

  const statuses = ['placed', 'in_progress', 'delivered', 'completed'];
  const currentStatusIndex = statuses.indexOf(order.status);

  return (
    <div className="flex-1 bg-background">
      <div className="max-w-6xl mx-auto px-6 py-8">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Details & Status */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Order Card */}
            <div className="bg-white border rounded-2xl p-6">
              <h2 className="text-xl font-serif mb-4">Order Details</h2>
              {isSwap ? (
                <div className="w-full h-32 flex items-center justify-center bg-secondary/10 rounded-xl mb-4">
                  <Package className="w-10 h-10 text-secondary" />
                </div>
              ) : (
                <img src={order.services?.image_url} alt={order.services?.title} className="w-full h-32 object-cover rounded-xl mb-4" />
              )}
              
              <h3 className="font-medium text-lg mb-1">{isSwap ? 'Skill Exchange Match' : order.services?.title}</h3>
              {!isSwap && <p className="text-xl font-bold mb-4">${order.services?.price}</p>}
              
              {otherUser && (
                <div className="flex items-center gap-3 py-4 border-t border-b mb-4">
                  <img src={otherUser.avatar_url} alt={otherUser.name} className="w-10 h-10 rounded-full object-cover" />
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">{isBuyer ? 'Seller' : 'Buyer'}</p>
                    <p className="font-medium text-sm">{otherUser.name}</p>
                  </div>
                </div>
              )}

              {order.payment_status === 'held' && !isSwap && (
                <div className="flex items-center gap-2 text-amber-600 text-sm bg-amber-50 p-3 rounded-lg border border-amber-100">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Funds are in demo escrow until delivery is approved.</span>
                </div>
              )}
              {order.payment_status === 'pending_cash' && !isSwap && (
                <div className="flex items-center gap-2 text-blue-600 text-sm bg-blue-50 p-3 rounded-lg border border-blue-100">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Payment is cash on delivery. Mutual confirmation required.</span>
                </div>
              )}
              {order.payment_status === 'cash_paid' && !isSwap && (
                <div className="flex items-center gap-2 text-green-600 text-sm bg-green-50 p-3 rounded-lg border border-green-100">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>Cash payment confirmed.</span>
                </div>
              )}
            </div>

            {/* Tracker */}
            <div className="bg-white border rounded-2xl p-6">
              <h2 className="font-serif text-lg mb-6">Status Tracker</h2>
              <div className="relative border-l-2 border-muted ml-3 space-y-8 pb-4">
                {statuses.map((status, index) => {
                  const isActive = index <= currentStatusIndex;
                  const isCurrent = index === currentStatusIndex;
                  const label = status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
                  return (
                    <div key={status} className="relative pl-6">
                      <div className={`absolute -left-[9px] top-0.5 w-4 h-4 rounded-full border-2 bg-white ${isActive ? 'border-primary' : 'border-muted'} ${isCurrent ? 'bg-primary' : ''}`} />
                      <div>
                        <p className={`text-sm font-bold ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}>{label}</p>
                        {status === 'placed' && <p className="text-xs text-muted-foreground mt-1">Order has been placed.</p>}
                        {status === 'in_progress' && <p className="text-xs text-muted-foreground mt-1">Seller is working on it.</p>}
                        {status === 'delivered' && <p className="text-xs text-muted-foreground mt-1">Ready for buyer review.</p>}
                        {status === 'completed' && <p className="text-xs text-muted-foreground mt-1">Funds released, order finished.</p>}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="mt-6 pt-6 border-t space-y-3">
                {order.status === 'cancelled' && (
                  <div className="w-full text-center bg-red-50 text-red-600 py-3 rounded-full font-bold text-sm border border-red-200">
                    Order Cancelled
                  </div>
                )}
                
                {order.status !== 'cancelled' && !isBuyer && order.status === 'placed' && (
                  <button onClick={() => updateOrderStatus('in_progress')} disabled={statusUpdating} className="w-full bg-foreground text-background py-3 rounded-full font-medium text-sm hover:bg-primary transition-colors disabled:opacity-50">
                    {statusUpdating ? 'Updating...' : 'Mark In Progress'}
                  </button>
                )}
                {order.status !== 'cancelled' && !isBuyer && order.status === 'in_progress' && (
                  <button onClick={() => updateOrderStatus('delivered')} disabled={statusUpdating} className="w-full bg-secondary text-white py-3 rounded-full font-medium text-sm hover:bg-secondary/90 transition-colors disabled:opacity-50">
                    {statusUpdating ? 'Updating...' : 'Mark Delivered'}
                  </button>
                )}
                {order.status !== 'cancelled' && isBuyer && order.status === 'delivered' && !isSwap && (
                  <button onClick={() => setShowReviewForm(true)} className="w-full bg-primary text-white py-3 rounded-full font-medium text-sm hover:bg-primary/90 transition-colors shadow-md">
                    {order.payment_method === 'cash' ? 'Confirm Received & Paid' : 'Approve & Release Funds'}
                  </button>
                )}

                {/* Generalized Report Issue Button for all order types */}
                {order.status === 'delivered' && order.status !== 'disputed' && (
                  <button onClick={() => setShowReportForm(true)} className="w-full mt-2 bg-transparent text-orange-600 border border-orange-200 py-3 rounded-full font-medium text-sm hover:bg-orange-50 transition-colors">
                    Report an Issue
                  </button>
                )}

                {order.status === 'disputed' && (
                  <div className="w-full text-center bg-orange-50 text-orange-600 py-3 rounded-full font-bold text-sm border border-orange-200">
                    Order is Disputed
                  </div>
                )}

                {/* Swap specific action buttons */}
                {isSwap && order.status !== 'cancelled' && order.status !== 'completed' && (
                  <div className="pt-2">
                    {order.status === 'placed' && order.otherOrder?.status === 'placed' ? (
                      <button onClick={handleCancelRequest} disabled={statusUpdating} className="w-full bg-red-50 text-red-600 border border-red-200 py-3 rounded-full font-medium text-sm hover:bg-red-100 transition-colors disabled:opacity-50">
                        {statusUpdating ? 'Processing...' : 'Cancel Swap'}
                      </button>
                    ) : order.status === 'cancellation_requested' ? (
                       <div className="space-y-3">
                         <button disabled className="w-full bg-orange-50 text-orange-600 border border-orange-200 py-3 rounded-full font-medium text-sm cursor-not-allowed">
                           Cancellation Requested
                         </button>
                         {import.meta.env.DEV && (
                           <div className="p-3 border-2 border-dashed border-purple-300 bg-purple-50 rounded-xl relative mt-2">
                             <div className="absolute -top-2.5 left-3 bg-purple-100 text-purple-700 text-[10px] font-bold px-2 py-0.5 rounded border border-purple-200 uppercase tracking-wider">
                               Demo Mode
                             </div>
                             <p className="text-xs text-purple-800 mb-2 font-medium">Simulate other party's response:</p>
                             <div className="flex gap-2">
                               <button 
                                 onClick={() => handleDemoCancelResponse('approve')} 
                                 disabled={statusUpdating}
                                 className="flex-1 bg-white border border-purple-200 text-purple-700 text-xs py-1.5 rounded-lg hover:bg-purple-100 transition-colors disabled:opacity-50"
                               >
                                 Approve
                               </button>
                               <button 
                                 onClick={() => handleDemoCancelResponse('decline')} 
                                 disabled={statusUpdating}
                                 className="flex-1 bg-white border border-purple-200 text-purple-700 text-xs py-1.5 rounded-lg hover:bg-purple-100 transition-colors disabled:opacity-50"
                               >
                                 Decline
                               </button>
                             </div>
                           </div>
                         )}
                       </div>
                    ) : order.otherOrder?.status === 'cancellation_requested' ? (
                      <div className="space-y-3">
                        <div className="p-3 bg-orange-50 border border-orange-200 text-orange-800 text-sm rounded-xl">
                          The other party has requested to cancel this swap.
                        </div>
                        <button onClick={handleApproveCancel} disabled={statusUpdating} className="w-full bg-red-600 text-white py-3 rounded-full font-medium text-sm hover:bg-red-700 transition-colors shadow-md disabled:opacity-50">
                          {statusUpdating ? 'Processing...' : 'Approve Cancellation'}
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => {
                        if (confirm('The other party may have already started working. Requesting cancellation requires their approval. Continue?')) {
                          handleCancelRequest();
                        }
                      }} disabled={statusUpdating} className="w-full bg-red-50 text-red-600 border border-red-200 py-3 rounded-full font-medium text-sm hover:bg-red-100 transition-colors disabled:opacity-50">
                        {statusUpdating ? 'Processing...' : 'Request Cancellation'}
                      </button>
                    )}
                  </div>
                )}
                {isBuyer && isSwap && order.status !== 'cancelled' && order.status !== 'completed' && order.status !== 'disputed' && !order.receiver_confirmed && (
                  <button onClick={handleConfirmReceipt} disabled={statusUpdating} className="w-full bg-secondary text-white py-3 rounded-full font-medium text-sm hover:bg-secondary/90 transition-colors shadow-md">
                    {statusUpdating ? 'Updating...' : 'Mark as Received'}
                  </button>
                )}
                {isSwap && order.receiver_confirmed && order.status !== 'completed' && order.status !== 'disputed' && (
                  <div className="text-center text-sm font-medium text-secondary bg-secondary/10 py-3 rounded-full flex items-center justify-center gap-2">
                    <CheckCircle className="w-4 h-4" /> You confirmed receipt. Waiting on other party...
                  </div>
                )}
                {isBuyer && isSwap && order.status !== 'cancelled' && order.status !== 'completed' && order.status !== 'disputed' && (
                  <button onClick={() => setShowReportForm(true)} disabled={statusUpdating} className="w-full bg-orange-50 text-orange-600 border border-orange-200 py-3 rounded-full font-medium text-sm hover:bg-orange-100 transition-colors mt-2">
                    Report an Issue
                  </button>
                )}
                {order.status === 'disputed' && (
                  <div className="w-full text-center bg-orange-100 text-orange-800 py-4 rounded-xl font-bold text-sm border border-orange-300">
                    Order Disputed
                    {order.dispute_reason && <p className="text-xs font-normal mt-1 opacity-80">Reason: {order.dispute_reason}</p>}
                  </div>
                )}
                {order.status === 'completed' && (
                  <div className="text-center text-sm font-medium text-secondary bg-secondary/10 py-3 rounded-full flex items-center justify-center gap-2">
                    <CheckCircle className="w-4 h-4" /> Order Completed
                  </div>
                )}
              </div>
            </div>

          </div>

          {/* Right Column: Chat */}
          <div className="lg:col-span-2 flex flex-col bg-white border rounded-2xl overflow-hidden h-[600px] lg:h-auto min-h-[600px]">
            <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
              <div>
                <h2 className="font-serif font-medium text-lg">Order Chat</h2>
                <p className="text-xs text-muted-foreground">Keep all communication here.</p>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-70">
                  <p className="text-sm">No messages yet.</p>
                  <p className="text-xs">Say hello to get started!</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender_id === currentUser?.id;
                  const sender = isMe ? currentUser : otherUser;
                  const myAccent = isSwap ? 'bg-secondary text-white' : 'bg-primary text-white';
                  
                  return (
                    <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`flex items-end gap-2 max-w-[85%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        {sender && (
                          <img src={sender.avatar_url || 'https://www.gravatar.com/avatar/?d=mp'} alt={sender.name || 'User'} className="w-6 h-6 rounded-full object-cover shrink-0" title={sender.name} />
                        )}
                        <div className="flex flex-col gap-1">
                          <span className={`text-[10px] px-1 ${isMe ? 'text-right text-muted-foreground' : 'text-left text-muted-foreground'}`}>
                            {sender?.name || 'User'} • {formatRelativeTime(msg.created_at)}
                          </span>
                          <div className={`px-4 py-2.5 rounded-2xl ${isMe ? `${myAccent} rounded-br-sm` : 'bg-white border border-border text-foreground rounded-bl-sm shadow-sm'}`}>
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 bg-white border-t">
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-4 py-3 rounded-full border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 bg-gray-50"
                  disabled={sendingMsg}
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sendingMsg}
                  className="w-12 h-12 rounded-full bg-foreground text-background flex items-center justify-center hover:bg-primary transition-colors disabled:opacity-50 shrink-0"
                >
                  <Send className="w-5 h-5 -ml-0.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Review Modal */}
      {showReviewForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-2xl font-serif mb-4">{order.payment_method === 'cash' ? 'Confirm Received & Paid' : 'Approve & Release Funds'}</h2>
            <p className="text-muted-foreground mb-6">
              {order.payment_method === 'cash' ? (
                <span>You are confirming that you received <strong>{order.services?.title}</strong> and have paid the seller in cash. How was your experience?</span>
              ) : (
                <span>You are releasing the escrowed funds for <strong>{order.services?.title}</strong>. How was your experience?</span>
              )}
            </p>
            
            <form onSubmit={handleReleaseFunds} className="space-y-6">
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
                <button type="button" onClick={() => setShowReviewForm(false)} className="flex-1 py-3 border border-border rounded-full font-medium hover:bg-muted transition-colors">Cancel</button>
                <button type="submit" disabled={submittingReview} className="flex-1 py-3 bg-foreground text-background rounded-full font-medium hover:bg-primary transition-colors disabled:opacity-50">
                  {submittingReview ? 'Processing...' : 'Submit & Release'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {showReportForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-2xl font-serif mb-4 text-orange-600">Report an Issue</h2>
            <p className="text-muted-foreground mb-6">If the other party has not fulfilled their obligations, or if there is a dispute regarding payment or delivery, you can report it here. This will flag the order for review.</p>
            
            <form onSubmit={handleReportIssue} className="space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">Reason for dispute</label>
                <textarea 
                  value={reportReason}
                  onChange={e => setReportReason(e.target.value)}
                  required
                  className="w-full px-4 py-3 rounded-xl border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none h-24"
                  placeholder="Explain what went wrong..."
                />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setShowReportForm(false)} className="flex-1 py-3 border border-border rounded-full font-medium hover:bg-muted transition-colors">Cancel</button>
                <button type="submit" disabled={statusUpdating || !reportReason.trim()} className="flex-1 py-3 bg-orange-600 text-white rounded-full font-medium hover:bg-orange-700 transition-colors disabled:opacity-50">
                  {statusUpdating ? 'Processing...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
