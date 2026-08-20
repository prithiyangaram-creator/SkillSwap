import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';
import {
  RefreshCw, CheckCircle, Loader2, ArrowRightLeft,
  Zap, Sparkles, X, Users, Plus, ArrowRight, Search, ChevronDown
} from 'lucide-react';

type SwapOffer = {
  id: string;
  user_id: string;
  offering_skill_id: string;
  wanting_skill_id: string;
  status: string;
  created_at: string;
  users: { name: string; avatar_url: string };
  offering_skill: { name: string };
  wanting_skill: { name: string };
};

type Skill = { id: string; name: string };

// Light Sage palette & Coral Accent
const BG = '#FAF7F2';
const CARD = '#F2F5F2'; // very light sage
const CARD2 = '#FFFFFF';
const BORDER = '#DCE4DC';
const TEXT = '#1E2A1E'; // dark charcoal
const MUTED = '#5E735E'; 
const SAGE = '#4A6B4A';
const CORAL = '#FF5A36';

/* ── Custom Command-Palette Skill Picker ── */
function SkillPicker({ skills, value, onChange, label, placeholder }: { skills: Skill[], value: string, onChange: (val: string) => void, label: string, placeholder: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = skills.filter(s => s.name.toLowerCase().includes(query.toLowerCase()));
  const selected = skills.find(s => s.id === value);

  // Dynamic Emoji Mapper based on our seeded skills
  const getEmoji = (name: string) => {
    if (['React Development', 'Python Scripting', 'Node.js Backend', 'Mobile Dev', 'DevOps'].includes(name)) return '💻';
    if (['UI/UX Design', 'Figma Design', 'Logo Design', 'Video Editing', 'Illustration'].includes(name)) return '🎨';
    if (['Copywriting', 'Translation', 'Content Strategy', 'Technical Writing'].includes(name)) return '✍️';
    if (['SEO Optimization', 'Social Media', 'Data Analysis', 'Email Marketing'].includes(name)) return '📈';
    if (['Audio Engineering', 'Voice Over', 'Music Production'].includes(name)) return '🎵';
    return '✨';
  };

  return (
    <div className="relative w-full" ref={wrapperRef}>
      <label className="block text-xs font-bold uppercase tracking-widest mb-2 transition-colors duration-200" style={{ color: isOpen ? CORAL : SAGE }}>
        {label}
      </label>
      
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full rounded-xl px-5 py-4 flex items-center justify-between cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg"
        style={{ 
          background: CARD2, 
          border: `1.5px solid ${isOpen ? SAGE : BORDER}`, 
          color: TEXT,
          boxShadow: isOpen ? `0 0 0 4px ${SAGE}20` : 'none'
        }}
        onMouseEnter={e => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = CORAL;
            e.currentTarget.style.boxShadow = `0 0 0 4px ${CORAL}10`;
          }
        }}
        onMouseLeave={e => {
          if (!isOpen) {
            e.currentTarget.style.borderColor = BORDER;
            e.currentTarget.style.boxShadow = 'none';
          }
        }}
      >
        {selected ? (
          <div className="flex items-center gap-2 animate-fade-in">
            <span className="text-xl">{getEmoji(selected.name)}</span>
            <span className="font-semibold text-base">{selected.name}</span>
          </div>
        ) : (
          <span style={{ color: MUTED }} className="text-base">{placeholder}</span>
        )}
        <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} style={{ color: isOpen ? CORAL : MUTED }} />
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-2 rounded-xl overflow-hidden shadow-2xl border animate-fade-in-up"
          style={{ background: CARD, borderColor: BORDER }}>
          <div className="p-3 border-b" style={{ borderColor: BORDER }}>
            <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg transition-colors" style={{ background: BG }}>
              <Search className="w-4 h-4 shrink-0" style={{ color: CORAL }} />
              <input
                autoFocus
                type="text"
                placeholder="Type to filter..."
                className="w-full bg-transparent outline-none text-sm placeholder:text-opacity-50"
                style={{ color: TEXT }}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="max-h-60 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="p-4 text-center text-sm" style={{ color: MUTED }}>No skills found for "{query}"</p>
            ) : (
              filtered.map((s) => (
                <div
                  key={s.id}
                  onClick={() => { onChange(s.id); setIsOpen(false); setQuery(''); }}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors"
                  style={{ background: 'transparent' }}
                  onMouseEnter={e => e.currentTarget.style.background = '#00000008'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <span className="text-xl">{getEmoji(s.name)}</span>
                  <span className="font-medium text-sm">{s.name}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Exchange() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [myOffer, setMyOffer] = useState<SwapOffer | null>(null);
  const [matches, setMatches] = useState<SwapOffer[]>([]);
  const [allOffers, setAllOffers] = useState<SwapOffer[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [totalActiveSwaps, setTotalActiveSwaps] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'matches' | 'browse'>('matches');

  const [offeringSkillId, setOfferingSkillId] = useState('');
  const [wantingSkillId, setWantingSkillId] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [isAccepting, setIsAccepting] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { navigate('/auth'); return; }
      setUser(session.user);
      await loadData(session.user.id);
    };
    init();
  }, [navigate]);

  const loadData = async (userId: string) => {
    setLoading(true);
    
    // Load skills
    const { data: skillsData } = await supabase.from('skills').select('*').order('name');
    setSkills(skillsData || []);

    // Load active swaps count
    const { count } = await supabase.from('swap_offers').select('*', { count: 'exact', head: true }).eq('status', 'open');
    setTotalActiveSwaps(count || 0);

    const { data: offerData } = await supabase
      .from('swap_offers')
      .select('*, users:user_id(name, avatar_url), offering_skill:skills!offering_skill_id(name), wanting_skill:skills!wanting_skill_id(name)')
      .eq('user_id', userId)
      .eq('status', 'open')
      .maybeSingle();

    setMyOffer(offerData as unknown as SwapOffer ?? null);

    const { data: allData } = await supabase
      .from('swap_offers')
      .select('*, users:user_id(name, avatar_url), offering_skill:skills!offering_skill_id(name), wanting_skill:skills!wanting_skill_id(name)')
      .eq('status', 'open')
      .neq('user_id', userId)
      .order('created_at', { ascending: false });

    const others = (allData as unknown as SwapOffer[]) ?? [];
    setAllOffers(others);

    if (offerData) {
      const matched = others.filter(o => 
        o.offering_skill_id === offerData.wanting_skill_id && 
        o.wanting_skill_id === offerData.offering_skill_id
      );
      setMatches(matched);
    } else {
      setMatches([]);
    }
    setLoading(false);
  };

  const handlePostOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offeringSkillId || !wantingSkillId || !user) return;
    setIsPosting(true);
    setPostError(null);
    const { error } = await supabase.from('swap_offers').insert({
      user_id: user.id,
      offering_skill_id: offeringSkillId,
      wanting_skill_id: wantingSkillId,
      status: 'open',
    });
    
    if (error) {
      setPostError('Could not post offer: ' + error.message);
      setIsPosting(false);
    } else {
      setSuccessMessage('Successfully posted your offer!');
      setTimeout(async () => {
        setOfferingSkillId('');
        setWantingSkillId('');
        setSuccessMessage(null);
        setIsPosting(false);
        await loadData(user.id);
      }, 1500);
    }
  };

  const handleWithdraw = async () => {
    if (!myOffer) return;
    setIsWithdrawing(true);
    await supabase.from('swap_offers').update({ status: 'cancelled' }).eq('id', myOffer.id);
    setMyOffer(null);
    setMatches([]);
    setIsWithdrawing(false);
    // update count
    const { count } = await supabase.from('swap_offers').select('*', { count: 'exact', head: true }).eq('status', 'open');
    setTotalActiveSwaps(count || 0);
  };

  const handleAcceptSwap = async (matchOffer: SwapOffer) => {
    if (!myOffer || !user) return;
    setIsAccepting(matchOffer.id);
    try {
      const { error } = await supabase.rpc('accept_swap', {
        my_offer_id: myOffer.id,
        match_offer_id: matchOffer.id
      });
      if (error) throw error;
      
      setSuccessMessage(`Swap accepted with ${matchOffer.users?.name || 'Unknown User'}! Redirecting...`);
      setTimeout(() => navigate('/orders'), 1800);
    } catch (err: any) {
      setPostError('Failed to accept swap: ' + (err.message || 'Please try again.'));
      setIsAccepting(null);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex justify-center items-center" style={{ background: BG }}>
        <Loader2 className="animate-spin w-8 h-8" style={{ color: CORAL }} />
      </div>
    );
  }

  return (
    <div className="flex-1" style={{ background: BG, color: TEXT }}>

      {/* ── HERO ── */}
      <div className="max-w-5xl mx-auto px-6 pt-16 pb-10 text-center animate-fade-in-up">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-semibold mb-5 border"
          style={{ background: '#FF5A3615', borderColor: CORAL, color: CORAL }}>
          <Zap className="w-4 h-4" />
          Zero fees · Pure skill exchange
        </div>
        <h1 className="text-5xl md:text-6xl font-serif leading-tight mb-4 flex flex-col md:flex-row items-center justify-center gap-4">
          <span className="text-foreground drop-shadow-sm">Skill</span>
          <div className="w-14 h-14 rounded-full flex items-center justify-center border-2 animate-[spin_6s_linear_infinite]"
            style={{ background: CARD2, borderColor: CORAL }}>
            <ArrowRightLeft className="w-7 h-7" style={{ color: CORAL }} />
          </div>
          <span className="italic" style={{ color: SAGE, textShadow: 'none' }}>Exchange</span>
        </h1>
        <p className="text-lg max-w-md mx-auto mb-6" style={{ color: MUTED }}>
          Trade your expertise with other professionals. No money — only knowledge.
        </p>
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider"
          style={{ background: '#FF5A3620', color: CORAL }}>
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ background: CORAL }}></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ background: CORAL }}></span>
          </span>
          {totalActiveSwaps} Active Swaps Right Now
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 pb-24">

        {/* ── BANNERS ── */}
        {successMessage && (
          <div className="mb-6 flex items-center gap-3 px-5 py-4 rounded-2xl border animate-fade-in shadow-sm"
            style={{ background: '#E8F5E9', borderColor: '#A5D6A7', color: '#2E7D32' }}>
            <CheckCircle className="w-5 h-5 shrink-0" />
            <span className="font-medium">{successMessage}</span>
          </div>
        )}
        {postError && (
          <div className="mb-6 flex items-center gap-3 px-5 py-4 rounded-2xl border animate-fade-in shadow-sm"
            style={{ background: '#FFEBEE', borderColor: '#EF9A9A', color: '#C62828' }}>
            <X className="w-5 h-5 shrink-0" />
            <span className="font-medium">{postError}</span>
          </div>
        )}

        {myOffer ? (
          <div className="space-y-8">
            {/* ── ACTIVE OFFER BANNER ── */}
            <div className="rounded-2xl p-6 border animate-fade-in-up shadow-xl transition-all hover:border-[#4A6B4A]"
              style={{ background: CARD2, borderColor: '#3A4F3A' }}>
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: SAGE }}>Your Active Offer</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="px-4 py-2 rounded-full text-sm font-semibold border shadow-sm"
                      style={{ background: '#E8F0E8', borderColor: '#A8C5A8', color: '#2D4A2D' }}>
                      🎯 {myOffer.offering_skill.name}
                    </span>
                    <RefreshCw className="w-4 h-4 shrink-0" style={{ color: CORAL }} />
                    <span className="px-4 py-2 rounded-full text-sm font-semibold border shadow-sm"
                      style={{ background: CARD, borderColor: BORDER, color: TEXT }}>
                      ✨ {myOffer.wanting_skill.name}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleWithdraw}
                  disabled={isWithdrawing}
                  className="flex items-center gap-2 px-4 py-2 rounded-full text-sm border transition-all shrink-0 font-medium"
                  style={{ borderColor: BORDER, color: MUTED }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#E07878'; (e.currentTarget as HTMLButtonElement).style.borderColor = '#6B2E2E'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = MUTED; (e.currentTarget as HTMLButtonElement).style.borderColor = BORDER; }}
                >
                  {isWithdrawing ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
                  Withdraw
                </button>
              </div>
            </div>

            {/* ── TABS ── */}
            <div className="flex gap-2">
              {(['matches', 'browse'] as const).map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold border transition-all hover:scale-105"
                  style={activeTab === tab
                    ? { background: CORAL, borderColor: CORAL, color: '#fff', boxShadow: `0 4px 14px 0 ${CORAL}40` }
                    : { background: 'transparent', borderColor: BORDER, color: MUTED }}>
                  {tab === 'matches' ? <Sparkles className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                  {tab === 'matches' ? `Matches (${matches.length})` : `All Offers (${allOffers.length})`}
                </button>
              ))}
            </div>

            {/* ── MATCHES TAB ── */}
            {activeTab === 'matches' && (
              <div className="space-y-8">
                {matches.length === 0 ? (
                  <div className="py-16 text-center rounded-2xl border" style={{ background: CARD, borderColor: BORDER }}>
                    <Sparkles className="w-10 h-10 mx-auto mb-4" style={{ color: BORDER }} />
                    <p className="text-lg font-medium mb-1" style={{ color: TEXT }}>No direct matches yet</p>
                    <p className="text-sm mb-4" style={{ color: MUTED }}>We couldn't find a direct mutual swap offer for your exact skills.</p>
                  </div>
                ) : (
                  <div className="grid gap-4 animate-fade-in">
                    <h3 className="text-lg font-serif mb-2" style={{ color: TEXT }}>Exact Matches</h3>
                    {matches.map(match => (
                      <MatchCard key={match.id} match={match} myOffer={myOffer} isAccepting={isAccepting} onAccept={handleAcceptSwap} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── BROWSE TAB ── */}
            {activeTab === 'browse' && (
              allOffers.length === 0 ? (
                <div className="py-16 text-center rounded-2xl border" style={{ background: CARD, borderColor: BORDER }}>
                  <Users className="w-10 h-10 mx-auto mb-4" style={{ color: BORDER }} />
                  <p className="text-lg font-medium" style={{ color: TEXT }}>No open offers yet</p>
                  <p className="text-sm mt-1" style={{ color: MUTED }}>Be the first to post!</p>
                </div>
              ) : (
                <div className="grid gap-4 animate-fade-in">
                  {allOffers.map(offer => (
                    <OfferCard key={offer.id} offer={offer} myOffer={myOffer} isAccepting={isAccepting} onAccept={handleAcceptSwap} />
                  ))}
                </div>
              )
            )}
          </div>

        ) : (

          /* ── POST OFFER FORM ── */
          <div className="max-w-2xl mx-auto space-y-10">
            <div className="rounded-3xl p-8 md:p-10 border animate-fade-in-up relative"
              style={{ background: CARD, borderColor: BORDER, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>

              <div className="text-center mb-10">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 border"
                  style={{ background: '#2D4A2D', borderColor: '#4A6B4A' }}>
                  <Zap className="w-7 h-7" style={{ color: CORAL }} />
                </div>
                <h2 className="text-3xl font-serif mb-2" style={{ color: TEXT }}>Post a Swap</h2>
                <p className="text-sm" style={{ color: MUTED }}>Tell the community what you offer and what you need in return.</p>
              </div>

              <form onSubmit={handlePostOffer} className="space-y-6 relative">
                {/* Overlay while posting to prevent interaction */}
                {isPosting && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl backdrop-blur-[2px]" style={{ background: 'rgba(30, 42, 30, 0.4)' }} />
                )}

                {/* Custom Pickers */}
                <SkillPicker 
                  skills={skills} 
                  value={offeringSkillId} 
                  onChange={setOfferingSkillId} 
                  label="I can offer..." 
                  placeholder="Search your expertise..." 
                />

                {/* Connector */}
                <div className="flex items-center gap-3 py-2">
                  <div className="flex-1 h-px" style={{ background: BORDER }} />
                  <div className="flex items-center gap-2 px-4 py-2 rounded-full border group transition-colors"
                    style={{ background: CARD2, borderColor: BORDER, color: MUTED }}
                    onMouseEnter={e => { e.currentTarget.style.color = TEXT; e.currentTarget.style.background = CARD; }}
                    onMouseLeave={e => { e.currentTarget.style.color = MUTED; e.currentTarget.style.background = CARD2; e.currentTarget.style.borderColor = BORDER; }}>
                    <RefreshCw className="w-4 h-4 group-hover:animate-spin transition-all" style={{ color: CORAL }} />
                    <span className="text-xs font-bold uppercase tracking-wider transition-colors">
                      In exchange for
                    </span>
                  </div>
                  <div className="flex-1 h-px" style={{ background: BORDER }} />
                </div>

                <SkillPicker 
                  skills={skills} 
                  value={wantingSkillId} 
                  onChange={setWantingSkillId} 
                  label="I'm looking for..." 
                  placeholder="Search the skill you need..." 
                />

                <div className="pt-4">
                  <button
                    type="submit"
                    disabled={isPosting || !offeringSkillId || !wantingSkillId}
                    className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-1"
                    style={{ 
                      background: (isPosting || !offeringSkillId || !wantingSkillId) ? SAGE : CORAL, 
                      color: (isPosting || !offeringSkillId || !wantingSkillId) ? '#1A2A1A' : '#fff',
                      boxShadow: (!isPosting && offeringSkillId && wantingSkillId) ? `0 10px 25px -5px ${CORAL}50` : 'none'
                    }}>
                    {isPosting
                      ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</>
                      : <><Plus className="w-5 h-5" /> Post & Find Matches</>}
                  </button>
                </div>
              </form>
            </div>

            {/* Browse other offers (before posting) */}
            {allOffers.length > 0 && (
              <div className="animate-fade-in mt-16">
                <div className="flex items-center gap-3 mb-6">
                  <Users className="w-5 h-5" style={{ color: CORAL }} />
                  <h3 className="text-xl font-serif" style={{ color: TEXT }}>Open Offers ({allOffers.length})</h3>
                  <span className="text-sm" style={{ color: MUTED }}>— post your offer to unlock matches</span>
                </div>
                <div className="grid gap-4">
                  {allOffers.map(offer => (
                    <OfferCard key={offer.id} offer={offer} myOffer={null} isAccepting={isAccepting} onAccept={handleAcceptSwap} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Match Card ── */
function MatchCard({ match, myOffer, isAccepting, onAccept }: {
  match: SwapOffer; myOffer: SwapOffer;
  isAccepting: string | null; onAccept: (m: SwapOffer) => void;
}) {
  const initials = (match.users.name ?? '?').slice(0, 2).toUpperCase();
  return (
    <div className="rounded-2xl p-6 border transition-all hover:-translate-y-1 hover:shadow-xl" 
      style={{ background: CARD2, borderColor: BORDER, boxShadow: '0 10px 30px -10px rgba(0,0,0,0.05)' }}>
      <div className="flex flex-col md:flex-row items-start md:items-center gap-5">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          {match.users?.avatar_url ? (
            <img src={match.users.avatar_url} alt={match.users?.name || 'Unknown User'}
              className="w-14 h-14 rounded-full object-cover shrink-0 border-2"
              style={{ borderColor: CORAL }} />
          ) : (
            <div className="w-14 h-14 rounded-full flex items-center justify-center shrink-0 border-2 font-bold text-lg"
              style={{ background: CARD, borderColor: CORAL, color: SAGE }}>
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <p className="font-semibold text-lg" style={{ color: TEXT }}>{match.users?.name || 'Unknown User'}</p>
              <span className="text-xs px-2.5 py-1 rounded-full font-bold border"
                style={{ background: '#FF5A3615', borderColor: CORAL, color: CORAL }}>
                ✓ Exact Match
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs px-3 py-1.5 rounded-lg font-medium border shadow-sm"
                style={{ background: CARD, borderColor: BORDER, color: TEXT }}>
                Offers: {match.offering_skill.name}
              </span>
              <RefreshCw className="w-3 h-3 shrink-0" style={{ color: CORAL }} />
              <span className="text-xs px-3 py-1.5 rounded-lg font-medium border shadow-sm"
                style={{ background: CARD, borderColor: BORDER, color: MUTED }}>
                Wants: {match.wanting_skill.name}
              </span>
            </div>
          </div>
        </div>
        <button
          onClick={() => onAccept(match)}
          disabled={!!isAccepting}
          className="flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-all disabled:opacity-50 shrink-0 hover:scale-105"
          style={{ background: CORAL, color: '#fff', boxShadow: `0 4px 14px 0 ${CORAL}50` }}>
          {isAccepting === match.id
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Accepting...</>
            : <><CheckCircle className="w-4 h-4" /> Accept Swap</>}
        </button>
      </div>
      <div className="mt-5 pt-4 text-xs flex flex-wrap items-center justify-center md:justify-start gap-2" style={{ borderTop: `1px solid ${BORDER}`, color: SAGE }}>
        <span>You give</span>
        <span className="font-semibold" style={{ color: CORAL }}>{myOffer.offering_skill.name}</span>
        <ArrowRight className="w-3 h-3" />
        <span>You receive</span>
        <span className="font-semibold" style={{ color: TEXT }}>{match.offering_skill.name}</span>
      </div>
    </div>
  );
}

/* ── Offer Card ── */
function OfferCard({ offer, myOffer, isAccepting, onAccept }: {
  offer: SwapOffer; myOffer: SwapOffer | null;
  isAccepting: string | null; onAccept: (m: SwapOffer) => void;
}) {
  const initials = (offer.users?.name ?? '?').slice(0, 2).toUpperCase();
  const canAccept = !!myOffer;
  return (
    <div className="rounded-2xl p-5 border flex flex-col sm:flex-row items-start sm:items-center gap-5 transition-all"
      style={{ background: CARD2, borderColor: BORDER }}
      onMouseEnter={e => e.currentTarget.style.background = CARD}
      onMouseLeave={e => e.currentTarget.style.background = CARD2}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        {offer.users?.avatar_url ? (
          <img src={offer.users.avatar_url} alt={offer.users?.name || 'Unknown User'}
            className="w-12 h-12 rounded-full object-cover shrink-0 border-2"
            style={{ borderColor: BORDER }} />
        ) : (
          <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 border-2 font-bold"
            style={{ background: CARD, borderColor: BORDER, color: SAGE }}>
            {initials}
          </div>
        )}
        <div className="min-w-0">
          <p className="font-semibold mb-2" style={{ color: TEXT }}>{offer.users?.name || 'Unknown User'}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs px-3 py-1 rounded-full border shadow-sm"
              style={{ background: CARD, borderColor: BORDER, color: TEXT }}>
              Offers: {offer.offering_skill?.name}
            </span>
            <RefreshCw className="w-3 h-3 shrink-0" style={{ color: MUTED }} />
            <span className="text-xs px-3 py-1 rounded-full border shadow-sm"
              style={{ background: CARD, borderColor: BORDER, color: MUTED }}>
              Wants: {offer.wanting_skill?.name}
            </span>
          </div>
        </div>
      </div>
      {canAccept ? (
        <button
          onClick={() => onAccept(offer)}
          disabled={!!isAccepting}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold border transition-all disabled:opacity-50 shrink-0"
          style={{ background: 'transparent', borderColor: CORAL, color: CORAL }}
          onMouseEnter={e => e.currentTarget.style.background = '#FF5A3610'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
          {isAccepting === offer.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
          Accept Swap
        </button>
      ) : (
        <span className="text-xs italic shrink-0 px-4 py-2 rounded-full" style={{ background: CARD, color: SAGE }}>Post an offer to connect</span>
      )}
    </div>
  );
}
