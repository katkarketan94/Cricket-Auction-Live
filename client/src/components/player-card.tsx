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
          {/* Top Section: Scorecard Style - Large Image + Compact Stats */}
          <div className="flex flex-col md:flex-row gap-4 mb-6 items-start">
            {/* Player Image - Larger */}
            <div className="flex-shrink-0">
              <div className="relative group">
                <div className="absolute -inset-1 bg-gradient-to-r from-amber-500 to-orange-500 rounded-lg blur opacity-30"></div>
                <div className="relative w-56 h-72 md:w-72 md:h-80 rounded-lg overflow-hidden border-4 border-amber-500/50 bg-slate-800 shadow-2xl">
                  {player.imageUrl ? (
                    <img src={player.imageUrl} alt={player.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-600 font-display text-6xl">
                      {player.name.charAt(0)}
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            {/* Scorecard Stats - Compact (60% of image height) */}
            <div className="flex-1 self-center">
              <div className="bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 rounded-lg p-1 shadow-xl">
                <div className="bg-gradient-to-br from-amber-300 to-amber-400 rounded-md p-3">
                  {/* Player Name Header */}
                  <div className="bg-amber-500/80 rounded-md py-1.5 px-3 mb-2 text-center">
                    <h2 className="text-xl md:text-2xl font-display font-bold tracking-wider text-white uppercase drop-shadow-md">
                      {player.name}
                    </h2>
                  </div>
                  
                  {/* Stats Table - Compact */}
                  <div className="space-y-0.5 text-xs md:text-sm">
                    <div className="flex justify-between items-center py-0.5 border-b border-amber-600/30">
                      <span className="font-bold text-amber-900 uppercase tracking-wide">Category</span>
                      <span className="font-bold text-slate-800">{player.category}</span>
                    </div>
                    <div className="flex justify-between items-center py-0.5 border-b border-amber-600/30">
                      <span className="font-bold text-amber-900 uppercase tracking-wide">Base Price</span>
                      <span className="font-bold text-slate-800">{formatCurrency(player.basePrice)}</span>
                    </div>
                    {player.facts && (
                      <>
                        {player.facts.split('.').filter(f => f.trim()).slice(0, 2).map((fact, idx) => (
                          <div key={idx} className="flex justify-between items-center py-0.5 border-b border-amber-600/30 last:border-b-0">
                            <span className="font-bold text-amber-900 uppercase tracking-wide text-[10px]">Fact {idx + 1}</span>
                            <span className="font-semibold text-slate-800 text-right text-[10px] max-w-[65%]">{fact.trim()}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Section: Bid Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white/5 rounded-xl p-6 border border-white/5 backdrop-blur-sm">
              <span className="text-sm font-tech uppercase text-primary tracking-wider block mb-2">Current Bid</span>
              <motion.div 
                key={currentBid}
                initial={{ scale: 1.2, color: "#fbbf24" }}
                animate={{ scale: 1, color: "#ffffff" }}
                className="text-5xl md:text-6xl font-display font-bold tabular-nums neon-text"
              >
                ₹ {(currentBid || 0).toLocaleString()}
              </motion.div>
            </div>

            {currentBidder && (
              <div className="flex items-center justify-between bg-primary/20 rounded-lg p-4 border border-primary/30 animate-pulse">
                <span className="text-sm font-tech uppercase text-primary-foreground/80">Leading Team</span>
                <span className="text-xl font-display font-bold text-white uppercase">{currentBidder.teamName || currentBidder.username}</span>
              </div>
            )}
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
