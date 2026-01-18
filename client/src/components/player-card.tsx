import { motion } from "framer-motion";
import { User, Player } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Users, Target, Shield, Zap } from "lucide-react";

interface PlayerCardProps {
  player: Player | null;
  currentBid: number;
  currentBidder?: User | null;
  isSold?: boolean;
}

const formatCurrency = (amount: number) => {
  if (amount >= 10000000) return `₹ ${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹ ${(amount / 100000).toFixed(1)} L`;
  return `₹ ${amount.toLocaleString()}`;
};

export function PlayerCard({ player, currentBid, currentBidder, isSold }: PlayerCardProps) {
  if (!player) {
    return (
      <Card className="h-full w-full flex items-center justify-center bg-secondary/20 border-white/5 p-12">
        <div className="text-center space-y-4">
          <div className="w-24 h-24 rounded-full bg-white/5 mx-auto flex items-center justify-center">
            <Users className="w-10 h-10 text-muted-foreground" />
          </div>
          <h3 className="text-2xl font-display text-muted-foreground">Waiting for next player...</h3>
        </div>
      </Card>
    );
  }

  const getRoleIcon = (role: string) => {
    switch (role.toLowerCase()) {
      case 'batsman': return <Target className="w-5 h-5" />;
      case 'bowler': return <Zap className="w-5 h-5" />;
      case 'all-rounder': return <Shield className="w-5 h-5" />;
      case 'wicket-keeper': return <Users className="w-5 h-5" />; // Placeholder icon
      default: return <Users className="w-5 h-5" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.5 }}
      className="relative w-full max-w-4xl mx-auto"
    >
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 shadow-2xl">
        {/* Background Accent */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-accent/5 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2" />

        <div className="relative z-10 p-6 md:p-8">
          {/* Main Layout: LHS (Photo + Bid) | RHS (Fact Sheet) */}
          <div className="flex flex-col md:flex-row gap-4">
            
            {/* LHS: 80% Photo + 20% Bid */}
            <div className="flex flex-col gap-3 md:w-[45%]">
              {/* Player Image - 80% */}
              <div className="relative group flex-1">
                <div className="absolute -inset-1 bg-gradient-to-r from-cyan-500 to-blue-500 rounded-lg blur opacity-30"></div>
                <div className="relative w-full h-64 md:h-72 rounded-lg overflow-hidden border-4 border-cyan-500/50 bg-slate-800 shadow-2xl">
                  {player.imageUrl ? (
                    <img src={player.imageUrl} alt={player.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-600 font-display text-6xl">
                      {player.name.charAt(0)}
                    </div>
                  )}
                </div>
              </div>
              
              {/* Bid Amount - 20% */}
              <div className="bg-white/5 rounded-xl p-4 border border-white/5 backdrop-blur-sm">
                <span className="text-xs font-tech uppercase text-primary tracking-wider block mb-1">Current Bid</span>
                <motion.div 
                  key={currentBid}
                  initial={{ scale: 1.2, color: "#22d3ee" }}
                  animate={{ scale: 1, color: "#ffffff" }}
                  className="text-3xl md:text-4xl font-display font-bold tabular-nums"
                >
                  ₹ {(currentBid || 0).toLocaleString()}
                </motion.div>
                {currentBidder && (
                  <div className="text-xs text-cyan-400 mt-1 font-tech uppercase">
                    Leading: {currentBidder.teamName || currentBidder.username}
                  </div>
                )}
              </div>
            </div>
            
            {/* RHS: Full Fact Sheet */}
            <div className="flex-1 md:w-[55%]">
              <div className="bg-gradient-to-br from-cyan-500 via-blue-500 to-indigo-600 rounded-lg p-1 shadow-xl h-full">
                <div className="bg-gradient-to-br from-cyan-400 to-blue-500 rounded-md p-4 h-full flex flex-col">
                  {/* Player Name Header */}
                  <div className="bg-blue-600/80 rounded-md py-2 px-4 mb-3 text-center">
                    <h2 className="text-xl md:text-2xl font-display font-bold tracking-wider text-white uppercase drop-shadow-md">
                      {player.name}
                    </h2>
                  </div>
                  
                  {/* Stats Table */}
                  <div className="space-y-1 text-sm flex-1">
                    <div className="flex justify-between items-center py-1.5 border-b border-blue-700/30">
                      <span className="font-bold text-blue-900 uppercase tracking-wide">Category</span>
                      <span className="font-bold text-white">{player.category}</span>
                    </div>
                    <div className="flex justify-between items-center py-1.5 border-b border-blue-700/30">
                      <span className="font-bold text-blue-900 uppercase tracking-wide">Base Price</span>
                      <span className="font-bold text-white">{formatCurrency(player.basePrice)}</span>
                    </div>
                    {player.facts && (
                      <>
                        {player.facts.split('.').filter(f => f.trim()).slice(0, 4).map((fact, idx) => (
                          <div key={idx} className="flex justify-between items-center py-1.5 border-b border-blue-700/30 last:border-b-0">
                            <span className="font-bold text-blue-900 uppercase tracking-wide text-xs">Fact {idx + 1}</span>
                            <span className="font-semibold text-white text-right text-xs max-w-[65%]">{fact.trim()}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* SOLD Overlay */}
        {isSold && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 5, rotate: -15, opacity: 0 }}
              animate={{ scale: 1, rotate: -15, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.5 }}
              className="border-8 border-red-600 p-8 rounded-lg bg-red-600/20 backdrop-blur-md shadow-[0_0_50px_rgba(220,38,38,0.5)]"
            >
              <h1 className="text-8xl md:text-9xl font-display font-black text-red-500 tracking-widest uppercase drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">
                SOLD
              </h1>
            </motion.div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
