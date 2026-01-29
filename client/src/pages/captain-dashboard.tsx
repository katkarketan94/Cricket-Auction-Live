import { useAuth } from "@/hooks/use-auth";
import { useAuctionSocket } from "@/hooks/use-websocket";
import { useTeams, usePlayers } from "@/hooks/use-auction-data";
import { ShinyButton } from "@/components/ui/shiny-button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import { useState, useEffect } from "react";
import { LogOut, HandCoins, AlertTriangle, Plus, Minus, Users, Trophy, Shield, Zap, Ban, Hourglass } from "lucide-react";
import { LiveTimer } from "@/components/live-timer";

const BASE_BID_INCREMENT = 5000;
const SALARY_SNEEZE_INCREMENT = 15000;

export default function CaptainDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { auctionState, sendBid, sendFakeBid, sendSealedBid, sendRelievePlayer, sendAdminAction, isConnected, lastSoldEvent } = useAuctionSocket();
  const { data: teams } = useTeams();
  const { data: players } = usePlayers();
  const [bidAmount, setBidAmount] = useState(BASE_BID_INCREMENT);
  const [stopTargetId, setStopTargetId] = useState<number | null>(null);
  const [stealPlayerId, setStealPlayerId] = useState<number | null>(null);
  const [sealedBidAmount, setSealedBidAmount] = useState<number>(0);
  const [showSealedBidInput, setShowSealedBidInput] = useState(false);
  const [relievePlayerId, setRelievePlayerId] = useState<number | null>(null);

  if (!user || user.role !== 'captain') {
    setLocation("/login");
    return null;
  }

  const myTeam = teams?.find(t => t.id === user.id);
  const activePlayer = auctionState?.activePlayer;
  const isMyBid = auctionState?.currentBidderId === user.id;
  const currentBid = auctionState?.currentBid || 0;
  const purse = myTeam?.purse || 0;
  
  const myPlayers = (players?.filter(p => p.soldToUserId === user.id) || [])
    .sort((a, b) => {
      // VCs (soldPrice null) come first
      if (a.soldPrice === null && b.soldPrice !== null) return -1;
      if (a.soldPrice !== null && b.soldPrice === null) return 1;
      return 0;
    });
  const justWon = lastSoldEvent && lastSoldEvent.winnerId === user.id;

  // SALARY SNEEZE: Affected captain must bid 3x increment (min 15000)
  const isSalarySneezed = auctionState?.salarySneezeCaptainId === user.id && (auctionState?.salarySneezeRoundsLeft || 0) > 0;
  const BID_INCREMENT = isSalarySneezed ? SALARY_SNEEZE_INCREMENT : BASE_BID_INCREMENT;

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
    return `₹${amount.toLocaleString('en-IN')}`;
  };

  // Check if relief is pending for this captain
  const isReliefPending = auctionState?.reliefPendingCaptainId === user?.id;
  // Exclude VCs and the shocker player from relievable list (can't relieve VCs or the player you just won)
  const relievablePlayers = myPlayers.filter(p => 
    p.status === 'sold' && p.soldPrice !== null && p.id !== auctionState?.reliefExcludePlayerId
  );

  return (
    <div className="h-screen bg-slate-950 text-foreground flex flex-col overflow-hidden">
      {/* RELIEF PLAYER MODAL - Blocking overlay when captain must relieve */}
      {isReliefPending && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" data-testid="modal-relieve-player">
          <Card className="bg-gradient-to-br from-purple-900/90 to-slate-900 border-purple-500/50 p-6 max-w-md w-full">
            <div className="text-center mb-4">
              <div className="text-3xl mb-2">⚠️</div>
              <h2 className="text-xl font-display font-bold text-purple-300 uppercase tracking-wider mb-2">
                RELIEVE A PLAYER!
              </h2>
              <p className="text-base text-muted-foreground">
                You must immediately release one player from your team. 
                <span className="text-red-400 font-bold"> No refund will be given.</span>
              </p>
            </div>
            
            <div className="space-y-2 mb-4">
              <label className="text-sm uppercase text-muted-foreground font-bold">Select Player to Relieve:</label>
              <Select 
                value={relievePlayerId?.toString() || ""} 
                onValueChange={(val) => setRelievePlayerId(Number(val))}
              >
                <SelectTrigger className="w-full bg-black/30 border-purple-500/30 text-base" data-testid="select-relieve-player">
                  <SelectValue placeholder="Choose a player..." />
                </SelectTrigger>
                <SelectContent>
                  {relievablePlayers.map(player => (
                    <SelectItem key={player.id} value={player.id.toString()}>
                      {player.name} - {formatCurrency(player.soldPrice || 0)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <ShinyButton
              variant="destructive"
              size="lg"
              className="w-full text-base"
              disabled={!relievePlayerId}
              onClick={() => {
                if (user && relievePlayerId) {
                  sendRelievePlayer(user.id, relievePlayerId);
                  setRelievePlayerId(null);
                }
              }}
              data-testid="button-confirm-relieve"
            >
              🚫 RELIEVE SELECTED PLAYER (No Refund)
            </ShinyButton>
            
            {relievablePlayers.length === 0 && (
              <p className="text-center text-sm text-amber-400 mt-3">
                You have no players to relieve. Contact the auctioneer.
              </p>
            )}
          </Card>
        </div>
      )}
      {/* Header */}
      <header className="h-12 border-b border-white/10 flex items-center justify-between px-4 bg-secondary/30 backdrop-blur-md shrink-0">
        <div className="font-display text-base font-bold tracking-wider text-white">CAPTAIN'S DASHBOARD</div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{myTeam?.teamName}</span>
          <ShinyButton variant="ghost" size="icon" onClick={() => logout()} data-testid="button-logout">
            <LogOut className="w-4 h-4" />
          </ShinyButton>
        </div>
      </header>
      {/* Main Content - Horizontal Layout for 4:3 */}
      <main className="flex-1 p-3 flex gap-3 min-h-0">
        
        {/* Left Panel - Purse, Squad, Powers */}
        <div className="w-1/2 flex flex-col gap-3">
          
          {/* Connection Warning */}
          {!isConnected && (
            <div className="bg-red-500/20 border border-red-500/50 px-3 py-2 rounded flex items-center gap-2 text-red-200 text-sm font-bold animate-pulse">
              <AlertTriangle className="w-4 h-4" /> DISCONNECTED
            </div>
          )}

          {/* Salary Sneeze Penalty Indicator */}
          {isSalarySneezed && (
            <Card className="bg-gradient-to-r from-orange-600/80 to-amber-600/80 border-orange-400 p-3" data-testid="card-salary-sneeze">
              <div className="flex items-center gap-3">
                <Zap className="w-6 h-6 text-yellow-300" />
                <div>
                  <div className="text-base font-display font-bold text-white">SALARY SNEEZE!</div>
                  <div className="text-sm text-orange-100">3x increment (₹15,000 min) for {auctionState?.salarySneezeRoundsLeft} lot{(auctionState?.salarySneezeRoundsLeft || 0) > 1 ? 's' : ''}</div>
                </div>
              </div>
            </Card>
          )}

          {/* Victory Banner */}
          {justWon && lastSoldEvent && (
            <Card className="bg-gradient-to-r from-emerald-600 to-emerald-500 border-emerald-400 p-3 animate-pulse" data-testid="card-victory">
              <div className="flex items-center gap-3">
                <Trophy className="w-6 h-6 text-yellow-300" />
                <div>
                  <div className="text-base font-display font-bold text-white">YOU WON!</div>
                  <div className="text-sm text-emerald-100">{lastSoldEvent.player.name} - {formatCurrency(lastSoldEvent.price)}</div>
                </div>
              </div>
            </Card>
          )}

          {/* Purse Card */}
          <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-white/10 p-4 relative overflow-hidden">
            <div className="absolute top-2 right-2 opacity-10">
              <HandCoins className="w-14 h-14" />
            </div>
            <div className="relative z-10">
              <h2 className="text-sm font-tech uppercase text-muted-foreground tracking-widest">Your Purse</h2>
              <div className="text-3xl font-display font-bold text-accent gold-gradient-text" data-testid="text-purse">
                {formatCurrency(purse)}
              </div>
            </div>
          </Card>

          {/* Squad - Scrollable */}
          <Card className="bg-slate-900/50 border-white/10 p-3 flex-1 min-h-0 flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-primary" />
              <h3 className="font-display text-sm uppercase tracking-wider text-white">Squad ({myPlayers.length})</h3>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {myPlayers.length > 0 ? (
                myPlayers.map((player) => (
                  <div 
                    key={player.id} 
                    className="flex items-center justify-between bg-white/5 rounded px-3 py-2 border border-white/5"
                    data-testid={`card-player-${player.id}`}
                  >
                    <span className="font-display text-white truncate text-lg" data-testid={`text-player-name-${player.id}`}>
                      {player.soldPrice === null && <span className="text-purple-400">(VC) </span>}
                      {player.name}
                    </span>
                    <span className="font-display text-emerald-400 shrink-0 text-lg" data-testid={`text-player-price-${player.id}`}>
                      {player.soldPrice === null ? <span className="text-purple-400">Vice Captain</span> : formatCurrency(player.soldPrice)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-center text-muted-foreground text-sm py-3 bg-white/5 rounded border border-white/5 border-dashed">
                  No players yet
                </div>
              )}
            </div>
          </Card>

          {/* Powers */}
          <Card className="bg-slate-900/50 border-white/10 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <h3 className="font-display text-sm uppercase tracking-wider text-white">Powers</h3>
            </div>
            
            {/* STOP Power with Target Selection */}
            {!myTeam?.stopUsed && (
              <div className="mb-3">
                <div className="text-sm text-muted-foreground uppercase mb-2">Block Captain</div>
                <div className="flex gap-2">
                  <Select 
                    value={stopTargetId?.toString() || ""} 
                    onValueChange={(val) => setStopTargetId(Number(val))}
                    disabled={!activePlayer || auctionState?.isPaused}
                  >
                    <SelectTrigger className="h-9 text-sm bg-slate-800 border-red-500/30 flex-1" data-testid="select-stop-target">
                      <SelectValue placeholder="Select captain..." />
                    </SelectTrigger>
                    <SelectContent>
                      {teams?.filter(t => t.role === 'captain' && t.id !== user.id).map(captain => (
                        <SelectItem key={captain.id} value={captain.id.toString()}>
                          {captain.teamName || captain.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <ShinyButton
                    variant="outline"
                    size="sm"
                    className="text-sm border-red-500/50 text-red-400 shrink-0"
                    disabled={!activePlayer || !stopTargetId || auctionState?.isPaused}
                    onClick={() => {
                      if (stopTargetId) {
                        sendAdminAction('STOP_CAPTAIN', { blockerId: user.id, targetCaptainId: stopTargetId });
                        setStopTargetId(null);
                      }
                    }}
                    data-testid="button-stop-power"
                  >
                    <Ban className="w-4 h-4 mr-1" />
                    STOP
                  </ShinyButton>
                </div>
              </div>
            )}
            
            {myTeam?.stopUsed && (
              <div className="mb-3 text-sm text-muted-foreground bg-white/5 rounded px-3 py-2 text-center">
                STOP power used
              </div>
            )}

            {/* STEAL Power with Player Selection */}
            {auctionState?.stealModeActive && !myTeam?.stealUsed && (
              <div className="mb-3">
                <div className="text-sm text-muted-foreground uppercase mb-2">Steal Player (Cost: Bid - ₹25K)</div>
                <div className="flex gap-2">
                  <Select 
                    value={stealPlayerId?.toString() || ""} 
                    onValueChange={(val) => setStealPlayerId(Number(val))}
                  >
                    <SelectTrigger className="h-9 text-sm bg-slate-800 border-purple-500/30 flex-1" data-testid="select-steal-player">
                      <SelectValue placeholder="Select player..." />
                    </SelectTrigger>
                    <SelectContent>
                      {players?.filter(p => p.status === 'sold' && p.soldToUserId !== user.id && p.soldPrice !== null).map(player => {
                        const stealCost = Math.max((player.soldPrice || 0) - 25000, 0);
                        const canAfford = purse >= stealCost;
                        return (
                          <SelectItem 
                            key={player.id} 
                            value={player.id.toString()}
                            disabled={!canAfford}
                          >
                            {player.name} - ₹{stealCost.toLocaleString('en-IN')} {!canAfford && '(can\'t afford)'}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <ShinyButton
                    variant="outline"
                    size="sm"
                    className="text-sm border-purple-500/50 text-purple-400 shrink-0"
                    disabled={!stealPlayerId}
                    onClick={() => {
                      if (stealPlayerId) {
                        sendAdminAction('STEAL_PLAYER', { stealerId: user.id, playerId: stealPlayerId });
                        setStealPlayerId(null);
                      }
                    }}
                    data-testid="button-steal-power"
                  >
                    <Shield className="w-4 h-4 mr-1" />
                    STEAL
                  </ShinyButton>
                </div>
              </div>
            )}
            
            {!auctionState?.stealModeActive && !myTeam?.stealUsed && (
              <div className="mb-3 text-sm text-muted-foreground bg-white/5 rounded px-3 py-2 text-center">
                STEAL waiting for admin activation
              </div>
            )}
            
            {myTeam?.stealUsed && (
              <div className="mb-3 text-sm text-muted-foreground bg-white/5 rounded px-3 py-2 text-center">
                STEAL power used
              </div>
            )}
            
            {isBlocked && (
              <div className="mt-2 bg-red-500/20 border border-red-500/50 rounded px-3 py-2 text-center">
                <span className="text-red-400 text-sm font-bold uppercase">BLOCKED!</span>
              </div>
            )}
            
            {/* Shocker Tokens */}
            <div className="mt-2 flex flex-wrap gap-1">
              {myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2 && (
                <span className="bg-amber-500/20 text-amber-400 text-sm px-2 py-1 rounded-full uppercase font-bold border border-amber-500/30">Fake Bid ({2 - (myTeam?.fakeBidCount || 0)} left)</span>
              )}
              {myTeam?.hasSealedBid && !myTeam?.sealedBidUsed && (
                <span className="bg-blue-500/20 text-blue-400 text-sm px-2 py-1 rounded-full uppercase font-bold border border-blue-500/30">Sealed</span>
              )}
              {myTeam?.hasDiscount && (
                <span className="bg-green-500/20 text-green-400 text-sm px-2 py-1 rounded-full uppercase font-bold border border-green-500/30" data-testid="token-next-player-discount">Next Player Discount</span>
              )}
              {(myTeam?.salarySneezeRounds || 0) > 0 && (
                <span className="bg-orange-500/20 text-orange-400 text-sm px-2 py-1 rounded-full uppercase font-bold border border-orange-500/30">Sneeze({myTeam?.salarySneezeRounds})</span>
              )}
              {myTeam?.hasRelieve && (
                <span className="bg-purple-500/20 text-purple-400 text-sm px-2 py-1 rounded-full uppercase font-bold border border-purple-500/30">Relieve</span>
              )}
            </div>
          </Card>
        </div>

        {/* Center - Active Player */}
        <div className="w-1/2 flex flex-col min-h-0">
          {activePlayer ? (
            <Card className="flex-1 bg-black/40 border-white/10 p-4 flex flex-col justify-between">
              {/* Top Section: Player Image + Info */}
              <div className="flex gap-4">
                {/* Large Player Image */}
                <div className="w-48 h-48 shrink-0 rounded-xl overflow-hidden border-2 border-white/10 bg-black shadow-xl relative">
                  {activePlayer.imageUrl ? (
                    <img src={activePlayer.imageUrl} className="w-full h-full object-cover object-top" alt={activePlayer.name} />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-5xl font-display bg-slate-800">{activePlayer.name.charAt(0)}</div>
                  )}
                  {auctionState?.isPaused && (
                    <div className="absolute inset-0 bg-black/70 flex items-center justify-center font-bold text-red-500 tracking-widest uppercase text-base">Paused</div>
                  )}
                </div>
                
                {/* Player Info - Vertical Stack */}
                <div className="flex-1 flex flex-col justify-center">
                  <h3 className="text-2xl font-display font-bold text-white uppercase tracking-wide" data-testid="text-player-name">
                    {activePlayer.name}
                  </h3>
                  <p className="text-primary font-tech uppercase tracking-widest text-base mb-4" data-testid="text-player-category">
                    {activePlayer.category}
                  </p>
                  
                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                      <div className="text-sm text-muted-foreground uppercase mb-1">Base Price</div>
                      <div className="text-lg font-display font-bold text-primary" data-testid="text-base-price">
                        {formatCurrency(activePlayer.basePrice)}
                      </div>
                    </div>
                    <div className="bg-white/5 p-3 rounded-lg border border-white/5">
                      <div className="text-sm text-muted-foreground uppercase mb-1">Current Bid</div>
                      <div className="text-lg font-display font-bold text-white" data-testid="text-current-bid">
                        {formatCurrency(currentBid)}
                      </div>
                    </div>
                    <div className="bg-white/5 p-3 rounded-lg border border-white/5 flex flex-col justify-center">
                      <LiveTimer seconds={auctionState?.timer || 0} compact />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Section: Bid Controls */}
              <div className="pt-4 border-t border-white/10">
                {/* Amount Selector Row */}
                <div className="flex items-center gap-3 mb-3">
                  <ShinyButton 
                    size="lg" 
                    variant="outline"
                    className="h-12 w-12 shrink-0"
                    onClick={handleDecrement}
                    disabled={bidAmount <= minBid || auctionState?.isPaused}
                    data-testid="button-decrement"
                  >
                    <Minus className="w-5 h-5" />
                  </ShinyButton>
                  
                  <div className="flex-1 relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-lg">₹</span>
                    <Input
                      type="text"
                      value={bidAmount.toLocaleString('en-IN')}
                      onChange={handleInputChange}
                      onBlur={handleInputBlur}
                      className="text-center text-xl font-display font-bold pl-8 h-12 bg-slate-900 border-white/20"
                      disabled={auctionState?.isPaused}
                      data-testid="input-bid-amount"
                    />
                  </div>
                  
                  <ShinyButton 
                    size="lg" 
                    variant="outline"
                    className="h-12 w-12 shrink-0"
                    onClick={handleIncrement}
                    disabled={bidAmount >= maxBid || auctionState?.isPaused}
                    data-testid="button-increment"
                  >
                    <Plus className="w-5 h-5" />
                  </ShinyButton>
                </div>

                {/* Large Bid Button */}
                <ShinyButton 
                  size="lg"
                  className="w-full h-14 text-xl font-display font-bold tracking-widest uppercase" 
                  variant={isMyBid ? "secondary" : "default"}
                  disabled={!canBid}
                  onClick={handleBid}
                  data-testid="button-raise-bid"
                >
                  {isMyBid ? (
                    <span className="text-emerald-400 flex items-center gap-2">
                      <Trophy className="w-5 h-5" /> LEADING
                    </span>
                  ) : isBlocked ? (
                    <span className="text-red-400 flex items-center gap-2">
                      <Ban className="w-5 h-5" /> BLOCKED
                    </span>
                  ) : !canAfford || !isValidBid ? (
                    <span className="text-red-400">INVALID BID</span>
                  ) : auctionState?.isPaused ? (
                    <span className="text-amber-400 flex items-center gap-2">
                      <Hourglass className="w-5 h-5" /> PAUSED
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <HandCoins className="w-5 h-5" /> BID {formatCurrency(bidAmount)}
                    </span>
                  )}
                </ShinyButton>
                
                <div className="flex justify-between items-center mt-2 text-sm text-muted-foreground">
                  <span>Min: {formatCurrency(minBid)}</span>
                  <span>Increment: ₹{BID_INCREMENT.toLocaleString('en-IN')}</span>
                </div>
                
                {!canAfford && (
                  <p className="text-center text-base text-red-500 font-bold uppercase mt-2">Exceeds purse limit!</p>
                )}
                
                {/* Fake Bid Button - always visible, disabled until token acquired */}
                {!auctionState?.isPaused && auctionState?.timer > 0 && (
                  <ShinyButton 
                    size="lg"
                    className={`w-full h-12 text-lg font-display font-bold tracking-widest uppercase mt-3 ${
                      !(myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2) ? 'opacity-40' : ''
                    }`}
                    variant="outline"
                    disabled={!(myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2) || !canAfford || !isValidBid || isMyBid}
                    onClick={() => {
                      if (user && myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2) {
                        sendFakeBid(bidAmount, user.id);
                      }
                    }}
                    data-testid="button-fake-bid"
                  >
                    <span className={`flex items-center gap-2 ${myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                      🎭 FAKE BID {myTeam?.hasFakeBid && (myTeam?.fakeBidCount || 0) < 2 ? `${formatCurrency(bidAmount)} (${2 - (myTeam?.fakeBidCount || 0)} left)` : '(Used)'}
                    </span>
                  </ShinyButton>
                )}
                
                {/* Sealed Bid Section - always visible, disabled until token acquired */}
                {!auctionState?.isPaused && auctionState?.timer > 0 && (
                  <div className={`mt-3 p-3 rounded-lg border ${
                    myTeam?.hasSealedBid && !myTeam?.sealedBidUsed 
                      ? 'bg-blue-500/10 border-blue-500/30' 
                      : 'bg-white/5 border-white/10 opacity-40'
                  }`}>
                    {!showSealedBidInput ? (
                      <ShinyButton 
                        size="lg"
                        className="w-full h-12 text-lg font-display font-bold tracking-widest uppercase" 
                        variant="outline"
                        disabled={!(myTeam?.hasSealedBid && !myTeam?.sealedBidUsed)}
                        onClick={() => {
                          if (myTeam?.hasSealedBid && !myTeam?.sealedBidUsed) {
                            setSealedBidAmount(Math.max(currentBid + BID_INCREMENT, minBid));
                            setShowSealedBidInput(true);
                          }
                        }}
                        data-testid="button-show-sealed-bid"
                      >
                        <span className={`flex items-center gap-2 ${myTeam?.hasSealedBid && !myTeam?.sealedBidUsed ? 'text-blue-400' : 'text-muted-foreground'}`}>
                          🔒 SEALED BID {!(myTeam?.hasSealedBid && !myTeam?.sealedBidUsed) && '(No Token)'}
                        </span>
                      </ShinyButton>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-sm text-blue-300 text-center mb-2">
                          Enter your secret max bid. Only auctioneer sees this.
                        </div>
                        <div className="flex gap-2">
                          <Input
                            type="number"
                            value={sealedBidAmount}
                            onChange={(e) => setSealedBidAmount(Number(e.target.value))}
                            min={currentBid + BID_INCREMENT}
                            max={purse}
                            step={BID_INCREMENT}
                            className="flex-1 text-center font-mono text-lg"
                            data-testid="input-sealed-bid-amount"
                          />
                        </div>
                        <div className="flex gap-2">
                          <ShinyButton 
                            size="sm"
                            variant="outline"
                            className="flex-1 text-sm"
                            onClick={() => setShowSealedBidInput(false)}
                            data-testid="button-cancel-sealed-bid"
                          >
                            Cancel
                          </ShinyButton>
                          <ShinyButton 
                            size="sm"
                            variant="default"
                            className="flex-1 text-sm bg-blue-600 hover:bg-blue-700"
                            disabled={sealedBidAmount <= currentBid || sealedBidAmount > purse}
                            onClick={() => {
                              if (user) {
                                sendSealedBid(sealedBidAmount, user.id);
                                setShowSealedBidInput(false);
                              }
                            }}
                            data-testid="button-confirm-sealed-bid"
                          >
                            🔒 CONFIRM {formatCurrency(sealedBidAmount)}
                          </ShinyButton>
                        </div>
                        {sealedBidAmount > purse && (
                          <p className="text-center text-sm text-red-400">Exceeds your purse!</p>
                        )}
                        {sealedBidAmount <= currentBid && (
                          <p className="text-center text-sm text-red-400">Must be higher than current bid!</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="flex-1 bg-black/40 border-white/10 flex items-center justify-center">
              <div className="text-center text-muted-foreground py-8">
                <Hourglass className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <div className="text-base">Waiting for next player...</div>
              </div>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
