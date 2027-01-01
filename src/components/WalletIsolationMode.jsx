import React, { useState, useEffect } from 'react';
import { txLabel, txSubline, txBadge } from '@/lib/walletTx';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Minimize2, Wallet, CreditCard, History,
  Settings, Copy, ArrowUpRight, ArrowDownLeft,
  Diamond, Power
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWallet } from '@/contexts/WalletContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useNavigate, useLocation } from 'react-router-dom';
import api from "@/api/homieshub";
import WalletConnectModal from '@/components/WalletConnectModal';
import PayoutConnect from '@/components/CreatorStudio/PayoutConnect';

const TabButton = ({ active, icon: Icon, label, onClick }) => (
  <button
    onClick={onClick}
    className={cn(
      "flex items-center gap-2 px-4 py-3 rounded-lg transition-all duration-300 w-full md:w-auto",
      active
        ? "bg-primary/20 text-primary border border-primary/30 shadow-[0_0_15px_rgba(210,176,105,0.2)]"
        : "text-muted-foreground hover:bg-white/5 hover:text-white"
    )}
  >
    <Icon className="h-4 w-4" />
    <span className="font-medium text-sm">{label}</span>
  </button>
);

// ── Settings Tab — standalone component to prevent remount-on-parent-rerender ──
const SettingsTab = () => {
  const { connectedWallet, disconnectWallet } = useWallet();
  const { toast } = useToast();
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="bg-zinc-900 border-primary/30">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Wallet className="w-5 h-5 text-primary" />
            Wallet Connection
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {connectedWallet ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-black/40 rounded-lg border border-green-500/30">
                <div className="flex items-center gap-3">
                  <div className="h-3 w-3 rounded-full bg-green-500 shadow-[0_0_10px_#22c55e]" />
                  <div>
                    <span className="text-green-400 font-medium block">Connected via {connectedWallet.type}</span>
                    <span className="text-xs text-white/50 font-mono">{connectedWallet.address.slice(0, 10)}...{connectedWallet.address.slice(-6)}</span>
                  </div>
                </div>
                <Button variant="ghost" size="icon" onClick={() => {
                  navigator.clipboard.writeText(connectedWallet.address);
                  toast({ title: "Copied!", description: "Wallet address copied." });
                }}>
                  <Copy className="h-4 w-4 text-muted-foreground" />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" className="border-white/10 hover:bg-white/5 text-white" onClick={() => setWalletModalOpen(true)}>
                  Switch Wallet
                </Button>
                <Button variant="destructive" className="bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20" onClick={disconnectWallet}>
                  Disconnect
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Connect your Algorand wallet to place and sign wagers.</p>
              <Button
                className="w-full bg-primary text-black hover:bg-primary/90 font-bold h-12"
                onClick={() => setWalletModalOpen(true)}
              >
                <Wallet className="h-4 w-4 mr-2" />
                Connect Algorand Wallet
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <WalletConnectModal isOpen={walletModalOpen} onOpenChange={setWalletModalOpen} />
    </div>
  );
};


const WalletIsolationMode = ({ activeTab: initialTab }) => {
  const {
    walletMode,
    exitWalletMode,
    minimizeWalletMode,
    connectedWallet,
  } = useWallet();

  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [walletPoints, setWalletPoints] = useState(0);
  const [loadingWallet, setLoadingWallet] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [txItems, setTxItems] = useState([]);
const [loadingTx, setLoadingTx] = useState(false);

  // Map routes to tabs
  const getTabFromPath = () => {
    const path = location.pathname;
    if (path.includes('/purchase')) return 'purchase';
    if (path.includes('/earnings')) return 'earnings';
    if (path.includes('/transactions')) return 'transactions';
    if (path.includes('/settings')) return 'settings';
    return 'overview';
  };

  const activeTab = getTabFromPath();

  const setActiveTab = (tab) => {
    if (tab === 'overview') navigate('/wallet');
    else navigate(`/wallet/${tab}`);
  };

  const loadWallet = async () => {
    setLoadingWallet(true);
    try {
      const resp = await api.get("/wallet/me");
      setWalletPoints(resp?.data?.result?.walletPoints ?? 0);
    } catch (e) {
      console.error("Failed to load wallet:", e);
      setWalletPoints(0);
    } finally {
      setLoadingWallet(false);
    }
  };

  // Refresh wallet whenever wallet mode page changes (including Stripe redirect back)
  useEffect(() => {
    if (!walletMode.active) return;
    loadWallet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletMode.active, location.pathname, location.search]);

  // Back from Stripe Checkout (?points=success|cancel): the webhook credits
  // the points a moment later, so show the history and refresh a few times.
  useEffect(() => {
    const result = new URLSearchParams(location.search).get('points');
    if (!walletMode.active || !result) return undefined;
    navigate('/wallet/transactions', { replace: true });
    if (result !== 'success') {
      toast({ title: "Checkout canceled", description: "Nothing was charged." });
      return undefined;
    }
    toast({ title: "Payment received", description: "Your points are being added — a receipt is on its way to your email." });
    let n = 0;
    const t = setInterval(() => { loadWallet(); loadTransactions(); if (++n >= 5) clearInterval(t); }, 1500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletMode.active, location.search]);

  // Stripe payout setup returns to /wallet?payout_success=1 (or payout_refresh).
  // PayoutConnect reads those, so hand the visitor to the earnings tab.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (!walletMode.active || activeTab === 'earnings') return;
    if (params.get('payout_success') || params.get('payout_refresh')) {
      navigate(`/wallet/earnings${location.search}`, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletMode.active, location.search]);

  const copyAddress = () => {
    if (connectedWallet?.address) {
      navigator.clipboard.writeText(connectedWallet.address);
      toast({ title: "Copied!", description: "Wallet address copied to clipboard." });
    }
  };

  const loadTransactions = async () => {
  setLoadingTx(true);
  try {
    const resp = await api.get("/wallet/transactions?limit=50&page=1");
    setTxItems(resp?.data?.result?.items || []);
  } catch (e) {
    console.error("Failed to load transactions:", e);
    setTxItems([]);
  } finally {
    setLoadingTx(false);
  }
};


  useEffect(() => {
  if (!walletMode.active) return;
  if (activeTab === "transactions") loadTransactions();
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [walletMode.active, activeTab]);

  const startCheckout = async (packKey) => {
    if (!user) {
      toast({ title: "Login required", description: "Please login to buy points.", variant: "destructive" });
      return;
    }
    setCheckoutLoading(true);
    try {
      const resp = await api.post("/wallet/credits/checkout", { pack: packKey });
      const url = resp?.data?.result?.url;
      if (!url) throw new Error("Missing checkout URL");
      window.location.href = url;
    } catch (e) {
      console.error("Checkout error:", e);
      toast({
        title: "Checkout failed",
        description: e?.response?.data?.message || e?.message || "Please try again",
        variant: "destructive",
      });
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (!walletMode.active) return null;

  // --- TAB CONTENT COMPONENTS ---

  const OverviewTab = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <Card className="bg-zinc-900/50 border-primary/20 shadow-glow-gold-sm">
        <CardHeader>
          <CardTitle className="text-muted-foreground text-sm font-medium">Total Balance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-2">
            <h2 className="text-5xl font-bold text-primary tracking-tight">
              {Number(walletPoints || 0).toLocaleString()}
            </h2>
            <span className="text-xl text-white/60 mb-1">Pts</span>
          </div>

          {connectedWallet ? (
            <div className="mt-6 p-3 bg-black/40 rounded-lg border border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-white flex items-center justify-center overflow-hidden">
                  <Wallet className="h-5 w-5 text-black" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs text-muted-foreground">{connectedWallet.type}</span>
                  <span className="text-sm font-mono text-white truncate max-w-[180px] md:max-w-[260px]">
                    {connectedWallet.address.slice(0, 8)}...{connectedWallet.address.slice(-6)}
                  </span>
                </div>
              </div>
              <Button size="icon" variant="ghost" className="text-primary hover:text-white hover:bg-white/10" onClick={copyAddress}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="mt-6 p-4 bg-red-500/10 rounded-lg border border-red-500/20 text-center">
              <p className="text-red-400 text-sm font-medium">No Wallet Connected</p>
              <Button variant="link" className="text-primary text-xs mt-1 h-auto p-0" onClick={() => setActiveTab('settings')}>
                Connect in Settings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="bg-zinc-900/50 border-white/10">
        <CardContent className="pt-6 h-full flex flex-col justify-center gap-3">
          <Button className="w-full h-12 bg-primary text-black hover:bg-primary/90 font-bold" onClick={() => setActiveTab('purchase')}>
            <Diamond className="h-4 w-4 mr-2" /> Buy points
          </Button>
          <Button variant="outline" className="w-full h-12 border-white/10 hover:bg-white/5 text-white" onClick={() => setActiveTab('transactions')}>
            <History className="h-4 w-4 mr-2" /> View transactions
          </Button>
          <Button variant="outline" className="w-full h-12 border-white/10 hover:bg-white/5 text-white" onClick={() => setActiveTab('earnings')}>
            <CreditCard className="h-4 w-4 mr-2" /> Creator earnings
          </Button>
        </CardContent>
      </Card>
    </div>
  );

  const PurchaseTab = () => (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {[
        { points: 100, price: 0.99, pack: "small" },
        { points: 550, price: 4.99, recommended: true, pack: "medium" },
        { points: 1200, price: 9.99, pack: "large" },
        { points: 6500, price: 49.99, pack: "xlarge" }
      ].map((pkg) => (
        <div
          key={pkg.points}
          className={cn(
            "relative group p-6 rounded-xl border transition-all duration-300 cursor-pointer flex flex-col items-center justify-center gap-4 bg-zinc-900",
            pkg.recommended
              ? "border-primary shadow-[0_0_20px_rgba(210,176,105,0.15)] bg-gradient-to-b from-zinc-900 to-zinc-900/80"
              : "border-white/10 hover:border-white/30 hover:bg-zinc-800"
          )}
          onClick={() => {
            if (checkoutLoading) return;
            startCheckout(pkg.pack);
          }}
        >
          {pkg.recommended && <span className="absolute -top-3 px-3 py-0.5 bg-primary text-black text-[10px] font-bold rounded-full tracking-wider uppercase">Best Value</span>}
          <div className="p-3 rounded-full bg-black/50 border border-white/10 group-hover:scale-110 transition-transform">
            <Diamond className={cn("h-6 w-6", pkg.recommended ? "text-primary" : "text-white")} />
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-white">{pkg.points.toLocaleString()}</div>
            <div className="text-sm text-muted-foreground">Points</div>
          </div>
          <Button
            disabled={checkoutLoading}
            className={cn(
              "w-full mt-2 font-bold",
              pkg.recommended ? "bg-primary text-black hover:bg-primary/90" : "bg-white/10 text-white hover:bg-white/20"
            )}
          >
            {checkoutLoading ? "Redirecting..." : `$${pkg.price}`}
          </Button>
        </div>
      ))}
    </div>
  );

  const TransactionsTab = () => (
    <div className="max-w-3xl mx-auto space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {loadingTx ? (
  <div className="text-muted-foreground p-4">Loading transactions…</div>
) : txItems.length === 0 ? (
  <div className="text-muted-foreground p-4">No transactions yet.</div>
) : (
  txItems.map((t) => {
    const amount = Number(t.pointsChange || 0);
    const isIn = amount > 0;

    const desc = txLabel(t);
    const sub = txSubline(t);
    const badge = txBadge(t);

    const dateText = t.createdAt
      ? new Date(t.createdAt).toLocaleString()
      : "";

    return (
      <div
        key={t._id}
        className="flex items-center justify-between p-4 rounded-lg bg-zinc-900 border border-white/5 hover:border-primary/20 transition-colors"
      >
        <div className="flex items-center gap-4">
          <div
            className={cn(
              "h-10 w-10 rounded-full flex items-center justify-center",
              amount === 0 ? "bg-amber-500/10 text-amber-400" : isIn ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
            )}
          >
            {isIn ? <ArrowDownLeft className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
          </div>
          <div>
            <div className="text-white font-medium">{desc}</div>
            <div className="text-xs text-muted-foreground">{dateText}{sub ? ` · ${sub}` : ""}</div>
          </div>
        </div>

        <div className={cn("font-bold text-lg", amount === 0 ? "text-muted-foreground text-sm" : isIn ? "text-green-400" : "text-white")}>
          {amount === 0 ? (badge || "—") : `${isIn ? "+" : "-"}${Math.abs(amount).toLocaleString()}`}
        </div>
      </div>
    );
  })
)}

    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black text-white flex flex-col font-sans overflow-hidden">
      {/* Header */}
      <div className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-zinc-950/50 backdrop-blur-md">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={exitWalletMode} className="gap-2 text-muted-foreground hover:text-white group">
            <div className="bg-red-500/10 p-1 rounded-full group-hover:bg-red-500/20 transition-colors">
              <Power className="h-4 w-4 text-red-500" />
            </div>
            <span className="font-bold">EXIT MODE</span>
          </Button>
          <div className="h-6 w-[1px] bg-white/10" />
          <h1 className="text-lg font-bold text-primary tracking-wide uppercase flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            Wallet Mode
          </h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden md:flex flex-col items-end mr-4">
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Balance</span>
            <span className="font-mono font-bold text-primary">{Number(walletPoints || 0).toLocaleString()}</span>
          </div>
          <Button variant="outline" size="icon" aria-label="Minimize wallet" onClick={minimizeWalletMode} className="border-white/10 hover:bg-white/10 text-white">
            <Minimize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Layout */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Nav */}
        <div className="w-full md:w-64 bg-zinc-950 border-b md:border-b-0 md:border-r border-white/10 shrink-0">
          <ScrollArea className="h-full">
            <div className="p-4 flex md:flex-col gap-2 overflow-x-auto md:overflow-visible">
              <TabButton active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} icon={Wallet} label="Overview" />
              <TabButton active={activeTab === 'purchase'} onClick={() => setActiveTab('purchase')} icon={Diamond} label="Purchase Points" />
              <TabButton active={activeTab === 'earnings'} onClick={() => setActiveTab('earnings')} icon={CreditCard} label="Creator Earnings" />
              <TabButton active={activeTab === 'transactions'} onClick={() => setActiveTab('transactions')} icon={History} label="Transactions" />
              <div className="hidden md:block h-[1px] bg-white/10 my-2" />
              <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={Settings} label="Settings" />
            </div>
          </ScrollArea>
        </div>

        {/* Content */}
        <main className="flex-1 bg-black p-4 md:p-8 overflow-y-auto relative">
          <div className="max-w-5xl mx-auto">
            <div className="mb-6">
              <h2 className="text-3xl font-bold text-white mb-1 capitalize">{activeTab.replace('-', ' ')}</h2>
              <p className="text-muted-foreground">Manage your digital assets securely.</p>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === 'overview' && <OverviewTab />}
                {activeTab === 'purchase' && <PurchaseTab />}
                {activeTab === 'earnings' && <div className="max-w-3xl mx-auto"><PayoutConnect /></div>}
                {activeTab === 'transactions' && <TransactionsTab />}
                {activeTab === 'settings' && <SettingsTab />}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Decorative glows */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[100px] pointer-events-none" />
        </main>
      </div>
    </div>
  );
};

export default WalletIsolationMode;
