import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import { formatDuration } from '../lib/utils';
import {
  LayoutDashboard, PlusCircle, Package, DollarSign,
  ShieldCheck, ToggleRight, ToggleLeft, Pencil, PowerOff,
  Loader2, X, Star
} from 'lucide-react';

type UserProfile = {
  id: string;
  name: string;
  email: string;
  avatar_url: string;
  bio: string;
  role_seller_enabled: boolean;
  skill_coins: number;
};

type Category = { id: string; name: string };

type Service = {
  id: string;
  title: string;
  description: string;
  price: number;
  duration_mins: number;
  active: boolean;
  image_url: string;
  categories: { name: string } | null;
};

type IncomingOrder = {
  id: string;
  status: string;
  payment_status: string;
  created_at: string;
  type: string;
  users: { name: string; avatar_url: string } | null;
  services: { title: string; price: number } | null;
};

const INITIAL_FORM = {
  title: '',
  category_id: '',
  description: '',
  price: '',
  duration_value: '60',
  duration_unit: 'mins' as 'mins' | 'hours' | 'days',
  image_url: '',
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [incomingOrders, setIncomingOrders] = useState<IncomingOrder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [loading, setLoading] = useState(true);
  const [togglingSellerMode, setTogglingSellerMode] = useState(false);

  const [showServiceForm, setShowServiceForm] = useState(false);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [isSubmittingService, setIsSubmittingService] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }

      setUserId(session.user.id);
      await loadAll(session.user.id);
    };
    init();
  }, [navigate]);

  const loadAll = async (userId: string) => {
    setLoading(true);
    try {
      // Load user profile (may be null if trigger hasn't run yet)
      const { data: profileData } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (profileData) setProfile(profileData as UserProfile);

      // Load categories
      const { data: catData } = await supabase.from('categories').select('id, name');
      if (catData) setCategories(catData);

      // Load this user's services (include description)
      const { data: srvData } = await supabase
        .from('services')
        .select('id, title, description, price, duration_mins, active, image_url, categories:category_id(name)')
        .eq('seller_id', userId)
        .order('created_at', { ascending: false });
      if (srvData) setServices(srvData as unknown as Service[]);

      // Load incoming orders where I'm the seller (orders for my services)
      const { data: orderData } = await supabase
        .from('orders')
        .select(`
          id, status, payment_status, created_at, type,
          users:buyer_id(name, avatar_url),
          services:service_id(title, price)
        `)
        .in(
          'service_id',
          srvData ? srvData.map((s: any) => s.id) : []
        )
        .neq('status', 'completed')
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false });
      if (orderData) setIncomingOrders(orderData as unknown as IncomingOrder[]);

      // Compute total earnings: sum of price for released orders on my services
      const { data: earningData } = await supabase
        .from('orders')
        .select('status, type, payment_status, services:service_id(price)')
        .in(
          'service_id',
          srvData ? srvData.map((s: any) => s.id) : []
        );

      if (earningData) {
        const total = earningData.reduce((sum: number, o: any) => {
          if (o.status !== 'cancelled' && o.payment_status === 'released' && o.type !== 'swap') {
            return sum + (o.services?.price ?? 0);
          }
          return sum;
        }, 0);
        setTotalEarnings(total);
      }
    } catch (err) {
      console.error('Failed to load dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSellerMode = async () => {
    if (!profile) return;
    setTogglingSellerMode(true);
    const newVal = !profile.role_seller_enabled;
    const { error } = await supabase
      .from('users')
      .update({ role_seller_enabled: newVal })
      .eq('id', profile.id);
    if (!error) setProfile({ ...profile, role_seller_enabled: newVal });
    setTogglingSellerMode(false);
  };

  const handleDeactivateService = async (serviceId: string, currentActive: boolean) => {
    await supabase.from('services').update({ active: !currentActive }).eq('id', serviceId);
    setServices(prev => prev.map(s => s.id === serviceId ? { ...s, active: !currentActive } : s));
  };

  const openEditForm = (service: Service) => {
    // Convert stored minutes back to a human unit
    let duration_value = String(service.duration_mins);
    let duration_unit: 'mins' | 'hours' | 'days' = 'mins';
    if (service.duration_mins >= 1440 && service.duration_mins % 1440 === 0) {
      duration_value = String(service.duration_mins / 1440);
      duration_unit = 'days';
    } else if (service.duration_mins >= 60 && service.duration_mins % 60 === 0) {
      duration_value = String(service.duration_mins / 60);
      duration_unit = 'hours';
    }
    setFormData({
      title: service.title,
      category_id: '',
      description: service.description || '',
      price: String(service.price),
      duration_value,
      duration_unit,
      image_url: service.image_url || '',
    });
    setEditingServiceId(service.id);
    setShowServiceForm(true);
  };

  const handleServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sellerId = profile?.id ?? userId;
    if (!sellerId) return;
    setIsSubmittingService(true);

    // Convert duration to minutes based on selected unit
    const rawVal = parseInt(formData.duration_value) || 1;
    const durationMins =
      formData.duration_unit === 'days' ? rawVal * 1440 :
      formData.duration_unit === 'hours' ? rawVal * 60 :
      rawVal;

    const payload = {
      title: formData.title,
      category_id: formData.category_id || null,
      description: formData.description,
      price: parseFloat(formData.price) || 0,
      duration_mins: durationMins,
      image_url: formData.image_url,
      seller_id: sellerId,
      active: true,
    };

    if (editingServiceId) {
      await supabase.from('services').update(payload).eq('id', editingServiceId);
    } else {
      await supabase.from('services').insert(payload);
    }

    setShowServiceForm(false);
    setFormData(INITIAL_FORM);
    setEditingServiceId(null);
    setIsSubmittingService(false);
    await loadAll(sellerId);
  };

  const handleMarkDelivered = async (orderId: string) => {
    setUpdatingOrderId(orderId);
    await supabase.rpc('update_paid_order_status', { target_order_id: orderId, new_status: 'delivered' });
    setIncomingOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'delivered' } : o));
    setUpdatingOrderId(null);
  };

  const handleMarkInProgress = async (orderId: string) => {
    setUpdatingOrderId(orderId);
    await supabase.rpc('update_paid_order_status', { target_order_id: orderId, new_status: 'in_progress' });
    setIncomingOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'in_progress' } : o));
    setUpdatingOrderId(null);
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex-1 bg-background pb-24">
      <div className="max-w-6xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12 animate-fade-in-up">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <LayoutDashboard className="w-6 h-6 text-primary" />
              <h1 className="text-4xl font-serif">Seller Dashboard</h1>
            </div>
            <p className="text-muted-foreground">Manage your services, track orders, and grow your income.</p>
          </div>
          <button
            onClick={handleToggleSellerMode}
            disabled={togglingSellerMode}
            className={`inline-flex items-center gap-3 px-6 py-3 rounded-full font-medium transition-all shadow-md hover:shadow-lg hover:-translate-y-0.5 ${
              profile?.role_seller_enabled
                ? 'bg-secondary text-white hover:bg-secondary/90'
                : 'bg-foreground text-background hover:bg-foreground/90'
            }`}
          >
            {togglingSellerMode
              ? <Loader2 className="w-5 h-5 animate-spin" />
              : profile?.role_seller_enabled
                ? <ToggleRight className="w-5 h-5" />
                : <ToggleLeft className="w-5 h-5" />}
            {profile?.role_seller_enabled ? 'Seller Mode: ON' : 'Seller Mode: OFF'}
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-12">
          <div className="glass-panel p-6 rounded-2xl animate-fade-in-up" style={{ animationDelay: '0.05s' }}>
            <div className="flex items-center gap-3 mb-1">
              <DollarSign className="w-5 h-5 text-primary" />
              <span className="text-sm text-muted-foreground uppercase tracking-wider font-medium">Total Earnings</span>
            </div>
            <p className="text-4xl font-serif font-semibold">${totalEarnings.toFixed(2)}</p>
            <p className="text-xs text-muted-foreground mt-1">From released orders only</p>
          </div>
          <div className="glass-panel p-6 rounded-2xl animate-fade-in-up" style={{ animationDelay: '0.1s' }}>
            <div className="flex items-center gap-3 mb-1">
              <Package className="w-5 h-5 text-primary" />
              <span className="text-sm text-muted-foreground uppercase tracking-wider font-medium">Active Services</span>
            </div>
            <p className="text-4xl font-serif font-semibold">{services.filter(s => s.active).length}</p>
            <p className="text-xs text-muted-foreground mt-1">Live on Browse page</p>
          </div>
          <div className="glass-panel p-6 rounded-2xl animate-fade-in-up" style={{ animationDelay: '0.15s' }}>
            <div className="flex items-center gap-3 mb-1">
              <Star className="w-5 h-5 text-primary" />
              <span className="text-sm text-muted-foreground uppercase tracking-wider font-medium">Incoming Orders</span>
            </div>
            <p className="text-4xl font-serif font-semibold">{incomingOrders.length}</p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting your action</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
          {/* LEFT: Services Management */}
          <div className="lg:col-span-3 animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-serif">My Services</h2>
              <button
                onClick={() => { setShowServiceForm(true); setEditingServiceId(null); setFormData(INITIAL_FORM); }}
                className="inline-flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-primary/90 transition-colors shadow-sm hover:shadow-md"
              >
                <PlusCircle className="w-4 h-4" /> Add Service
              </button>
            </div>

            {services.length === 0 ? (
              <div className="py-16 border-2 border-dashed border-border rounded-2xl text-center">
                <Package className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
                <h3 className="font-serif text-xl text-muted-foreground mb-2">No services yet</h3>
                <p className="text-muted-foreground text-sm">Click "Add Service" to list your first skill!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {services.map(service => (
                  <div key={service.id} className="glass-card p-4 rounded-xl flex items-center gap-4">
                    {service.image_url && (
                      <img src={service.image_url} alt={service.title} className="w-16 h-16 rounded-lg object-cover shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <h3 className="font-medium truncate">{service.title}</h3>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${service.active ? 'bg-secondary/10 text-secondary' : 'bg-muted text-muted-foreground'}`}>
                          {service.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">${service.price} · {formatDuration(service.duration_mins)}</p>
                      {service.categories && <p className="text-xs text-muted-foreground">{service.categories.name}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => openEditForm(service)}
                        title="Edit"
                        className="p-2 hover:bg-muted rounded-lg transition-colors"
                      >
                        <Pencil className="w-4 h-4 text-muted-foreground" />
                      </button>
                      <button
                        onClick={() => handleDeactivateService(service.id, service.active)}
                        title={service.active ? 'Deactivate' : 'Activate'}
                        className="p-2 hover:bg-muted rounded-lg transition-colors"
                      >
                        <PowerOff className={`w-4 h-4 ${service.active ? 'text-destructive' : 'text-secondary'}`} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Verification Badge */}
            <div className="mt-10 glass-panel p-6 rounded-2xl border border-secondary/20">
              <div className="flex items-center gap-3 mb-3">
                <ShieldCheck className="w-5 h-5 text-secondary" />
                <h3 className="font-serif text-lg">Verification Badge</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Self-declare your skills to earn a verification badge shown on your profile and services.
              </p>
              <label className="flex items-center gap-3 cursor-pointer group">
                <input type="checkbox" className="w-4 h-4 accent-secondary" defaultChecked={false} />
                <span className="text-sm font-medium group-hover:text-secondary transition-colors">
                  I confirm my listed skills are accurate and I can deliver them professionally.
                </span>
              </label>
            </div>
          </div>

          {/* RIGHT: Incoming Orders */}
          <div className="lg:col-span-2 animate-fade-in" style={{ animationDelay: '0.25s' }}>
            <h2 className="text-2xl font-serif mb-6">Incoming Orders</h2>
            {incomingOrders.length === 0 ? (
              <div className="py-16 border-2 border-dashed border-border rounded-2xl text-center">
                <Package className="w-10 h-10 text-muted-foreground mx-auto mb-4" />
                <h3 className="font-serif text-xl text-muted-foreground mb-2">All caught up!</h3>
                <p className="text-muted-foreground text-sm">No pending orders right now.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {incomingOrders.map(order => (
                  <div key={order.id} className="glass-panel p-5 rounded-2xl">
                    <div className="flex items-start gap-3 mb-3">
                      <img src={order.users?.avatar_url || 'https://www.gravatar.com/avatar/?d=mp'} alt={order.users?.name || 'Unknown Buyer'} className="w-9 h-9 rounded-full object-cover shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{order.users?.name || 'Unknown buyer'}</p>
                        <p className="text-xs text-muted-foreground truncate">{order.services?.title ?? 'Unknown service'}</p>
                      </div>
                      <span className="ml-auto text-sm font-semibold shrink-0">
                        ${order.services?.price ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs px-3 py-1 rounded-full font-medium ${
                        order.status === 'placed' ? 'bg-primary/10 text-primary' :
                        order.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                        order.status === 'delivered' ? 'bg-secondary/10 text-secondary' :
                        'bg-muted text-muted-foreground'
                      }`}>
                        {order.status.replace('_', ' ').toUpperCase()}
                      </span>
                      <div className="flex gap-2">
                        {order.status === 'placed' && (
                          <button
                            onClick={() => handleMarkInProgress(order.id)}
                            disabled={updatingOrderId === order.id}
                            className="text-xs bg-foreground text-background px-3 py-1.5 rounded-full hover:bg-primary transition-colors disabled:opacity-50"
                          >
                            {updatingOrderId === order.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Start Work'}
                          </button>
                        )}
                        {order.status === 'in_progress' && (
                          <button
                            onClick={() => handleMarkDelivered(order.id)}
                            disabled={updatingOrderId === order.id}
                            className="text-xs bg-secondary text-white px-3 py-1.5 rounded-full hover:bg-secondary/90 transition-colors disabled:opacity-50"
                          >
                            {updatingOrderId === order.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Mark Delivered'}
                          </button>
                        )}
                        {order.status === 'delivered' && (
                          <span className="text-xs text-secondary font-medium">Awaiting buyer approval</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Service Form Modal */}
      {showServiceForm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-8 animate-fade-in-up">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-serif">{editingServiceId ? 'Edit Service' : 'New Service'}</h2>
              <button onClick={() => setShowServiceForm(false)} className="p-2 hover:bg-muted rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleServiceSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title <span className="text-destructive">*</span></label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={e => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. I will build a React App"
                  className="w-full px-4 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Price ($) <span className="text-destructive">*</span></label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={formData.price}
                    onChange={e => setFormData({ ...formData, price: e.target.value })}
                    placeholder="50"
                    className="w-full px-4 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Delivery Time</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="1"
                      value={formData.duration_value}
                      onChange={e => setFormData({ ...formData, duration_value: e.target.value })}
                      className="w-20 px-3 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    <select
                      value={formData.duration_unit}
                      onChange={e => setFormData({ ...formData, duration_unit: e.target.value as 'mins' | 'hours' | 'days' })}
                      className="flex-1 px-3 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 bg-white"
                    >
                      <option value="mins">Minutes</option>
                      <option value="hours">Hours</option>
                      <option value="days">Days</option>
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Category</label>
                <select
                  value={formData.category_id}
                  onChange={e => setFormData({ ...formData, category_id: e.target.value })}
                  className="w-full px-4 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 bg-white"
                >
                  <option value="">Select a category...</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe your service, what's included, your experience..."
                  rows={3}
                  className="w-full px-4 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Image URL</label>
                <input
                  type="url"
                  value={formData.image_url}
                  onChange={e => setFormData({ ...formData, image_url: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-4 py-2 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingService}
                className="w-full bg-foreground text-background py-3 rounded-full font-medium hover:bg-primary transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmittingService
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                  : editingServiceId ? 'Save Changes' : 'Publish Service'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
