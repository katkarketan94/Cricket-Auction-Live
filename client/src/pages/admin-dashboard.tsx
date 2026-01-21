import { useAuth } from "@/hooks/use-auth";
import { useAuctionSocket } from "@/hooks/use-websocket";
import { usePlayers, useTeams } from "@/hooks/use-auction-data";
import { ShinyButton } from "@/components/ui/shiny-button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlayerCard } from "@/components/player-card";
import { useState } from "react";
import { useLocation } from "wouter";
import { Play, Pause, Gavel, SkipForward, LogOut, Bug, RotateCcw } from "lucide-react";
import { Player } from "@shared/schema";

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { auctionState, adminAction, isConnected, debugMode } = useAuctionSocket();
  const { data: players } = usePlayers();
  const { data: teams } = useTeams();
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("");

  const formatCurrency = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
    return `₹${amount.toLocaleString()}`;
  };

  if (!user || !user.isAdmin) {
    setLocation("/login");
    return null;
  }

  // Find unsold players (available, waiting, or unsold)
  const unsoldPlayers = players?.filter(p => p.status === 'available' || p.status === 'waiting' || p.status === 'unsold') || [];
  
  // Get active player object
  const activePlayer = auctionState?.activePlayer;

  const handleStartPlayer = () => {
    if (!selectedPlayerId) return;
    const player = players?.find(p => p.id === parseInt(selectedPlayerId));
    if (player) {
      adminAction('start_player', { playerId: player.id });
    }
  };

  const handlePause = () => adminAction('pause');
  const handleResume = () => adminAction('resume');
  const handleSold = () => adminAction('sold');
  const handleUnsold = () => adminAction('unsold');
  const handleToggleDebug = () => adminAction('toggle_debug');
  const handleResetAuction = () => {
    if (confirm('Are you sure you want to reset all players to available? This will undo all sales.')) {
      adminAction('reset_auction');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-secondary/20 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <div className="font-display text-2xl font-bold tracking-wider text-primary">ADMIN CONSOLE</div>
          <div className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isConnected ? 'bg-emerald-500/20 text-emerald-500' : 'bg-red-500/20 text-red-500'}`}>
            {isConnected ? 'System Online' : 'Connecting...'}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm font-tech text-muted-foreground">Logged in as {user.username}</span>
          <ShinyButton variant="outline" size="sm" onClick={() => logout()}>
            <LogOut className="w-4 h-4 mr-2" /> Logout
          </ShinyButton>
        </div>
      </header>

      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Control Panel */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="bg-secondary/20 border-white/10">
            <CardHeader>
              <CardTitle className="font-display text-lg tracking-wide uppercase text-white">Auction Controls</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              
              {/* Select Player Section */}
              <div className="space-y-4 p-4 rounded-lg bg-black/20 border border-white/5">
                <label className="text-xs font-bold uppercase text-muted-foreground">Select Next Player</label>
                <div className="flex gap-2">
                  <Select onValueChange={setSelectedPlayerId} value={selectedPlayerId}>
                    <SelectTrigger className="bg-background border-white/10">
                      <SelectValue placeholder="Choose player..." />
                    </SelectTrigger>
                    <SelectContent>
                      {unsoldPlayers.map((p) => (
                        <SelectItem key={p.id} value={p.id.toString()}>
                          {p.name} ({p.category}) - {formatCurrency(p.basePrice)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <ShinyButton onClick={handleStartPlayer} disabled={!selectedPlayerId || !!activePlayer}>
                    <Play className="w-4 h-4" />
                  </ShinyButton>
                </div>
              </div>

              {/* Active Player Controls */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {auctionState?.isPaused ? (
                    <ShinyButton onClick={handleResume} className="w-full bg-emerald-600 hover:bg-emerald-700">
                      <Play className="w-4 h-4 mr-2" /> Resume
                    </ShinyButton>
                  ) : (
                    <ShinyButton onClick={handlePause} className="w-full bg-amber-600 hover:bg-amber-700">
                      <Pause className="w-4 h-4 mr-2" /> Pause
                    </ShinyButton>
                  )}
                  
                  <ShinyButton variant="destructive" onClick={handleUnsold} disabled={!activePlayer}>
                    <SkipForward className="w-4 h-4 mr-2" /> Mark Unsold
                  </ShinyButton>
                </div>

                <ShinyButton 
                  onClick={handleSold} 
                  variant="gold" 
                  size="lg" 
                  className="w-full"
                  disabled={!activePlayer || !auctionState?.currentBidderId}
                >
                  <Gavel className="w-5 h-5 mr-2" /> SOLD PLAYER
                </ShinyButton>
              </div>

              {/* Quick Stats */}
              <div className="pt-4 border-t border-white/10 grid grid-cols-3 gap-4 text-center">
                <div className="bg-white/5 p-3 rounded">
                  <div className="text-2xl font-bold font-display">{auctionState?.timer}s</div>
                  <div className="text-[10px] uppercase text-muted-foreground">Timer</div>
                </div>
                <div className="bg-white/5 p-3 rounded">
                  <div className="text-2xl font-bold font-display text-emerald-400">
                    {formatCurrency(auctionState?.currentBid || 0)}
                  </div>
                  <div className="text-[10px] uppercase text-muted-foreground">Current Bid</div>
                </div>
                <div className="bg-white/5 p-3 rounded">
                  <div className="text-2xl font-bold font-display text-purple-400">
                    {auctionState?.playersSoldCount || 0}
                  </div>
                  <div className="text-[10px] uppercase text-muted-foreground">Players Sold</div>
                </div>
              </div>

              {/* Power Status */}
              {auctionState?.blockedCaptainId && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 text-center">
                  <span className="text-red-400 text-sm font-bold uppercase">
                    STOP Active: Captain {teams?.find(t => t.id === auctionState.blockedCaptainId)?.teamName} is blocked
                  </span>
                </div>
              )}

              {/* Debug Mode Toggle */}
              <div className="pt-4 border-t border-white/10">
                <ShinyButton 
                  onClick={handleToggleDebug}
                  variant={debugMode ? "destructive" : "outline"}
                  className="w-full"
                  data-testid="button-toggle-debug"
                >
                  <Bug className="w-4 h-4 mr-2" />
                  {debugMode ? "DEBUG MODE ON - Click to Stop" : "Enable Debug Mode (Auto-Cycle)"}
                </ShinyButton>
                {debugMode && (
                  <p className="text-xs text-amber-400 text-center mt-2">Players will auto-cycle every 120s</p>
                )}
              </div>

              {/* Reset Auction Button */}
              <div className="pt-4 border-t border-white/10">
                <ShinyButton 
                  onClick={handleResetAuction}
                  variant="outline"
                  className="w-full border-amber-500/50 text-amber-500 hover:bg-amber-500/10"
                  data-testid="button-reset-auction"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reset All Players
                </ShinyButton>
                <p className="text-xs text-muted-foreground text-center mt-2">Makes all players available again</p>
              </div>

            </CardContent>
          </Card>
        </div>

        {/* Right Preview Panel */}
        <div className="lg:col-span-8 bg-black/40 rounded-xl border border-white/5 p-8 flex flex-col items-center justify-center min-h-[500px]">
          <div className="w-full mb-4 flex justify-between items-center">
             <h3 className="font-display text-xl text-muted-foreground uppercase">Live Screen Preview</h3>
             {auctionState?.isPaused && <span className="bg-red-500 text-white text-xs px-2 py-1 rounded font-bold uppercase">PAUSED</span>}
          </div>
          <div className="w-full scale-90 origin-top">
            <PlayerCard 
              player={activePlayer || null}
              currentBid={auctionState?.currentBid || 0}
              currentBidder={teams?.find(t => t.id === auctionState?.currentBidderId)}
            />
          </div>
        </div>

      </main>
    </div>
  );
}
