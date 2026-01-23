import { User, Player } from "@shared/schema";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface TeamStatsProps {
  teams: User[];
  players?: Player[];
  currentBidderId?: number | null;
}

const INITIAL_PURSE = 1000000; // ₹10,00,000

const formatCurrencyAbsolute = (amount: number) => {
  return `₹${amount.toLocaleString('en-IN')}`;
};

export function TeamStats({ teams, players = [], currentBidderId }: TeamStatsProps) {
  // Only show captains (role = captain)
  const captains = teams.filter(u => u.role === 'captain');
  
  // Get squad for a team (VCs first, then by sold price descending)
  const getTeamSquad = (teamId: number) => {
    return players
      .filter(p => p.soldToUserId === teamId && p.status === 'sold')
      .sort((a, b) => {
        // VCs (soldPrice null) come first
        if (a.soldPrice === null && b.soldPrice !== null) return -1;
        if (a.soldPrice !== null && b.soldPrice === null) return 1;
        // Then sort by soldPrice descending
        return (b.soldPrice || 0) - (a.soldPrice || 0);
      });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 w-full">
      {captains.map((team) => {
        const isLeading = team.id === currentBidderId;
        const pursePercentage = (team.purse / INITIAL_PURSE) * 100;

        return (
          <Card 
            key={team.id} 
            className={`
              relative overflow-hidden border transition-all duration-300
              ${isLeading 
                ? 'bg-primary/20 border-primary shadow-[0_0_20px_rgba(59,130,246,0.3)] transform scale-105 z-10' 
                : 'bg-secondary/40 border-white/5 hover:bg-secondary/60'
              }
            `}
          >
            <div className="p-4 space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <h4 className="font-display text-xl uppercase tracking-wide text-white">
                    {team.teamName || team.username}
                  </h4>
                  <p className="text-xs text-muted-foreground font-tech uppercase">Purse Remaining</p>
                </div>
                {isLeading && (
                  <span className="animate-pulse flex h-3 w-3 rounded-full bg-primary shadow-[0_0_8px_#3b82f6]"></span>
                )}
              </div>

              <div className="space-y-1">
                <div className="text-2xl font-display font-bold text-accent">
                  {formatCurrencyAbsolute(team.purse)}
                </div>
                <Progress value={pursePercentage} className="h-1.5 bg-white/10" indicatorClassName="bg-accent" />
              </div>

              {/* Squad List */}
              {getTeamSquad(team.id).length > 0 && (
                <div className="pt-2 border-t border-white/10">
                  <p className="text-xs text-muted-foreground font-tech uppercase mb-1">Squad</p>
                  <div className="space-y-0.5">
                    {getTeamSquad(team.id).map(player => (
                      <p key={player.id} className="text-sm text-white/80 font-medium">
                        {player.soldPrice === null && <span className="text-purple-400">(VC) </span>}
                        {player.name} {player.soldPrice ? `(${player.soldPrice.toLocaleString('en-IN')})` : ''}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
