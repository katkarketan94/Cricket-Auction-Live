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

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-8 p-8 md:p-12">
          
          {/* Left Column: Image & Basic Info */}
          <div className="flex flex-col items-center justify-center space-y-6">
            <div className="relative group">
              <div className="absolute -inset-1 bg-gradient-to-r from-primary to-accent rounded-full blur opacity-25 group-hover:opacity-50 transition duration-1000"></div>
              <div className="relative w-48 h-48 md:w-64 md:h-64 rounded-full overflow-hidden border-4 border-white/10 bg-slate-800 shadow-2xl">
                {player.imageUrl ? (
                  <img src={player.imageUrl} alt={player.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-600 font-display text-6xl">
                    {player.name.charAt(0)}
                  </div>
                )}
              </div>
            </div>
            
            <div className="text-center space-y-2">
              <h2 className="text-4xl md:text-5xl font-display font-bold tracking-wider text-white uppercase drop-shadow-md">
                {player.name}
              </h2>
              <div className="flex items-center justify-center gap-2 text-primary/80 font-tech text-xl uppercase tracking-widest">
                {getRoleIcon(player.category)}
                <span>{player.category}</span>
              </div>
            </div>
          </div>

          {/* Right Column: Stats & Bid Info */}
          <div className="flex flex-col justify-center space-y-8">
            <div className="space-y-4">
              <div className="flex justify-between items-center border-b border-white/10 pb-4">
                <span className="text-muted-foreground font-tech uppercase tracking-wider">Base Price</span>
                <span className="text-2xl font-display text-white">{formatCurrency(player.basePrice)}</span>
              </div>
              
              <div className="bg-white/5 rounded-xl p-6 border border-white/5 backdrop-blur-sm">
                <span className="text-sm font-tech uppercase text-primary tracking-wider block mb-2">Current Bid</span>
                <motion.div 
                  key={currentBid}
                  initial={{ scale: 1.2, color: "#fbbf24" }}
                  animate={{ scale: 1, color: "#ffffff" }}
                  className="text-5xl md:text-7xl font-display font-bold tabular-nums neon-text"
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

            {/* Player Facts/Scorecard */}
            {player.facts && (
              <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 rounded-xl p-4 border border-amber-500/20">
                <span className="text-xs font-tech uppercase text-amber-400 tracking-wider block mb-2">Player Spotlight</span>
                <p className="text-sm text-white/90 leading-relaxed">{player.facts}</p>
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
