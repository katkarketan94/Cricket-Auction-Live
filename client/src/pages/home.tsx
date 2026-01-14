import { useAuctionSocket } from "@/hooks/use-websocket";
import { useTeams, usePlayers } from "@/hooks/use-auction-data";
import { PlayerCard } from "@/components/player-card";
import { TeamStats } from "@/components/team-stats";
import { LiveTimer } from "@/components/live-timer";
import { Trophy } from "lucide-react";
import { motion } from "framer-motion";

export default function Home() {
  const { auctionState, isConnected } = useAuctionSocket();
  const { data: teams } = useTeams();
  const { data: players } = usePlayers();

  const activePlayer = auctionState?.activePlayer || null;
  const currentBidder = teams?.find(t => t.id === auctionState?.currentBidderId);

  return (
    <div className="min-h-screen bg-slate-950 text-foreground overflow-hidden flex flex-col">
      {/* Header Strip */}
      <header className="h-20 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 border-b border-white/10 flex items-center justify-between px-8 shadow-2xl z-20">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-gradient-to-br from-primary to-blue-700 rounded-full flex items-center justify-center shadow-lg shadow-primary/20">
            <Trophy className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-3xl font-display font-bold uppercase tracking-widest text-white leading-none">
              TSMG Auction <span className="text-primary">2026</span>
            </h1>
            <p className="text-xs font-tech text-muted-foreground uppercase tracking-[0.2em]">Official Live Feed</p>
          </div>
        </div>

        {/* Timer Widget */}
        {activePlayer && (
           <div className="bg-black/40 border border-white/10 px-6 py-2 rounded-lg backdrop-blur-sm">
             <LiveTimer seconds={auctionState?.timer || 0} />
           </div>
        )}
      </header>

      {/* Main Stage */}
      <main className="flex-1 relative flex flex-col items-center justify-center p-8 z-10">
        
        {/* Player Card Area */}
        <div className="w-full max-w-6xl mb-12">
           <PlayerCard 
             player={activePlayer} 
             currentBid={auctionState?.currentBid || 0} 
             currentBidder={currentBidder}
           />
        </div>

        {/* Player Pool & Team Stats */}
        <div className="w-full max-w-7xl grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Available Players Pool */}
          <div className="lg:col-span-1 bg-slate-900/50 border border-white/10 rounded-xl p-4">
            <h3 className="text-sm font-tech uppercase text-primary tracking-wider mb-3">Players Available</h3>
            <div className="space-y-1 max-h-60 overflow-y-auto">
              {(players || []).filter(p => p.status === 'available' || p.status === 'waiting').map(player => (
                <div key={player.id} className="text-sm text-white/70 py-1 border-b border-white/5 last:border-0">
                  {player.name}
                </div>
              ))}
              {(players || []).filter(p => p.status === 'available' || p.status === 'waiting').length === 0 && (
                <div className="text-xs text-muted-foreground text-center py-4">All players auctioned</div>
              )}
            </div>
          </div>

          {/* Team Stats Strip */}
          <div className="lg:col-span-3">
            <TeamStats teams={teams || []} players={players || []} currentBidderId={auctionState?.currentBidderId} />
          </div>
        </div>

      </main>

      {/* Background FX */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <div className="absolute top-[-20%] left-[20%] w-[800px] h-[800px] bg-primary/5 rounded-full blur-[150px] animate-pulse" />
        <div className="absolute bottom-[-20%] right-[20%] w-[800px] h-[800px] bg-accent/5 rounded-full blur-[150px] animate-pulse delay-1000" />
      </div>

      {/* Connection Toast */}
      {!isConnected && (
        <div className="fixed bottom-4 right-4 bg-red-600 text-white px-4 py-2 rounded shadow-lg font-bold text-xs uppercase animate-pulse z-50">
          Connecting to Auction Server...
        </div>
      )}
    </div>
  );
}
