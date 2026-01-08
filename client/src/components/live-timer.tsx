import { motion } from "framer-motion";

interface LiveTimerProps {
  seconds: number;
}

export function LiveTimer({ seconds }: LiveTimerProps) {
  // Color logic: Green > 10, Yellow > 5, Red <= 5
  const getColor = (s: number) => {
    if (s > 15) return "text-emerald-400";
    if (s > 5) return "text-yellow-400";
    return "text-red-500 animate-pulse";
  };

  return (
    <div className="flex flex-col items-center justify-center p-4">
      <div className="text-xs uppercase tracking-widest text-muted-foreground mb-1 font-tech">Time Remaining</div>
      <motion.div
        key={seconds}
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className={`text-6xl md:text-8xl font-display font-bold tabular-nums ${getColor(seconds)} drop-shadow-lg`}
      >
        {seconds}
      </motion.div>
    </div>
  );
}
