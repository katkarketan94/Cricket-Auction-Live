import { useAuth } from "@/hooks/use-auth";
import { useAuctionSocket } from "@/hooks/use-websocket";
import { usePlayers, useTeams } from "@/hooks/use-auction-data";
import { ShinyButton } from "@/components/ui/shiny-button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { PlayerCard } from "@/components/player-card";
import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Play, Pause, Gavel, SkipForward, LogOut, RotateCcw, Edit2, Check, X, Shield, Bell, AlertTriangle, UserPlus, Upload, Image, Sun, Moon } from "lucide-react";
import { Player } from "@shared/schema";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { auctionState, adminAction, isConnected, timerSettings } = useAuctionSocket();
  const { data: players } = usePlayers();
  const { data: teams } = useTeams();
  const { toast } = useToast();
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>("");
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    const stored = localStorage.getItem("theme");
    return stored === "light" ? "light" : "dark";
  });
  
  // Edit sold player state
  const [editingPlayerId, setEditingPlayerId] = useState<number | null>(null);
  const [editPrice, setEditPrice] = useState<string>("");
  const [editTeamId, setEditTeamId] = useState<string>("");
  
  // Player assignment state
  const [vcPlayerId, setVcPlayerId] = useState<string>("");
  const [vcCaptainId, setVcCaptainId] = useState<string>("");
  const [assignRole, setAssignRole] = useState<string>("vice-captain");
  const [assignPrice, setAssignPrice] = useState<string>("");
  
  // Timer settings state
  const [editInitialTimer, setEditInitialTimer] = useState<string>("");
  const [editPostBidTimer, setEditPostBidTimer] = useState<string>("");
  
  // Image upload state
  const [uploadingPlayerId, setUploadingPlayerId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === "dark" ? "light" : "dark"));
  };

  const formatCurrency = (amount: number) => {
    return `₹${amount.toLocaleString('en-IN')}`;
  };
  
  // Mutation to update sold player
  const updateSoldPlayer = useMutation({
    mutationFn: async ({ playerId, newPrice, newTeamId }: { playerId: number, newPrice: number, newTeamId: number }) => {
      return await apiRequest('PATCH', `/api/players/${playerId}/sold`, { newPrice, newTeamId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/players'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams'] });
      setEditingPlayerId(null);
      toast({ title: "Player updated", description: "Player details have been updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update player", variant: "destructive" });
    }
  });
  
  // Mutation to assign vice captain (no price)
  const assignViceCaptain = useMutation({
    mutationFn: async ({ playerId, captainId }: { playerId: number, captainId: number }) => {
      return await apiRequest('POST', `/api/players/${playerId}/vice-captain`, { captainId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/players'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams'] });
      setVcPlayerId("");
      setVcCaptainId("");
      setAssignRole("vice-captain");
      setAssignPrice("");
      toast({ title: "Vice Captain Assigned", description: "Player has been assigned to the team" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to assign vice captain", variant: "destructive" });
    }
  });

  // Mutation to assign player with price
  const assignPlayer = useMutation({
    mutationFn: async ({ playerId, captainId, price }: { playerId: number, captainId: number, price: number }) => {
      return await apiRequest('POST', `/api/players/${playerId}/assign`, { captainId, price });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/players'] });
      queryClient.invalidateQueries({ queryKey: ['/api/teams'] });
      setVcPlayerId("");
      setVcCaptainId("");
      setAssignRole("vice-captain");
      setAssignPrice("");
      toast({ title: "Player Assigned", description: "Player has been assigned to the team" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to assign player", variant: "destructive" });
    }
  });
  
  const handleAssignPlayer = () => {
    if (!vcPlayerId || !vcCaptainId) return;
    
    if (assignRole === "vice-captain") {
      assignViceCaptain.mutate({
        playerId: parseInt(vcPlayerId),
        captainId: parseInt(vcCaptainId)
      });
    } else {
      const price = parseInt(assignPrice) || 0;
      if (price <= 0) {
        toast({ title: "Error", description: "Please enter a valid price", variant: "destructive" });
        return;
      }
      assignPlayer.mutate({
        playerId: parseInt(vcPlayerId),
        captainId: parseInt(vcCaptainId),
        price
      });
    }
  };
  
  const handleStartEdit = (player: Player) => {
    setEditingPlayerId(player.id);
    setEditPrice(player.soldPrice?.toString() || "");
    setEditTeamId(player.soldToUserId?.toString() || "");
  };
  
  const handleSaveEdit = () => {
    if (!editingPlayerId || !editPrice || !editTeamId) return;
    updateSoldPlayer.mutate({
      playerId: editingPlayerId,
      newPrice: parseInt(editPrice),
      newTeamId: parseInt(editTeamId)
    });
  };
  
  const handleCancelEdit = () => {
    setEditingPlayerId(null);
    setEditPrice("");
    setEditTeamId("");
  };

  // Image upload mutation
  const updatePlayerImage = useMutation({
    mutationFn: async ({ playerId, imageUrl }: { playerId: number, imageUrl: string }) => {
      return await apiRequest('PATCH', `/api/players/${playerId}/image`, { imageUrl });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/players'] });
      setUploadingPlayerId(null);
      toast({ title: "Image Updated", description: "Player image has been updated" });
    },
    onError: (error: any) => {
      toast({ title: "Error", description: error.message || "Failed to update image", variant: "destructive" });
      setUploadingPlayerId(null);
    }
  });

  const handleImageUpload = async (playerId: number, file: File) => {
    try {
      setUploadingPlayerId(playerId);
      
      // Step 1: Request presigned URL
      const urlResponse = await fetch("/api/uploads/request-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          size: file.size,
          contentType: file.type || "image/jpeg",
        }),
      });
      
      if (!urlResponse.ok) {
        throw new Error("Failed to get upload URL");
      }
      
      const { uploadURL, objectPath } = await urlResponse.json();
      
      // Step 2: Upload file directly to presigned URL
      const uploadResponse = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type || "image/jpeg" },
      });
      
      if (!uploadResponse.ok) {
        throw new Error("Failed to upload file");
      }
      
      // Step 3: Update player with new image URL
      updatePlayerImage.mutate({ playerId, imageUrl: objectPath });
    } catch (error: any) {
      toast({ title: "Upload Failed", description: error.message || "Failed to upload image", variant: "destructive" });
      setUploadingPlayerId(null);
    }
  };

  const triggerFileUpload = (playerId: number) => {
    setUploadingPlayerId(playerId);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && uploadingPlayerId) {
      handleImageUpload(uploadingPlayerId, file);
    }
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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
  const handleToggleStealMode = () => adminAction('toggle_steal_mode');
  const handleResetAuction = () => {
    if (confirm('Are you sure you want to reset all players to available? This will undo all sales.')) {
      adminAction('reset_auction');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Hidden file input for image uploads */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        data-testid="input-file-upload"
      />
      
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
          <ShinyButton
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            data-testid="button-toggle-theme"
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-4 h-4 mr-2" /> Light
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 mr-2" /> Dark
              </>
            )}
          </ShinyButton>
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
              
              {/* Relief Pending Warning - Blocks next auction */}
              {auctionState?.reliefPendingCaptainId && (
                <div className="p-4 rounded-lg bg-purple-500/20 border border-purple-500/50 animate-pulse">
                  <div className="flex items-center gap-2 text-purple-300 mb-2">
                    <AlertTriangle className="w-5 h-5" />
                    <span className="font-bold uppercase text-sm">RELIEF PENDING</span>
                  </div>
                  <p className="text-xs text-purple-200">
                    <span className="font-bold">{auctionState.reliefPendingCaptainName}</span> must relieve a player before you can start the next auction.
                  </p>
                </div>
              )}

              {/* Salary Sneeze Active Indicator */}
              {auctionState?.salarySneezeCaptainId && auctionState.salarySneezeRoundsLeft > 0 && (
                <div className="p-4 rounded-lg bg-orange-500/20 border border-orange-500/50">
                  <div className="flex items-center gap-2 text-orange-300 mb-2">
                    <AlertTriangle className="w-5 h-5" />
                    <span className="font-bold uppercase text-sm">SALARY SNEEZE ACTIVE</span>
                  </div>
                  <p className="text-xs text-orange-200">
                    <span className="font-bold">{auctionState.salarySneezeCaptainName}</span> must bid 3x increment (min ₹15,000) for <span className="font-bold">{auctionState.salarySneezeRoundsLeft}</span> more lot{auctionState.salarySneezeRoundsLeft > 1 ? 's' : ''}.
                  </p>
                </div>
              )}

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
                  <ShinyButton 
                    onClick={handleStartPlayer} 
                    disabled={!selectedPlayerId || !!activePlayer || !!auctionState?.reliefPendingCaptainId}
                    title={auctionState?.reliefPendingCaptainId ? `Cannot start - ${auctionState?.reliefPendingCaptainName} must relieve a player first` : ''}
                  >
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
                
                {/* Forfeit Fake Bid Button - only show when fake bid is active and there's a second bidder */}
                {auctionState?.fakeBidActive && auctionState?.secondHighestBidderId && (
                  <ShinyButton 
                    onClick={() => adminAction('FORFEIT_FAKE_BID')} 
                    variant="outline" 
                    size="lg" 
                    className="w-full mt-2 border-amber-500/50"
                    data-testid="button-forfeit-fake-bid"
                  >
                    <span className="text-amber-400 flex items-center gap-2">
                      🎭 FORFEIT FAKE BID - Sell to 2nd Bidder ({formatCurrency(auctionState.secondHighestBid)})
                    </span>
                  </ShinyButton>
                )}
                
                {/* Sealed Bid Info & Reveal Button - only admin sees this */}
                {auctionState?.sealedBidActive && auctionState?.sealedBidAmount && (
                  <div className="mt-3 p-3 bg-blue-500/20 border border-blue-500/50 rounded-lg">
                    <div className="text-sm text-blue-300 mb-2 flex items-center gap-2">
                      🔒 <span className="font-bold">SEALED BID ACTIVE</span>
                    </div>
                    <div className="text-xs text-blue-200 mb-2">
                      <span className="font-bold">{auctionState.sealedBidCaptainName}</span> has placed a sealed bid of{' '}
                      <span className="font-bold text-blue-400">{formatCurrency(auctionState.sealedBidAmount)}</span>
                    </div>
                    {auctionState.currentBid < auctionState.sealedBidAmount && (
                      <ShinyButton 
                        onClick={() => adminAction('REVEAL_SEALED_BID')} 
                        variant="default" 
                        size="sm" 
                        className="w-full bg-blue-600 hover:bg-blue-700"
                        data-testid="button-reveal-sealed-bid"
                      >
                        🔒 REVEAL & SELL to {auctionState.sealedBidCaptainName} at {formatCurrency(auctionState.sealedBidAmount)}
                      </ShinyButton>
                    )}
                    {auctionState.currentBid >= auctionState.sealedBidAmount && (
                      <div className="text-xs text-red-400 text-center">
                        Current bid exceeds sealed amount - will be voided on next bid
                      </div>
                    )}
                  </div>
                )}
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

              {/* Timer Settings */}
              <div className="pt-4 border-t border-white/10">
                <h4 className="text-xs uppercase text-muted-foreground mb-2 font-bold">Timer Settings</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white/5 p-3 rounded">
                    <div className="text-[10px] uppercase text-muted-foreground mb-1">Initial Timer</div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={10}
                        max={120}
                        value={editInitialTimer || timerSettings.initialTimer}
                        onChange={(e) => setEditInitialTimer(e.target.value)}
                        className="h-8 bg-black/30 border-white/20 text-center text-sm w-16"
                        data-testid="input-initial-timer"
                      />
                      <span className="text-xs text-muted-foreground">sec</span>
                      <ShinyButton
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const val = parseInt(editInitialTimer) || timerSettings.initialTimer;
                          adminAction('SET_TIMERS', { initialTimer: val, postBidTimer: timerSettings.postBidTimer });
                          setEditInitialTimer("");
                        }}
                        data-testid="button-set-initial-timer"
                      >
                        <Check className="w-3 h-3" />
                      </ShinyButton>
                    </div>
                  </div>
                  <div className="bg-white/5 p-3 rounded">
                    <div className="text-[10px] uppercase text-muted-foreground mb-1">Post-Bid Timer</div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={10}
                        max={120}
                        value={editPostBidTimer || timerSettings.postBidTimer}
                        onChange={(e) => setEditPostBidTimer(e.target.value)}
                        className="h-8 bg-black/30 border-white/20 text-center text-sm w-16"
                        data-testid="input-post-bid-timer"
                      />
                      <span className="text-xs text-muted-foreground">sec</span>
                      <ShinyButton
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const val = parseInt(editPostBidTimer) || timerSettings.postBidTimer;
                          adminAction('SET_TIMERS', { initialTimer: timerSettings.initialTimer, postBidTimer: val });
                          setEditPostBidTimer("");
                        }}
                        data-testid="button-set-post-bid-timer"
                      >
                        <Check className="w-3 h-3" />
                      </ShinyButton>
                    </div>
                  </div>
                </div>
              </div>

              {/* Admin Notification Banner */}
              {auctionState?.adminNotification && (
                <div className="bg-amber-500/20 border border-amber-500/50 rounded-lg p-3 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-400 text-sm font-bold uppercase">
                    {auctionState.adminNotification}
                  </span>
                </div>
              )}

              {/* Power Status */}
              {auctionState?.blockedCaptainId && (
                <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-3 text-center">
                  <span className="text-red-400 text-sm font-bold uppercase">
                    STOP Active: Captain {teams?.find(t => t.id === auctionState.blockedCaptainId)?.teamName} is blocked
                  </span>
                </div>
              )}

              {/* Captain Shocker Tokens Status */}
              <div className="pt-4 border-t border-white/10">
                <h4 className="text-xs uppercase text-muted-foreground mb-2 font-bold">Captain Tokens</h4>
                <div className="space-y-2">
                  {teams?.filter(t => t.role === 'captain').map(captain => (
                    <div key={captain.id} className="bg-white/5 rounded p-2">
                      <div className="text-xs font-bold text-white mb-1">{captain.teamName || captain.username}</div>
                      <div className="flex flex-wrap gap-1">
                        {captain.hasDiscount && (
                          <span className="bg-green-500/20 text-green-400 text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold border border-green-500/30">Next Player Discount</span>
                        )}
                        {captain.hasFakeBid && (
                          <span className={`text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold border ${captain.fakeBidUsed ? 'bg-gray-500/20 text-gray-400 border-gray-500/30 line-through' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'}`}>
                            Fake Bid {captain.fakeBidUsed && '(Used)'}
                          </span>
                        )}
                        {captain.hasSealedBid && (
                          <span className={`text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold border ${captain.sealedBidUsed ? 'bg-gray-500/20 text-gray-400 border-gray-500/30 line-through' : 'bg-blue-500/20 text-blue-400 border-blue-500/30'}`}>
                            Sealed {captain.sealedBidUsed && '(Used)'}
                          </span>
                        )}
                        {(captain.salarySneezeRounds || 0) > 0 && (
                          <span className="bg-orange-500/20 text-orange-400 text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold border border-orange-500/30">Sneeze({captain.salarySneezeRounds})</span>
                        )}
                        {captain.hasRelieve && (
                          <span className="bg-purple-500/20 text-purple-400 text-[8px] px-1.5 py-0.5 rounded-full uppercase font-bold border border-purple-500/30">Relieve</span>
                        )}
                        {!captain.hasDiscount && !captain.hasFakeBid && !captain.hasSealedBid && (captain.salarySneezeRounds || 0) === 0 && !captain.hasRelieve && (
                          <span className="text-[8px] text-muted-foreground italic">No tokens</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Steal Mode Toggle */}
              <div className="pt-4 border-t border-white/10">
                <ShinyButton 
                  onClick={handleToggleStealMode}
                  variant={auctionState?.stealModeActive ? "destructive" : "outline"}
                  className={`w-full ${auctionState?.stealModeActive ? '' : 'border-purple-500/50 text-purple-400 hover:bg-purple-500/10'}`}
                  data-testid="button-toggle-steal-mode"
                >
                  <Shield className="w-4 h-4 mr-2" />
                  {auctionState?.stealModeActive ? "STEAL MODE ACTIVE - Click to Disable" : "Enable Steal Mode"}
                </ShinyButton>
                {auctionState?.stealModeActive && (
                  <p className="text-xs text-purple-400 text-center mt-2">Captains can now steal sold players!</p>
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

              {/* Player Assignment (Vice Captain or Regular Player) */}
              <div className="pt-4 border-t border-white/10">
                <div className="space-y-3 p-4 rounded-lg bg-black/20 border border-white/5">
                  <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                    <UserPlus className="w-3 h-3" /> Assign Player to Team
                  </label>
                  <p className="text-[10px] text-muted-foreground">Directly assign a player to a team (no auction)</p>
                  <Select onValueChange={setVcPlayerId} value={vcPlayerId}>
                    <SelectTrigger className="bg-background border-white/10" data-testid="select-vc-player">
                      <SelectValue placeholder="Select player..." />
                    </SelectTrigger>
                    <SelectContent>
                      {unsoldPlayers.map((p) => (
                        <SelectItem key={p.id} value={p.id.toString()}>
                          {p.name} ({p.category})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select onValueChange={setVcCaptainId} value={vcCaptainId}>
                    <SelectTrigger className="bg-background border-white/10" data-testid="select-vc-captain">
                      <SelectValue placeholder="Select team..." />
                    </SelectTrigger>
                    <SelectContent>
                      {teams?.filter(t => t.role === 'captain').map((t) => (
                        <SelectItem key={t.id} value={t.id.toString()}>
                          {t.teamName || t.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select onValueChange={setAssignRole} value={assignRole}>
                    <SelectTrigger className="bg-background border-white/10" data-testid="select-assign-role">
                      <SelectValue placeholder="Select role..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vice-captain">Vice Captain (No Price)</SelectItem>
                      <SelectItem value="player">Player (With Price)</SelectItem>
                    </SelectContent>
                  </Select>
                  {assignRole === "player" && (
                    <Input
                      type="number"
                      placeholder="Enter price..."
                      value={assignPrice}
                      onChange={(e) => setAssignPrice(e.target.value)}
                      className="bg-background border-white/10"
                      data-testid="input-assign-price"
                    />
                  )}
                  <ShinyButton 
                    onClick={handleAssignPlayer}
                    disabled={!vcPlayerId || !vcCaptainId || (assignRole === "player" && !assignPrice) || assignViceCaptain.isPending || assignPlayer.isPending}
                    className="w-full"
                    variant="outline"
                    data-testid="button-assign-vc"
                  >
                    <UserPlus className="w-4 h-4 mr-2" />
                    {(assignViceCaptain.isPending || assignPlayer.isPending) ? "Assigning..." : assignRole === "vice-captain" ? "Assign as Vice Captain" : "Assign as Player"}
                  </ShinyButton>
                </div>
              </div>

              {/* Player Images Management */}
              <div className="pt-4 border-t border-white/10">
                <div className="space-y-3 p-4 rounded-lg bg-black/20 border border-white/5">
                  <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-2">
                    <Image className="w-3 h-3" /> Upload Player Images
                  </label>
                  <p className="text-[10px] text-muted-foreground">Select a player and upload their photo</p>
                  <div className="max-h-48 overflow-y-auto space-y-1">
                    {players?.map((p) => (
                      <div 
                        key={p.id} 
                        className="flex items-center justify-between bg-white/5 rounded px-2 py-1.5 border border-white/5"
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <div className="w-8 h-8 rounded overflow-hidden bg-slate-800 shrink-0">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} className="w-full h-full object-cover object-top" alt={p.name} />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">?</div>
                            )}
                          </div>
                          <span className="text-sm text-white truncate">{p.name}</span>
                        </div>
                        <ShinyButton
                          size="sm"
                          variant="outline"
                          className="shrink-0 text-xs"
                          onClick={() => triggerFileUpload(p.id)}
                          disabled={uploadingPlayerId === p.id}
                          data-testid={`button-upload-image-${p.id}`}
                        >
                          {uploadingPlayerId === p.id ? (
                            "Uploading..."
                          ) : (
                            <>
                              <Upload className="w-3 h-3 mr-1" />
                              {p.imageUrl ? "Change" : "Upload"}
                            </>
                          )}
                        </ShinyButton>
                      </div>
                    ))}
                  </div>
                </div>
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

        {/* Sold Players Management */}
        <div className="lg:col-span-12">
          <Card className="bg-secondary/20 border-white/10">
            <CardHeader>
              <CardTitle className="font-display text-lg tracking-wide uppercase text-white">Sold Players Management</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {players?.filter(p => p.status === 'sold').length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">No players sold yet</p>
                ) : (
                  <div className="grid gap-2">
                    {players?.filter(p => p.status === 'sold').map((player) => {
                      const team = teams?.find(t => t.id === player.soldToUserId);
                      const isEditing = editingPlayerId === player.id;
                      const captainTeams = teams?.filter(t => t.role === 'captain') || [];
                      
                      return (
                        <div key={player.id} className="flex items-center gap-4 p-3 rounded-lg bg-black/20 border border-white/5">
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-white truncate">
                              {player.soldPrice === null && <span className="text-purple-400">(VC) </span>}
                              {player.name}
                            </div>
                            <div className="text-xs text-muted-foreground">{player.category}</div>
                          </div>
                          
                          {isEditing ? (
                            <>
                              <div className="flex items-center gap-2">
                                <label className="text-xs text-muted-foreground">Price:</label>
                                <Input
                                  type="number"
                                  value={editPrice}
                                  onChange={(e) => setEditPrice(e.target.value)}
                                  className="w-28 h-8 text-sm bg-background"
                                  data-testid={`input-edit-price-${player.id}`}
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <label className="text-xs text-muted-foreground">Team:</label>
                                <Select value={editTeamId} onValueChange={setEditTeamId}>
                                  <SelectTrigger className="w-40 h-8 bg-background" data-testid={`select-edit-team-${player.id}`}>
                                    <SelectValue placeholder="Select team" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {captainTeams.map((t) => (
                                      <SelectItem key={t.id} value={t.id.toString()}>
                                        {t.teamName}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <ShinyButton 
                                size="sm" 
                                variant="gold" 
                                onClick={handleSaveEdit}
                                disabled={updateSoldPlayer.isPending}
                                data-testid={`button-save-edit-${player.id}`}
                              >
                                <Check className="w-4 h-4" />
                              </ShinyButton>
                              <ShinyButton 
                                size="sm" 
                                variant="outline" 
                                onClick={handleCancelEdit}
                                data-testid={`button-cancel-edit-${player.id}`}
                              >
                                <X className="w-4 h-4" />
                              </ShinyButton>
                            </>
                          ) : (
                            <>
                              <div className="text-emerald-400 font-bold">{formatCurrency(player.soldPrice || 0)}</div>
                              <div className="text-cyan-400 text-sm">{team?.teamName || 'Unknown'}</div>
                              <ShinyButton 
                                size="sm" 
                                variant="outline" 
                                onClick={() => handleStartEdit(player)}
                                data-testid={`button-edit-player-${player.id}`}
                              >
                                <Edit2 className="w-4 h-4" />
                              </ShinyButton>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

      </main>
    </div>
  );
}
