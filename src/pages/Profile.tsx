import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import {
  User, Mail, FileText, Camera, Loader2, CheckCircle,
  AlertCircle, Coins, ShieldCheck, CreditCard
} from 'lucide-react';

type UserProfile = {
  id: string;
  name: string;
  email: string;
  avatar_url: string;
  bio: string;
  role_seller_enabled: boolean;
  skill_coins: number;
  upi_id?: string;
};

export default function Profile() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disputeCount, setDisputeCount] = useState<number>(0);
  const [buyerDisputeCount, setBuyerDisputeCount] = useState<number>(0);
  const [totalCashOrders, setTotalCashOrders] = useState<number>(0);
  const [noShowCashOrders, setNoShowCashOrders] = useState<number>(0);

  // Form state
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [upiId, setUpiId] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }

      setAuthEmail(session.user.email ?? '');

      const { data } = await supabase
        .from('users')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      if (data) {
        const p = data as UserProfile;
        setProfile(p);
        setName(p.name ?? '');
        setBio(p.bio ?? '');
        setUpiId(p.upi_id ?? '');
        setAvatarUrl(p.avatar_url ?? '');
        setAvatarPreview(p.avatar_url ?? '');
      } else {
        // No public profile yet — prefill from auth
        setName(session.user.user_metadata?.full_name ?? '');
      }

      // Fetch dispute count
      const { data: disputeData } = await supabase.rpc('get_user_disputes', { target_user_id: session.user.id });
      if (typeof disputeData === 'number') {
        setDisputeCount(disputeData);
      }

      const { data: buyerDisputeData } = await supabase.rpc('get_buyer_disputes', { target_user_id: session.user.id });
      if (typeof buyerDisputeData === 'number') {
        setBuyerDisputeCount(buyerDisputeData);
      }

      // Fetch cash order metrics
      const { data: myServices } = await supabase.from('services').select('id').eq('seller_id', session.user.id);
      if (myServices && myServices.length > 0) {
        const serviceIds = myServices.map((s: any) => s.id);
        const { data: cashOrders } = await supabase
          .from('orders')
          .select('status, created_at')
          .eq('payment_method', 'cash')
          .in('service_id', serviceIds);
          
        if (cashOrders) {
          setTotalCashOrders(cashOrders.length);
          // A no-show is a cash order that has been stuck in 'delivered' for more than 48 hours
          const fortyEightHoursAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
          setNoShowCashOrders(cashOrders.filter(o => o.status === 'delivered' && o.created_at < fortyEightHoursAgo).length);
        }
      }

      setLoading(false);
    };
    init();
  }, [navigate]);

  const handleAvatarUrlChange = (url: string) => {
    setAvatarUrl(url);
    setAvatarPreview(url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    setSuccess(false);

    const { error: err } = await supabase
      .from('users')
      .update({
        name: name.trim(),
        bio: bio.trim(),
        upi_id: upiId.trim(),
        avatar_url: avatarUrl.trim(),
      })
      .eq('id', profile.id);

    if (err) {
      setError('Failed to save changes: ' + err.message);
    } else {
      setProfile(prev => prev ? { ...prev, name, bio, upi_id: upiId, avatar_url: avatarUrl } : prev);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const initials = (name || authEmail || '?').slice(0, 2).toUpperCase();

  return (
    <div className="flex-1 bg-background pb-24">
      <div className="max-w-4xl mx-auto px-6 py-12">

        {/* Header */}
        <div className="mb-10 animate-fade-in-up">
          <div className="flex items-center gap-3 mb-2">
            <User className="w-6 h-6 text-primary" />
            <h1 className="text-4xl font-serif">Profile Settings</h1>
          </div>
          <p className="text-muted-foreground">Update your personal details, bio, and profile photo.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

          {/* LEFT: Avatar & Summary card */}
          <div className="lg:col-span-1 animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <div className="glass-panel p-6 rounded-2xl text-center">
              {/* Avatar */}
              <div className="relative inline-block mb-4">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt={name}
                    onError={() => setAvatarPreview('')}
                    className="w-28 h-28 rounded-full object-cover border-4 border-white shadow-lg"
                  />
                ) : (
                  <div className="w-28 h-28 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center border-4 border-white shadow-lg">
                    <span className="text-white text-3xl font-serif font-bold">{initials}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setShowUrlInput(!showUrlInput)}
                  className="absolute bottom-0 right-0 bg-foreground text-background w-9 h-9 rounded-full flex items-center justify-center hover:bg-primary transition-colors shadow-md"
                  title="Change photo"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <h2 className="text-xl font-serif font-semibold mb-1">{name || 'Your Name'}</h2>
              <p className="text-sm text-muted-foreground mb-4">{authEmail}</p>

              {disputeCount > 0 && (
                <div className="inline-flex items-center gap-1.5 bg-orange-50 border border-orange-200 text-orange-700 px-3 py-1.5 rounded-full text-xs font-medium mb-2 w-full justify-center">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {disputeCount} Disputed {disputeCount === 1 ? 'Order/Swap (Seller)' : 'Orders/Swaps (Seller)'}
                </div>
              )}

              {buyerDisputeCount > 0 && (
                <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 text-red-700 px-3 py-1.5 rounded-full text-xs font-medium mb-4 w-full justify-center">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {buyerDisputeCount} Disputed {buyerDisputeCount === 1 ? 'Order (Buyer)' : 'Orders (Buyer)'}
                </div>
              )}

              {totalCashOrders > 0 && (
                <div className="inline-flex flex-col items-center gap-1 bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-xl text-sm font-medium w-full mb-4">
                  <span className="text-xs uppercase tracking-wider font-bold opacity-70">Cash No-Show Rate</span>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                    <span>{noShowCashOrders} of {totalCashOrders} cash orders unconfirmed</span>
                  </div>
                </div>
              )}

              {/* Stats */}
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <div className="flex items-center justify-center gap-1 text-amber-700 mb-1">
                    <Coins className="w-4 h-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Coins</span>
                  </div>
                  <p className="text-2xl font-serif font-bold text-amber-700">{profile?.skill_coins ?? 0}</p>
                </div>
                <div className={`rounded-xl p-3 border ${profile?.role_seller_enabled ? 'bg-secondary/10 border-secondary/30' : 'bg-muted border-border'}`}>
                  <div className={`flex items-center justify-center gap-1 mb-1 ${profile?.role_seller_enabled ? 'text-secondary' : 'text-muted-foreground'}`}>
                    <ShieldCheck className="w-4 h-4" />
                    <span className="text-xs font-medium uppercase tracking-wider">Seller</span>
                  </div>
                  <p className={`text-sm font-semibold ${profile?.role_seller_enabled ? 'text-secondary' : 'text-muted-foreground'}`}>
                    {profile?.role_seller_enabled ? 'Active' : 'Inactive'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Edit form */}
          <div className="lg:col-span-2 animate-fade-in" style={{ animationDelay: '0.15s' }}>
            <form onSubmit={handleSave} className="glass-panel p-8 rounded-2xl space-y-6">

              {/* Photo URL input (toggleable) */}
              {showUrlInput && (
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 animate-fade-in">
                  <label className="block text-sm font-medium mb-2 text-primary">
                    <Camera className="w-4 h-4 inline mr-1" />
                    Profile Photo URL
                  </label>
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={e => handleAvatarUrlChange(e.target.value)}
                    placeholder="https://images.unsplash.com/photo-..."
                    className="w-full px-4 py-2.5 rounded-lg border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Paste any public image URL. Unsplash avatars work great!</p>
                  <button
                    type="button"
                    onClick={() => setShowUrlInput(false)}
                    className="mt-2 text-xs text-muted-foreground hover:text-foreground transition-colors underline"
                  >
                    Done
                  </button>
                </div>
              )}

              {/* Full Name */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  <User className="w-4 h-4 inline mr-1.5 text-muted-foreground" />
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-4 py-3 rounded-xl border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 transition-shadow"
                />
              </div>

              {/* Email (read-only — from Supabase Auth) */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  <Mail className="w-4 h-4 inline mr-1.5 text-muted-foreground" />
                  Email Address
                  <span className="ml-2 text-xs text-muted-foreground font-normal">(managed by auth provider)</span>
                </label>
                <input
                  type="email"
                  value={authEmail}
                  readOnly
                  className="w-full px-4 py-3 rounded-xl border border-input bg-muted/50 text-muted-foreground cursor-not-allowed"
                />
              </div>

              {/* Bio */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  <FileText className="w-4 h-4 inline mr-1.5 text-muted-foreground" />
                  Bio
                  <span className="ml-2 text-xs text-muted-foreground font-normal">({bio.length}/300)</span>
                </label>
                <textarea
                  value={bio}
                  onChange={e => setBio(e.target.value.slice(0, 300))}
                  rows={4}
                  placeholder="Tell buyers and collaborators a bit about yourself — your skills, experience, or interests..."
                  className="w-full px-4 py-3 rounded-xl border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none transition-shadow"
                />
              </div>

              {/* UPI ID */}
              <div>
                <label className="block text-sm font-medium mb-1.5">
                  <CreditCard className="w-4 h-4 inline mr-1.5 text-muted-foreground" />
                  UPI ID / Payment Details
                  <span className="ml-2 text-xs text-muted-foreground font-normal">(for receiving payments)</span>
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={e => setUpiId(e.target.value)}
                  placeholder="e.g., yourname@bank"
                  className="w-full px-4 py-3 rounded-xl border border-input focus:outline-none focus:ring-2 focus:ring-primary/20 transition-shadow"
                />
              </div>

              {/* Status messages */}
              {error && (
                <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-4 py-3 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}
              {success && (
                <div className="flex items-center gap-2 text-secondary text-sm bg-secondary/10 px-4 py-3 rounded-lg animate-fade-in">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  Profile saved successfully!
                </div>
              )}

              {/* Save button */}
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-foreground text-background py-3.5 rounded-full font-medium hover:bg-primary transition-all hover:shadow-lg hover:-translate-y-0.5 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving changes...</>
                  : 'Save Profile'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Hidden file input (not functional without Storage, but UI is ready) */}
      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" />
    </div>
  );
}
