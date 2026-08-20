import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import Auth from './pages/Auth';
import Browse from './pages/Browse';
import ServiceDetail from './pages/ServiceDetail';
import Checkout from './pages/Checkout';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Exchange from './pages/Exchange';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import type { User } from '@supabase/supabase-js';
import { Coins, Menu, X } from 'lucide-react';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [skillCoins, setSkillCoins] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) loadSkillCoins(session.user.id);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        loadSkillCoins(session.user.id);
      } else {
        setSkillCoins(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadSkillCoins = async (userId: string) => {
    const { data } = await supabase
      .from('users')
      .select('skill_coins')
      .eq('id', userId)
      .maybeSingle();
    if (data) setSkillCoins(data.skill_coins ?? 0);
  };

  return (
      <div className="min-h-screen flex flex-col">
        <header className="flex h-16 items-center justify-between border-b px-4 md:px-12 bg-white/90 backdrop-blur-sm sticky top-0 z-40">
          <Link to="/" className="flex items-center gap-2 shrink-0 group">
            <img 
              src="/SSlogo1.png" 
              alt="SkillSwap logo" 
              className="h-8 w-auto object-contain transition-transform group-hover:scale-105" 
            />
            <span className="text-xl font-serif font-bold tracking-tight">SkillSwap</span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-6">
            <Link to="/browse" className="text-sm font-medium hover:text-primary transition-colors">Browse</Link>
            <Link to="/swap" className="text-sm font-medium hover:text-secondary transition-colors">Exchange</Link>
            {user ? (
              <div className="flex items-center gap-4">
                <Link to="/orders" className="text-sm font-medium hover:text-primary transition-colors">My Orders</Link>
                <Link to="/dashboard" className="text-sm font-medium hover:text-primary transition-colors">Dashboard</Link>
                <Link to="/profile" className="text-sm font-medium hover:text-primary transition-colors">Profile</Link>
                {skillCoins !== null && (
                  <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-700 px-3 py-1 rounded-full text-sm font-medium">
                    <Coins className="w-4 h-4" />
                    {skillCoins} SC
                  </div>
                )}
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="text-sm font-medium hover:text-destructive transition-colors"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link to="/auth" className="text-sm font-medium bg-foreground text-background px-4 py-2 rounded-full hover:bg-foreground/90 transition-colors">
                Sign In
              </Link>
            )}
          </nav>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg hover:bg-muted transition-colors"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 top-16 z-30 bg-white/95 backdrop-blur-sm p-6 flex flex-col gap-6 animate-fade-in border-t border-border">
            <Link to="/browse" onClick={() => setMobileMenuOpen(false)} className="text-lg font-medium hover:text-primary transition-colors">Browse</Link>
            <Link to="/swap" onClick={() => setMobileMenuOpen(false)} className="text-lg font-medium hover:text-secondary transition-colors">Exchange</Link>
            {user ? (
              <>
                <Link to="/orders" onClick={() => setMobileMenuOpen(false)} className="text-lg font-medium hover:text-primary transition-colors">My Orders</Link>
                <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="text-lg font-medium hover:text-primary transition-colors">Seller Dashboard</Link>
                <Link to="/profile" onClick={() => setMobileMenuOpen(false)} className="text-lg font-medium hover:text-primary transition-colors">Profile Settings</Link>
                {skillCoins !== null && (
                  <div className="flex items-center gap-2 text-amber-700 font-medium">
                    <Coins className="w-5 h-5" />
                    {skillCoins} SkillCoins
                  </div>
                )}
                <button
                  onClick={() => { supabase.auth.signOut(); setMobileMenuOpen(false); }}
                  className="text-lg font-medium text-destructive hover:text-destructive/80 transition-colors text-left"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link to="/auth" onClick={() => setMobileMenuOpen(false)} className="inline-flex bg-foreground text-background px-6 py-3 rounded-full font-medium hover:bg-primary transition-colors w-fit">
                Sign In
              </Link>
            )}
          </div>
        )}

        <main key={location.pathname} className="flex-1 flex flex-col animate-fade-in" style={{ animationDuration: '0.35s' }}>
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/service/:id" element={<ServiceDetail />} />
            <Route path="/checkout/:id" element={<Checkout />} />
            <Route path="/orders" element={<Orders skillCoinRefresh={() => user && loadSkillCoins(user.id)} />} />
            <Route path="/orders/:id" element={<OrderDetail skillCoinRefresh={() => user && loadSkillCoins(user.id)} />} />
            <Route path="/swap" element={<Exchange />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="*" element={<div className="flex-1 flex items-center justify-center"><div className="text-center"><h1 className="text-5xl font-serif mb-4">404</h1><p className="text-muted-foreground mb-6">This page doesn't exist.</p><Link to="/" className="bg-foreground text-background px-6 py-3 rounded-full hover:bg-primary transition-colors font-medium">Go Home</Link></div></div>} />
          </Routes>
        </main>
      </div>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
