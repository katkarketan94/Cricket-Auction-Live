import { useAuth } from "@/hooks/use-auth";
import { useAuctionSocket } from "@/hooks/use-websocket";
import { useTeams, usePlayers } from "@/hooks/use-auction-data";
import { ShinyButton } from "@/components/ui/shiny-button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLocation } from "wouter";
import { useState, useEffect } from "react";
import { LogOut, HandCoins, AlertTriangle, Plus, Minus, Users, Trophy, Shield, Zap, Ban } from "lucide-react";
import { LiveTimer } from "@/components/live-timer";

const BID_INCREMENT = 5000;

export default function CaptainDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { auctionState, sendBid, sendAdminAction, isConnected, lastSoldEvent } = useAuctionSocket();
  const { data: teams } = useTeams();
  const { data: players } = usePlayers();
  const [bidAmount, setBidAmount] = useState(BID_INCREMENT);

  if (!user || user.role !== 'captain') {
    setLocation("/login");
    return null;
  }

  const myTeam = teams?.find(t => t.id === user.id);
  const activePlayer = auctionState?.activePlayer;
  const isMyBid = auctionState?.currentBidderId === user.id;
  const currentBid = auctionState?.currentBid || 0;
  const purse = myTeam?.purse || 0;
  
  // Get players bought by this captain (use soldToUserId - the correct field name from API)
  const myPlayers = players?.filter(p => p.soldToUserId === user.id) || [];
  
  // Check if captain just won a bid
  const justWon = lastSoldEvent && lastSoldEvent.winnerId === user.id;

  const minBid = activePlayer 
    ? Math.max(activePlayer.basePrice, currentBid + BID_INCREMENT) 
    : BID_INCREMENT;
  const maxBid = purse;

  useEffect(() => {
    if (activePlayer) {
      setBidAmount(Math.max(minBid, BID_INCREMENT));
    }
  }, [activePlayer?.id, currentBid]);

  const snapToIncrement = (value: number) => {
    const snapped = Math.round(value / BID_INCREMENT) * BID_INCREMENT;
    return Math.max(minBid, Math.min(snapped, maxBid));
  };

  const handleIncrement = () => {
    setBidAmount(prev => Math.min(prev + BID_INCREMENT, maxBid));
  };

  const handleDecrement = () => {
    setBidAmount(prev => Math.max(prev - BID_INCREMENT, minBid));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value.replace(/[^\d]/g, '')) || 0;
    setBidAmount(value);
  };

  const handleInputBlur = () => {
    setBidAmount(snapToIncrement(bidAmount));
  };

  const canAfford = bidAmount <= purse;
  const isValidBid = bidAmount >= minBid && bidAmount <= maxBid;
  const isBlocked = auctionState?.blockedCaptainId === user.id;
  const canBid = isConnected && activePlayer && !isMyBid && !auctionState?.isPaused && canAfford && isValidBid && !isBlocked;

  const handleBid = () => {
    if (canBid && user) {
      sendBid(bidAmount, user.id);
    }
  };

  const formatCurrency = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
    return `₹${amount.toLocaleString()}`;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-foreground flex flex-col relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-accent/5 rounded-full blur-[100px] pointer-events-none" />

      <header className="h-16 border-b border-white/10 flex items-center justify-between px-4 bg-secondary/30 backdrop-blur-md sticky top-0 z-50">
        <div className="font-display text-xl font-bold tracking-wider text-white">CAPTAIN'S DASHBOARD</div>
        <ShinyButton variant="ghost" size="sm" onClick={() => logout()} data-testid="button-logout">
          <LogOut className="w-4 h-4" />
        </ShinyButton>
      </header>

      <main className="flex-1 p-4 pb-56 md:pb-4 max-w-lg mx-auto w-full flex flex-col gap-6">
        
        {!isConnected && (
          <div className="bg-red-500/20 border border-red-500/50 p-3 rounded-lg flex items-center justify-center gap-2 text-red-200 text-sm font-bold animate-pulse">
            <AlertTriangle className="w-4 h-4" /> DISCONNECTED - RECONNECTING...
          </div>
        )}

        {/* Victory Banner - shows when captain wins a bid */}
        {justWon && lastSoldEvent && (
          <Card className="bg-gradient-to-r from-emerald-600 to-emerald-500 border-emerald-400 p-4 shadow-xl animate-pulse" data-testid="card-victory">
            <div className="flex items-center gap-3">
              <Trophy className="w-8 h-8 text-yellow-300" />
              <div className="flex-1">
                <div className="text-lg font-display font-bold text-white">YOU WON!</div>
                <div className="text-sm text-emerald-100">
                  {lastSoldEvent.player.name} for {formatCurrency(lastSoldEvent.price)}
                </div>
              </div>
            </div>
          </Card>
        )}

        <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-white/10 p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <HandCoins className="w-24 h-24" />
          </div>
          <div className="relative z-10">
            <h2 className="text-sm font-tech uppercase text-muted-foreground tracking-widest mb-1">Your Purse</h2>
            <div className="text-4xl font-display font-bold text-accent gold-gradient-text" data-testid="text-purse">
              {formatCurrency(purse)}
            </div>
            <div className="mt-2 text-xs text-white/50 uppercase font-tech" data-testid="text-team-name">
              Team: {myTeam?.teamName}
            </div>
          </div>
        </Card>

        {/* My Squad Section */}
        <Card className="bg-slate-900/50 border-white/10 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-primary" />
            <h3 className="font-display text-sm uppercase tracking-wider text-white">My Squad ({myPlayers.length})</h3>
          </div>
          {myPlayers.length > 0 ? (
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {myPlayers.map((player) => (
                <div 
                  key={player.id} 
                  className="flex items-center justify-between bg-white/5 rounded-lg px-3 py-2 border border-white/5"
                  data-testid={`card-player-${player.id}`}
                >
                  <span className="text-sm font-display text-white" data-testid={`text-player-name-${player.id}`}>
                    {player.name}
                  </span>
                  <span className="text-sm font-display text-emerald-400" data-testid={`text-player-price-${player.id}`}>
                    {formatCurrency(player.soldPrice || 0)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-muted-foreground text-sm py-4 bg-white/5 rounded border border-white/5 border-dashed">
              No players acquired yet
            </div>
          )}
        </Card>

        {/* Powers Section */}
        <Card className="bg-slate-900/50 border-white/10 p-4">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-amber-400" />
            <h3 className="font-display text-sm uppercase tracking-wider text-white">Powers</h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {/* STOP Power */}
            <ShinyButton
              variant="outline"
              size="sm"
              className={`${myTeam?.stopUsed ? 'opacity-50' : 'border-red-500/50 text-red-400'}`}
              disabled={!activePlayer || myTeam?.stopUsed || auctionState?.isPaused}
              onClick={() => {
                const otherCaptains = teams?.filter(t => t.role === 'captain' && t.id !== user.id);
                if (otherCaptains && otherCaptains.length > 0) {
                  const target = otherCaptains[0];
                  sendAdminAction('STOP_CAPTAIN', { blockerId: user.id, targetCaptainId: target.id });
                }
              }}
              data-testid="button-stop-power"
            >
              <Ban className="w-4 h-4 mr-1" />
              STOP {myTeam?.stopUsed ? '(Used)' : ''}
            </ShinyButton>

            {/* STEAL Power - only after 10 players */}
            <ShinyButton
              variant="outline"
              size="sm"
              className={`${myTeam?.stealUsed || (auctionState?.playersSoldCount || 0) < 10 ? 'opacity-50' : 'border-purple-500/50 text-purple-400'}`}
              disabled={myTeam?.stealUsed || (auctionState?.playersSoldCount || 0) < 10}
              data-testid="button-steal-power"
            >
              <Shield className="w-4 h-4 mr-1" />
              STEAL {myTeam?.stealUsed ? '(Used)' : (auctionState?.playersSoldCount || 0) < 10 ? `(${10 - (auctionState?.playersSoldCount || 0)} more)` : ''}
            </ShinyButton>
          </div>
          
          {/* Show if blocked */}
          {auctionState?.blockedCaptainId === user.id && (
            <div className="mt-2 bg-red-500/20 border border-red-500/50 rounded-lg p-2 text-center">
              <span className="text-red-400 text-xs font-bold uppercase">You are BLOCKED from bidding on this player!</span>
            </div>
          )}
          
          {/* Show special powers from shockers */}
          <div className="mt-2 flex flex-wrap gap-1">
            {myTeam?.hasFakeBid && !myTeam?.fakeBidUsed && (
              <span className="bg-amber-500/20 text-amber-400 text-[10px] px-2 py-0.5 rounded-full uppercase font-bold">Fake Bid</span>
            )}
            {myTeam?.hasSealedBid && !myTeam?.sealedBidUsed && (
              <span className="bg-blue-500/20 text-blue-400 text-[10px] px-2 py-0.5 rounded-full uppercase font-bold">Sealed Bid</span>
            )}
            {myTeam?.hasDiscount && (
              <span className="bg-green-500/20 text-green-400 text-[10px] px-2 py-0.5 rounded-full uppercase font-bold">-₹20K Discount</span>
            )}
            {(myTeam?.salarySneezeRounds || 0) > 0 && (
              <span className="bg-orange-500/20 text-orange-400 text-[10px] px-2 py-0.5 rounded-full uppercase font-bold">Salary Sneeze ({myTeam?.salarySneezeRounds})</span>
            )}
          </div>
        </Card>

        <div className="flex-1 flex flex-col justify-center gap-6">
          {activePlayer ? (
            <div className="text-center space-y-4">
              <div className="w-32 h-32 mx-auto rounded-full overflow-hidden border-4 border-white/10 bg-black shadow-2xl relative">
                 {activePlayer.imageUrl ? (
                   <img src={activePlayer.imageUrl} className="w-full h-full object-cover" alt={activePlayer.name} />
                 ) : (
                   <div className="w-full h-full flex items-center justify-center text-4xl font-display bg-slate-800">{activePlayer.name.charAt(0)}</div>
                 )}
                 {auctionState?.isPaused && (
                   <div className="absolute inset-0 bg-black/60 flex items-center justify-center font-bold text-red-500 tracking-widest uppercase text-xs">Paused</div>
                 )}
              </div>
              
              <div>
                <h3 className="text-3xl font-display font-bold text-white uppercase tracking-wide" data-testid="text-player-name">{activePlayer.name}</h3>
                <p className="text-primary font-tech uppercase tracking-widest text-sm" data-testid="text-player-category">{activePlayer.category}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                  <div className="text-[10px] text-muted-foreground uppercase">Current Bid</div>
                  <div className="text-2xl font-display font-bold text-white" data-testid="text-current-bid">{formatCurrency(currentBid)}</div>
                </div>
                <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                  <LiveTimer seconds={auctionState?.timer || 0} />
                </div>
              </div>

              <div className="bg-white/5 p-3 rounded-lg border border-white/5 text-left">
                <div className="text-[10px] text-muted-foreground uppercase mb-1">Base Price</div>
                <div className="text-lg font-display font-bold text-primary" data-testid="text-base-price">{formatCurrency(activePlayer.basePrice)}</div>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-12 bg-white/5 rounded-xl border border-white/5 border-dashed">
              Waiting for next player...
            </div>
          )}
        </div>

        <div className="fixed bottom-0 left-0 w-full p-4 bg-slate-950/95 backdrop-blur-md border-t border-white/10 md:relative md:bg-transparent md:border-0 md:p-0 space-y-4">
          
          {activePlayer && (
            <div className="space-y-3">
              <div className="text-xs text-muted-foreground uppercase text-center font-tech tracking-widest">
                Your Bid Amount
              </div>
              
              <div className="flex items-center gap-2">
                <ShinyButton 
                  size="icon" 
                  variant="outline"
                  onClick={handleDecrement}
                  disabled={bidAmount <= minBid || !activePlayer || auctionState?.isPaused}
                  data-testid="button-decrement"
                >
                  <Minus className="w-5 h-5" />
                </ShinyButton>
                
                <div className="flex-1 relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">₹</span>
                  <Input
                    type="text"
                    value={bidAmount.toLocaleString()}
                    onChange={handleInputChange}
                    onBlur={handleInputBlur}
                    className="text-center text-2xl font-display font-bold pl-8 pr-4 h-14 bg-slate-900 border-white/20"
                    disabled={!activePlayer || auctionState?.isPaused}
                    data-testid="input-bid-amount"
                  />
                </div>
                
                <ShinyButton 
                  size="icon" 
                  variant="outline"
                  onClick={handleIncrement}
                  disabled={bidAmount >= maxBid || !activePlayer || auctionState?.isPaused}
                  data-testid="button-increment"
                >
                  <Plus className="w-5 h-5" />
                </ShinyButton>
              </div>
              
              <div className="text-[10px] text-muted-foreground text-center">
                Min: {formatCurrency(minBid)} | Increment: ₹{BID_INCREMENT.toLocaleString()}
              </div>
            </div>
          )}

          <ShinyButton 
            className="w-full h-16 text-2xl font-display tracking-widest shadow-2xl" 
            variant={isMyBid ? "secondary" : "default"}
            disabled={!canBid}
            onClick={handleBid}
            data-testid="button-raise-bid"
          >
            {isMyBid ? (
              <span className="text-emerald-400">YOU LEAD {formatCurrency(currentBid)}</span>
            ) : !activePlayer ? (
              <span>WAITING...</span>
            ) : isBlocked ? (
              <span className="text-red-400">BLOCKED!</span>
            ) : !canAfford || !isValidBid ? (
              <span className="text-red-400">INVALID BID</span>
            ) : auctionState?.isPaused ? (
              <span className="text-amber-400">AUCTION PAUSED</span>
            ) : (
              <span>RAISE BID {formatCurrency(bidAmount)}</span>
            )}
          </ShinyButton>
          
          {activePlayer && !canAfford && (
            <p className="text-center text-xs text-red-500 font-bold uppercase">Bid exceeds purse balance</p>
          )}
          {activePlayer && bidAmount < minBid && (
            <p className="text-center text-xs text-red-500 font-bold uppercase">Bid must be at least {formatCurrency(minBid)}</p>
          )}
        </div>

      </main>
    </div>
  );
}
