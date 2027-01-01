
import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, Compass, Users, Clapperboard, PanelLeft, PanelRight, Plus, Radio, Library, ShieldCheck, LayoutDashboard, FolderKanban, Zap, Crown, Menu, Music, ChevronLeft, ChevronRight, Bot, X, Maximize, Swords, DollarSign, Settings, UserPlus, Play, CreditCard, LayoutGrid, ShoppingBag, Store, Wallet, Package, Smartphone, MapPin, MessagesSquare, Shirt, Music2, Mic, Sparkles } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useMedia } from '@/contexts/MediaContext';
import { useFeatures } from '@/contexts/FeatureContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import api from '@/api/homieshub';
import MembershipUpgradeModal from '@/components/MembershipUpgradeModal';
import StoreBadges from '@/components/StoreBadges';
import { useMerchAvailable } from '@/lib/merch';
import { openAskAI } from '@/lib/askAI';
import { prefetchShop, prefetchShopOnIdle } from '@/shop/prefetch';

const GetAppSidebarButton = () => (
  <Popover>
    <PopoverTrigger asChild>
      <Button
        size="icon"
        variant="outline"
        className="w-12 h-12 rounded-full border-primary/30 text-primary hover:bg-primary/10"
        title="Get the App"
      >
        <Smartphone className="h-5 w-5" />
      </Button>
    </PopoverTrigger>
    <PopoverContent side="top" className="w-80">
      <div className="grid gap-3">
        <div className="space-y-1">
          <h4 className="font-medium leading-none text-primary">Get the Homies Hub app</h4>
          <p className="text-sm text-muted-foreground">Now live on the App Store and Google Play.</p>
        </div>
        <StoreBadges surface="sidebar" />
      </div>
    </PopoverContent>
  </Popover>
);

const NavItem = ({ to, icon: Icon, label, isCollapsed, featureKey, onClick, liveDot, highlight, onIntent, activeFor }) => {
  const location = useLocation();
  const { checkAccess } = useFeatures();
  const [toPath, toQuery] = to ? to.split('?') : [to, ''];
  const isActive = (location.pathname === toPath && (!toQuery || location.search.includes(toQuery)))
    || ((to === '/live' || activeFor === '/live') && (location.pathname === '/live' || location.pathname.startsWith('/live-stream')))
    || (to === '/chat' && location.pathname.startsWith('/chat/'))
    || (to === '/spaces' && location.pathname.startsWith('/spaces/'))
    || (to === '/admin/dashboard' && location.pathname.startsWith('/admin'));

  if (featureKey) {
      const { status } = checkAccess(featureKey);
      if (status === 'hidden') return null;
  }

  return (
    <NavLink to={to} aria-label={label} title={isCollapsed ? label : undefined} onClick={onClick} onMouseEnter={onIntent} onFocus={onIntent} onTouchStart={onIntent}>
      <motion.div
        className={cn(
          "flex items-center w-full h-12 px-4 rounded-lg cursor-pointer transition-colors",
          highlight
            ? (isActive ? "bg-[#5865F2] text-white" : "bg-[#5865F2]/15 text-white hover:bg-[#5865F2]/25 ring-1 ring-[#5865F2]/40")
            : isActive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          isCollapsed ? "justify-center" : ""
        )}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
      >
        <div className="relative shrink-0">
          <Icon className={cn("h-6 w-6", highlight ? (isActive ? "text-white" : "text-[#8B95F9]") : isActive ? "text-primary" : liveDot ? "text-red-500" : to === '/memberships' ? "text-yellow-500" : "text-muted-foreground")} />
          {liveDot && (
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
          )}
        </div>
        <AnimatePresence>
          {!isCollapsed && (
            <motion.span
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2 }}
              className={cn("whitespace-nowrap ml-4", highlight ? "font-bold text-white" : cn("font-medium", isActive ? "text-primary" : "text-foreground"))}
            >
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
    </NavLink>
  );
};

const AdminPopupButton = ({ items, isCollapsed, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminActive = location.pathname.startsWith('/admin');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <motion.button
          className={cn(
            "flex items-center w-full h-12 px-4 rounded-lg cursor-pointer transition-colors",
            isAdminActive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
            isCollapsed ? "justify-center" : ""
          )}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <ShieldCheck className={cn("h-6 w-6 shrink-0", isAdminActive ? "text-primary" : "text-muted-foreground")} />
          <AnimatePresence>
            {!isCollapsed && (
              <motion.span
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.2 }}
                className={cn("font-medium whitespace-nowrap ml-4", isAdminActive ? "text-primary" : "text-foreground")}
              >
                Admin
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </PopoverTrigger>
      <PopoverContent side="right" align="end" className="w-52 p-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase px-2 pb-2">Admin Panel</p>
        {items.map(({ to, icon: Icon, label }) => (
          <button
            key={to}
            onClick={() => { navigate(to); onClose?.(); }}
            className={cn(
              "flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
              location.pathname === to || (to === '/admin/dashboard' && location.pathname.startsWith('/admin') && !items.slice(1).some(i => location.pathname === i.to))
                ? "bg-primary/15 text-primary"
                : "text-foreground hover:bg-accent"
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
};

const Sidebar = ({ isMobileOpen, onMobileClose, isCollapsed, setIsCollapsed, onPostClick, toggleImmersiveMode, isMobile }) => {
  const { user, isPremium, triggerLockedFeature } = useAuth();
  const { showWarning, confirmEnterMediaMode, cancelEnterMediaMode, enterMediaMode, hasEnteredMediaMode, isPlaying, currentTrack } = useMedia();
  const isMediaActive = hasEnteredMediaMode && !!currentTrack;
  const { checkAccess } = useFeatures();
  const location = useLocation();
  const isLivestreamPage = location.pathname.startsWith('/live-stream');

  const [hasActiveLive, setHasActiveLive] = useState(false);
  // Where the Live item goes: /live when the owner is live (any platform, incl. the
  // app stream), else the live creator's own page when only a Mux stream is live.
  const [liveLink, setLiveLink] = useState('/live');
  // Merch shows only once the shop is open with products (lib/merch.js).
  const merchOpen = useMerchAvailable();
  // Warm the shop (chunks + catalog) while the browser is idle so opening it is instant.
  useEffect(() => { if (merchOpen) prefetchShopOnIdle(); }, [merchOpen]);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  useEffect(() => {
    // One poller: /live/active every 60 s (paused in hidden tabs, refreshed on
    // return). /livechat/state is only asked when someone is live, and the
    // answer is cached for the same window so it never doubles the traffic.
    let ownerLiveCache = { at: 0, value: true };
    const check = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const { data } = await api.get('/live/active');
        const streams = data?.result?.streams || [];
        setHasActiveLive(streams.length > 0);
        let ownerLive = false;
        if (streams.length > 0) {
          if (Date.now() - ownerLiveCache.at < 55000) {
            ownerLive = ownerLiveCache.value;
          } else {
            try {
              const st = await api.get('/livechat/state');
              ownerLive = !!(st?.data?.result?.state?.live);
            } catch (_) { ownerLive = true; /* unknown: keep the /live default */ }
            ownerLiveCache = { at: Date.now(), value: ownerLive };
          }
        }
        const first = streams[0]?.creator?.username || streams[0]?.username;
        setLiveLink(streams.length > 0 && !ownerLive && first ? `/live-stream/${first}` : '/live');
      } catch (_) {}
    };
    check();
    const interval = setInterval(check, 60000);
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  // Curated, grouped nav — keeps the most-used items in first line of sight and
  // tucks the rest under clear section labels so the sidebar doesn't overwhelm.
  const navGroups = [
    {
      label: null, // primary
      items: [
        { to: '/chat', icon: MessagesSquare, label: 'Homies Chat', highlight: true },
        { to: '/browse', icon: Play, label: 'Browse' },
        { to: '/explore', icon: Compass, label: 'Explore', featureKey: 'explore' },
        { to: liveLink, icon: Radio, label: 'Live', featureKey: 'live_streaming', liveDot: hasActiveLive, activeFor: '/live' },
        { to: '/library', icon: Library, label: 'Library', featureKey: 'library' },
        { to: '/podcast', icon: Mic, label: 'Podcast' },
        { to: '/challenge', icon: Music2, label: 'Sound Challenge' },
        { to: '/react', icon: Clapperboard, label: 'Send Mwosa a video' },
        ...(merchOpen ? [{ to: '/shop', icon: Shirt, label: 'Merch', onIntent: prefetchShop }] : []),
      ],
    },
    {
      label: 'Earn',
      items: [
        { to: '/marketplace', icon: ShoppingBag, label: 'Marketplace' },
        ...(user ? [{ to: '/trips', icon: MapPin, label: 'Trips' }] : []),
        ...(user ? [{ to: '/creator-studio', icon: Clapperboard, label: 'Creator Studio' }] : []),
      ],
    },
    {
      label: 'You',
      items: [
        { to: '/memberships', icon: Crown, label: 'Memberships' },
        ...(user ? [{ to: '/wallet', icon: Wallet, label: 'Wallet' }] : []),
        ...(user ? [{ to: '/purchases', icon: Package, label: 'Purchases' }] : []),
        { to: '/AI', icon: Bot, label: 'AI', featureKey: 'my_ai' },
        { to: '/my-apps', icon: LayoutGrid, label: 'My Apps' },
      ],
    },
  ];
  
  const adminNavItems = [
    { to: '/admin/dashboard',    icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/admin/users',        icon: Users,           label: 'Users' },
    { to: '/admin/content',      icon: FolderKanban,    label: 'Content' },
    { to: '/admin/monetization', icon: DollarSign,      label: 'Monetization' },
    { to: '/admin/payouts',      icon: Wallet,          label: 'Payouts' },
    { to: '/admin/features',     icon: Settings,        label: 'Features' },
    { to: '/admin/invite',       icon: UserPlus,        label: 'Invite Users' },
  ];

  const handleUpgradeClick = () => {
    setShowUpgradeModal(true);
  };

  const createPostAccess = checkAccess('create_post');

  const MediaModeButton = () => (
    <motion.button
        onClick={enterMediaMode}
        className={cn(
          "flex items-center w-full h-12 px-4 rounded-lg cursor-pointer transition-colors hover:bg-accent relative",
          isMediaActive ? "text-red-500" : "text-muted-foreground hover:text-red-500",
          isCollapsed && !isMobile ? "justify-center" : "justify-start"
        )}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
    >
        {/* Pulsing glow when media is minimized and active */}
        {isMediaActive && (
          <motion.span
            className="absolute left-4 w-6 h-6 rounded-full bg-red-500/30"
            animate={{ scale: [1, 1.8, 1], opacity: [0.7, 0, 0.7] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
        <motion.div
          animate={isMediaActive && isPlaying ? { scale: [1, 1.2, 1] } : { scale: 1 }}
          transition={{ duration: 0.8, repeat: isMediaActive && isPlaying ? Infinity : 0, ease: 'easeInOut' }}
          className="relative z-10"
        >
          <Music className="h-6 w-6" />
        </motion.div>
        <AnimatePresence>
          {(!isCollapsed || isMobile) && (
            <motion.span
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: 'auto' }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.2 }}
              className="font-medium whitespace-nowrap ml-4 relative z-10"
            >
              {isMediaActive ? 'Now Playing' : 'Media Mode'}
            </motion.span>
          )}
        </AnimatePresence>
    </motion.button>
  );

  const desktopSidebarContent = (
    <div className="flex flex-col h-full relative bg-background">
        {/* Mobile Close Button */}
        {isMobile && (
            <div className="flex justify-between items-center p-4 border-b">
                 <img src="/logo.png" alt="The Homies Hub" className="h-8 w-auto object-contain" />
                <Button variant="ghost" size="icon" aria-label="Close menu" onClick={onMobileClose}>
                    <X className="h-6 w-6" />
                </Button>
            </div>
        )}

      <nav className="px-2 space-y-1 mt-1 flex-1 overflow-y-auto pb-48 no-scrollbar">
        {navGroups.map((group, gi) => (
          <div key={gi} className="space-y-1">
            {gi > 0 && <div className="my-2 border-t border-border/50 mx-2" />}
            {group.label && (!isCollapsed || isMobile) && (
              <p className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/50">{group.label}</p>
            )}
            {group.items.map(item => (
              <NavItem
                key={item.to}
                {...item}
                isCollapsed={isMobile ? false : isCollapsed}
                onClick={isMobile ? onMobileClose : undefined}
              />
            ))}
            {gi === 0 && (
              <button
                type="button"
                onClick={() => { if (isMobile) onMobileClose(); openAskAI(); }}
                aria-label="Ask AI"
                title={isCollapsed && !isMobile ? 'Ask AI' : undefined}
                className={cn(
                  "flex items-center w-full h-12 px-4 rounded-lg transition-colors text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  isCollapsed && !isMobile ? "justify-center" : "justify-start"
                )}
              >
                <Sparkles className="h-6 w-6 shrink-0 text-primary" />
                {(!isCollapsed || isMobile) && <span className="ml-4 whitespace-nowrap font-medium text-foreground">Ask AI</span>}
              </button>
            )}
            {/* Media Mode lives with the primary watch items */}
            {gi === 0 && <MediaModeButton />}
          </div>
        ))}

        {/* Mobile Specific Bottom Items */}
        {isMobile && (
            <>
                <button
                    onClick={() => { toggleImmersiveMode(); onMobileClose(); }}
                    className="flex items-center w-full h-12 px-4 rounded-lg cursor-pointer transition-colors text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                    <Maximize className="h-6 w-6" />
                    <span className="font-medium whitespace-nowrap ml-4">Immersive Mode</span>
                </button>
                <button
                     onClick={onMobileClose}
                     className="flex items-center w-full h-12 px-4 rounded-lg cursor-pointer transition-colors text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                    <PanelLeft className="h-6 w-6" />
                    <span className="font-medium whitespace-nowrap ml-4">Collapse Sidebar</span>
                </button>
            </>
        )}

        {user && !isPremium && (
            <div className="px-2 mt-2">
                 <Button 
                    onClick={handleUpgradeClick} 
                    className={cn(
                        "w-full gap-2 bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-yellow-600 hover:to-amber-700 border-none text-black shadow-glow-gold-sm", 
                        (isCollapsed && !isMobile) ? "px-0 justify-center" : "justify-start px-4"
                    )}
                    variant="default"
                    size={(isCollapsed && !isMobile) ? "icon" : "default"}
                 >
                    <Crown className="h-4 w-4" />
                    {(!isCollapsed || isMobile) && "Become a Creator"}
                 </Button>
            </div>
        )}

        {user?.isAdmin && (
            <AdminPopupButton
              items={adminNavItems}
              isCollapsed={isCollapsed && !isMobile}
              onClose={isMobile ? onMobileClose : undefined}
            />
        )}
      </nav>
      
      <div className="absolute bottom-0 left-0 right-0 p-2 bg-background border-t z-10 pb-safe">
         <div className="flex flex-col items-center justify-center gap-4 my-4">
            <GetAppSidebarButton />
            {createPostAccess.status !== 'hidden' && (
                <Button 
                    onClick={() => { onPostClick(); if(isMobile) onMobileClose(); }} 
                    size="icon" 
                    className="w-12 h-12 rounded-full bg-primary text-primary-foreground hover:bg-primary/80 shadow-glow-gold"
                    disabled={createPostAccess.status === 'blurred'} 
                    title={createPostAccess.status === 'blurred' ? createPostAccess.message : "Create"}
                >
                    <Plus className="h-6 w-6" />
                </Button>
            )}
        </div>
        
        {/* Only show desktop controls on desktop */}
        {!isMobile && (
            <div className="pt-2">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleImmersiveMode}
                    className={cn(
                        "w-full flex items-center gap-2 text-muted-foreground hover:text-foreground mb-1",
                        isCollapsed ? "justify-center px-0" : "justify-start px-4"
                    )}
                    title="Toggle Immersive Mode"
                >
                    {isCollapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
                    {!isCollapsed && <span className="font-medium">Immersive Mode</span>}
                </Button>
                
                <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-accent-foreground" aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setIsCollapsed(!isCollapsed)}>
                    {isCollapsed ? <PanelRight className="h-6 w-6 mx-auto" /> : <div className="flex items-center"><PanelLeft className="mr-4 h-6 w-6" /><span>Collapse Sidebar</span></div>}
                </Button>
            </div>
        )}
      </div>
    </div>
  );

  if (isLivestreamPage) {
    return null;
  }

  // Mobile specific: Drawer Overlay
  if (isMobile) {
      return (
        <>
          <AnimatePresence>
              {isMobileOpen && (
                  <>
                      {/* Backdrop */}
                      <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="fixed inset-0 bg-black/80 z-[60] backdrop-blur-sm"
                          onClick={onMobileClose}
                      />

                      {/* Drawer */}
                      <motion.div
                          initial={{ x: "-100%" }}
                          animate={{ x: 0 }}
                          exit={{ x: "-100%" }}
                          transition={{ type: "spring", stiffness: 300, damping: 30 }}
                          className="fixed inset-y-0 left-0 w-3/4 max-w-[300px] bg-background z-[70] shadow-xl border-r border-border h-full"
                          drag="x"
                          dragConstraints={{ left: 0, right: 0 }}
                          dragElastic={{ left: 0.2, right: 0 }}
                          onDragEnd={(e, { offset, velocity }) => {
                               if (offset.x < -100 || velocity.x < -100) {
                                   onMobileClose();
                               }
                          }}
                      >
                          {desktopSidebarContent}
                      </motion.div>
                  </>
              )}
          </AnimatePresence>
          <MembershipUpgradeModal open={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />
        </>
      );
  }

  // Desktop Static Sidebar
  return (
    <>
      <Dialog open={showWarning} onOpenChange={cancelEnterMediaMode}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enter Media Mode?</DialogTitle>
            <DialogDescription>
              You are about to enter Media Mode. This will hide standard app content and focus on streaming video and music. You can minimize it to browse later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={cancelEnterMediaMode}>Cancel</Button>
            <Button onClick={confirmEnterMediaMode} className="bg-red-500 hover:bg-red-600 text-white">Enter Media Mode</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <aside className={cn(
        "hidden md:fixed md:top-14 md:left-0 md:h-[calc(100vh-3.5rem)] md:flex md:flex-col md:bg-background md:border-r transition-all duration-300",
        isCollapsed ? "w-20" : "w-64"
      )}>
        {desktopSidebarContent}
      </aside>
      <MembershipUpgradeModal open={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />
    </>
  );
};

export default Sidebar;
