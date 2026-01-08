import { useAuth } from "@/hooks/use-auth";
import { useAuctionSocket } from "@/hooks/use-websocket";
import { useTeams } from "@/hooks/use-auction-data";
import { ShinyButton } from "@/components/ui/shiny-button";
import { Card } from "@/components/ui/card";
import { useLocation } from "wouter";
import { LogOut, HandCoins, AlertTriangle } from "lucide-react";
import { LiveTimer } from "@/components/live-timer";

export default function CaptainDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { auctionState, sendBid, isConnected } = useAuctionSocket();
  const { data: teams } = useTeams();

  if (!user || user.role !== 'captain') {
    setLocation("/login");
    return null;
  }

  // Current team data
  const myTeam = teams?.find(t => t.id === user.id);
  const activePlayer = auctionState?.activePlayer;
  const isMyBid = auctionState?.currentBidderId === user.id;
  
  // Bid Increment Logic
  const currentBid = auctionState?.currentBid || 0;
  let nextBid = 0;
  
  if (currentBid < 2000000) nextBid = currentBid + 100000;       // < 20L : +1L
  else if (currentBid < 5000000) nextBid = currentBid + 200000;  // < 50L : +2L
  else nextBid = currentBid + 500000;                            // > 50L : +5L

  // First bid logic
  if (activePlayer && currentBid === 0) {
    nextBid = activePlayer.basePrice;
  }

  const canAfford = myTeam ? myTeam.purse >= nextBid : false;
  const canBid = isConnected && activePlayer && !isMyBid && !auctionState?.isPaused && canAfford;

  const handleBid = () => {
    if (canBid && user) {
      sendBid(nextBid, user.id);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-foreground flex flex-col relative overflow-hidden">
      {/* Background Gradients */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent/5 rounded-full blur-[100px] pointer-events-none" />

      {/* Header */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-4 bg-secondary/30 backdrop-blur-md sticky top-0 z-50">
        <div className="font-display text-xl font-bold tracking-wider text-white">CAPTAIN'S DASHBOARD</div>
        <ShinyButton variant="ghost" size="sm" onClick={() => logout()}>
          <LogOut className="w-4 h-4" />
        </ShinyButton>
      </header>

      <main className="flex-1 p-4 pb-24 md:pb-4 max-w-lg mx-auto w-full flex flex-col gap-6">
        
        {/* Connection Status */}
        {!isConnected && (
          <div className="bg-red-500/20 border border-red-500/50 p-3 rounded-lg flex items-center justify-center gap-2 text-red-200 text-sm font-bold animate-pulse">
            <AlertTriangle className="w-4 h-4" /> DISCONNECTED - RECONNECTING...
          </div>
        )}

        {/* Team Purse Card */}
        <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-white/10 p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <HandCoins className="w-24 h-24" />
          </div>
          <div className="relative z-10">
            <h2 className="text-sm font-tech uppercase text-muted-foreground tracking-widest mb-1">Your Purse</h2>
            <div className="text-4xl font-display font-bold text-accent gold-gradient-text">
              ₹ {myTeam?.purse.toLocaleString()}
            </div>
            <div className="mt-2 text-xs text-white/50 uppercase font-tech">
              Team: {myTeam?.teamName}
            </div>
          </div>
        </Card>

        {/* Active Player Info */}
        <div className="flex-1 flex flex-col justify-center gap-6">
          {activePlayer ? (
            <div className="text-center space-y-4">
              <div className="w-32 h-32 mx-auto rounded-full overflow-hidden border-4 border-white/10 bg-black shadow-2xl relative">
                 {activePlayer.imageUrl ? (
                   <img src={activePlayer.imageUrl} className="w-full h-full object-cover" />
                 ) : (
                   <div className="w-full h-full flex items-center justify-center text-4xl font-display bg-slate-800">{activePlayer.name.charAt(0)}</div>
                 )}
                 {auctionState?.isPaused && (
                   <div className="absolute inset-0 bg-black/60 flex items-center justify-center font-bold text-red-500 tracking-widest uppercase text-xs">Paused</div>
                 )}
              </div>
              
              <div>
                <h3 className="text-3xl font-display font-bold text-white uppercase tracking-wide">{activePlayer.name}</h3>
                <p className="text-primary font-tech uppercase tracking-widest text-sm">{activePlayer.category}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                  <div className="text-[10px] text-muted-foreground uppercase">Current Bid</div>
                  <div className="text-2xl font-display font-bold text-white">₹ {(currentBid/100000).toFixed(1)}L</div>
                </div>
                <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                  <LiveTimer seconds={auctionState?.timer || 0} />
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-12 bg-white/5 rounded-xl border border-white/5 border-dashed">
              Waiting for next player...
            </div>
          )}
        </div>

        {/* Big Bid Button - Fixed at bottom on mobile */}
        <div className="fixed bottom-0 left-0 w-full p-4 bg-background/80 backdrop-blur-md border-t border-white/10 md:relative md:bg-transparent md:border-0 md:p-0">
          <ShinyButton 
            className="w-full h-20 text-3xl font-display tracking-widest shadow-2xl" 
            variant={isMyBid ? "secondary" : "default"}
            disabled={!canBid}
            onClick={handleBid}
          >
            {isMyBid ? (
              <span className="text-emerald-400">YOU LEAD ₹ {(currentBid/100000).toFixed(1)}L</span>
            ) : !canAfford ? (
              <span className="text-red-400">NO FUNDS</span>
            ) : (
              <span>BID ₹ {(nextBid/100000).toFixed(1)}L</span>
            )}
          </ShinyButton>
          {!canAfford && activePlayer && (
            <p className="text-center text-xs text-red-500 mt-2 font-bold uppercase">Insufficient Purse Balance</p>
          )}
        </div>

      </main>
    </div>
  );
}
