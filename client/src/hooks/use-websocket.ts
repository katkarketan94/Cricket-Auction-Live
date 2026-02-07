import { useEffect, useRef, useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { WS_EVENTS, type AuctionState, type Player } from "@shared/schema";
import { api } from "@shared/routes";
import { useToast } from "@/hooks/use-toast";
import confetti from "canvas-confetti";

interface SoldEvent {
  player: Player;
  price: number;
  winnerId: number;
}

// Use a strict singleton or context pattern for real apps, 
// but for this generation a custom hook with global state emulation is fine
// or simpler: just manage connection inside the hook.

export function useAuctionSocket() {
  const [isConnected, setIsConnected] = useState(false);
  const [auctionState, setAuctionState] = useState<AuctionState | null>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [lastSoldEvent, setLastSoldEvent] = useState<SoldEvent | null>(null);
  const [timerSettings, setTimerSettings] = useState({ initialTimer: 60, postBidTimer: 40 });
  const socketRef = useRef<WebSocket | null>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const fireConfetti = () => {
    const duration = 3000;
    const end = Date.now() + duration;
    
    const frame = () => {
      confetti({
        particleCount: 7,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.7 },
        colors: ['#FFD700', '#FFA500', '#FF4500', '#00FF00', '#00BFFF'],
      });
      confetti({
        particleCount: 7,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.7 },
        colors: ['#FFD700', '#FFA500', '#FF4500', '#00FF00', '#00BFFF'],
      });
      
      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    };
    frame();
  };

  const connect = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setIsConnected(true);
      ws.send(JSON.stringify({ type: WS_EVENTS.ADMIN_ACTION, payload: { action: 'GET_TIMER_SETTINGS' } }));
    };

    ws.onclose = () => {
      setIsConnected(false);
      // Try reconnect after 2s
      setTimeout(connect, 2000);
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        
        switch (message.type) {
          case WS_EVENTS.AUCTION_STATE:
            setAuctionState(message.payload);
            break;
          
          case WS_EVENTS.TIMER_UPDATE:
            setAuctionState(prev => prev ? { ...prev, timer: message.payload.timer } : null);
            break;
            
          case WS_EVENTS.BID:
          case WS_EVENTS.ADMIN_ACTION:
            // These might trigger UI updates or toasts if needed
            // But usually the state update follows immediately
            break;
        }
        
        // Invalidate queries if something major happened (like a player sold)
        if (message.type === 'REFRESH_DATA') {
           queryClient.invalidateQueries({ queryKey: [api.players.list.path] });
           queryClient.invalidateQueries({ queryKey: [api.users.list.path] });
        }
        
        if (message.type === 'DEBUG_STATUS') {
          setDebugMode(message.payload.enabled);
          toast({
            title: message.payload.enabled ? "Debug Mode ON" : "Debug Mode OFF",
            description: message.payload.enabled ? "Auto-cycling players" : "Manual control restored",
          });
        }
        
        if (message.type === 'TIMER_SETTINGS') {
          setTimerSettings(message.payload);
        }

        if (message.type === 'SOLD_ANIMATION') {
          const soldEvent = message.payload as SoldEvent;
          setLastSoldEvent(soldEvent);
          fireConfetti();
          toast({
            title: `${soldEvent.player.name} SOLD!`,
            description: `Sold for ₹${soldEvent.price.toLocaleString('en-IN')}`,
          });
        }

      } catch (err) {
        console.error("Failed to parse WS message", err);
      }
    };

    socketRef.current = ws;
  }, [queryClient]);

  useEffect(() => {
    connect();
    return () => {
      socketRef.current?.close();
    };
  }, [connect]);

  const sendBid = (amount: number, bidderId: number) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: WS_EVENTS.BID,
        payload: { amount, bidderId }
      }));
    } else {
      toast({
        title: "Connection Lost",
        description: "Cannot place bid. Trying to reconnect...",
        variant: "destructive"
      });
    }
  };

  const adminAction = (action: string, payload?: any) => {
     if (socketRef.current?.readyState === WebSocket.OPEN) {
      // Map frontend action names to backend expected names
      const actionMap: Record<string, string> = {
        'start_player': 'START_PLAYER',
        'sold': 'SOLD',
        'unsold': 'UNSOLD',
        'pause': 'PAUSE_RESUME',
        'resume': 'PAUSE_RESUME',
        'toggle_debug': 'TOGGLE_DEBUG',
        'reset_auction': 'RESET_AUCTION',
        'toggle_steal_mode': 'TOGGLE_STEAL_MODE',
      };
      const backendAction = actionMap[action] || action.toUpperCase();
      
      socketRef.current.send(JSON.stringify({
        type: WS_EVENTS.ADMIN_ACTION,
        payload: { action: backendAction, ...payload }
      }));
    }
  };

  // Alias for captain power actions
  const sendAdminAction = adminAction;

  const sendFakeBid = (amount: number, bidderId: number) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'FAKE_BID',
        payload: { amount, bidderId }
      }));
    }
  };

  const sendSealedBid = (amount: number, bidderId: number) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'SEALED_BID',
        payload: { amount, bidderId }
      }));
    }
  };

  const sendRelievePlayer = (captainId: number, playerId: number) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({
        type: 'RELIEVE_PLAYER',
        payload: { captainId, playerId }
      }));
    }
  };

  return {
    isConnected,
    auctionState,
    debugMode,
    lastSoldEvent,
    timerSettings,
    sendBid,
    sendFakeBid,
    sendSealedBid,
    sendRelievePlayer,
    adminAction,
    sendAdminAction,
  };
}
