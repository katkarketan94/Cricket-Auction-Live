import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupAuth } from "./auth";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { WS_EVENTS, type AuctionState } from "@shared/schema";
import { registerObjectStorageRoutes } from "./replit_integrations/object_storage";

// In-memory auction state
let auctionState: AuctionState = {
  activePlayer: null,
  currentBid: 0,
  currentBidderId: null,
  timer: 0,
  isPaused: true,
  playersSoldCount: 0,
  blockedCaptainId: null,
  stealModeActive: false,
  adminNotification: null,
  secondHighestBid: 0,
  secondHighestBidderId: null,
  fakeBidActive: false,
  fakeBidCaptainId: null,
  sealedBidActive: false,
  sealedBidCaptainId: null,
  sealedBidAmount: null,
  sealedBidCaptainName: null,
  reliefPendingCaptainId: null,
  reliefPendingCaptainName: null,
  reliefExcludePlayerId: null,
  salarySneezeCaptainId: null,
  salarySneezeCaptainName: null,
  salarySneezeRoundsLeft: 0,
};

// DEBUG MODE: Auto-cycle through players for testing
let DEBUG_AUTO_ADVANCE = false;
let INITIAL_TIMER_SECONDS = 60;
let POST_BID_TIMER_SECONDS = 40;

// Broadcast helper
function broadcast(wss: WebSocketServer, type: string, payload: any) {
  const message = JSON.stringify({ type, payload });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Auto-start next available player (for debug mode)
async function autoStartNextPlayer(wss: WebSocketServer) {
  const players = await storage.getAllPlayers();
  const nextPlayer = players.find(p => p.status === 'waiting' || p.status === 'unsold');
  
  if (nextPlayer) {
    await storage.updatePlayerStatus(nextPlayer.id, 'current');
    auctionState = {
      activePlayer: nextPlayer,
      currentBid: 0,
      currentBidderId: null,
      timer: INITIAL_TIMER_SECONDS,
      isPaused: false,
      playersSoldCount: auctionState.playersSoldCount,
      blockedCaptainId: null,
      stealModeActive: auctionState.stealModeActive,
      adminNotification: null,
      secondHighestBid: 0,
      secondHighestBidderId: null,
      fakeBidActive: false,
      fakeBidCaptainId: null,
      sealedBidActive: false,
      sealedBidCaptainId: null,
      sealedBidAmount: null,
      sealedBidCaptainName: null,
      reliefPendingCaptainId: null,
      reliefPendingCaptainName: null,
      reliefExcludePlayerId: null,
      salarySneezeCaptainId: auctionState.salarySneezeCaptainId,
      salarySneezeCaptainName: auctionState.salarySneezeCaptainName,
      salarySneezeRoundsLeft: auctionState.salarySneezeRoundsLeft,
    };
    broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
    broadcast(wss, 'REFRESH_DATA', {});
    console.log(`[DEBUG] Auto-started player: ${nextPlayer.name}`);
  } else {
    console.log("[DEBUG] No more players to auction");
  }
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Seed Data
  await seed();

  // Setup Auth (Passport)
  setupAuth(app);

  // Setup Object Storage routes
  registerObjectStorageRoutes(app);

  // === API Routes ===
  
  app.get(api.players.list.path, async (_req, res) => {
    const players = await storage.getAllPlayers();
    res.json(players);
  });

  app.get(api.users.list.path, async (_req, res) => {
    const users = await storage.getAllUsers();
    res.json(users);
  });

  app.get(api.players.get.path, async (req, res) => {
    const player = await storage.getPlayer(Number(req.params.id));
    if (!player) return res.status(404).json({ message: "Player not found" });
    res.json(player);
  });

  // Admin: Update player image
  app.patch('/api/players/:id/image', async (req, res) => {
    if (!req.isAuthenticated() || !(req.user as any)?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    const playerId = Number(req.params.id);
    const { imageUrl } = req.body;
    
    const player = await storage.getPlayer(playerId);
    if (!player) return res.status(404).json({ message: "Player not found" });
    
    const updated = await storage.updatePlayerImage(playerId, imageUrl);
    
    // Broadcast refresh to update all clients
    broadcast(wss, 'REFRESH_DATA', {});
    
    res.json(updated);
  });

  // Admin: Update sold player details (price and team)
  app.patch('/api/players/:id/sold', async (req, res) => {
    if (!req.isAuthenticated() || !(req.user as any)?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    const playerId = Number(req.params.id);
    const { newPrice, newTeamId } = req.body;
    
    const player = await storage.getPlayer(playerId);
    if (!player) return res.status(404).json({ message: "Player not found" });
    if (player.status !== 'sold') return res.status(400).json({ message: "Player is not sold" });
    
    const updated = await storage.updateSoldPlayerDetails(
      playerId, 
      newPrice, 
      newTeamId, 
      player.soldToUserId, 
      player.soldPrice
    );
    
    // Broadcast refresh to update all clients
    broadcast(wss, 'REFRESH_DATA', {});
    
    res.json(updated);
  });

  // Admin: Assign vice captain to a team (no price)
  app.post('/api/players/:id/vice-captain', async (req, res) => {
    if (!req.isAuthenticated() || !(req.user as any)?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    const playerId = Number(req.params.id);
    const { captainId } = req.body;
    
    if (!captainId) {
      return res.status(400).json({ message: "Captain ID is required" });
    }
    
    const player = await storage.getPlayer(playerId);
    if (!player) return res.status(404).json({ message: "Player not found" });
    
    // Only allow assignment for available, waiting, or unsold players
    const allowedStatuses = ['available', 'waiting', 'unsold'];
    if (!allowedStatuses.includes(player.status)) {
      return res.status(400).json({ message: `Cannot assign player with status '${player.status}'` });
    }
    
    // Prevent assigning the current active player
    if (auctionState.activePlayer?.id === playerId) {
      return res.status(400).json({ message: "Cannot assign the currently active auction player" });
    }
    
    const captain = await storage.getUser(captainId);
    if (!captain || captain.role !== 'captain') {
      return res.status(400).json({ message: "Invalid captain" });
    }
    
    const updated = await storage.assignViceCaptain(playerId, captainId);
    
    // Update auction state and broadcast
    auctionState.playersSoldCount++;
    broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
    broadcast(wss, 'REFRESH_DATA', {});
    
    res.json(updated);
  });

  // Admin: Assign player to a team with price
  app.post('/api/players/:id/assign', async (req, res) => {
    if (!req.isAuthenticated() || !(req.user as any)?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    const playerId = Number(req.params.id);
    const { captainId, price } = req.body;
    
    if (!captainId || price === undefined || price === null) {
      return res.status(400).json({ message: "Captain ID and price are required" });
    }
    
    const player = await storage.getPlayer(playerId);
    if (!player) return res.status(404).json({ message: "Player not found" });
    
    // Only allow assignment for available, waiting, or unsold players
    const allowedStatuses = ['available', 'waiting', 'unsold'];
    if (!allowedStatuses.includes(player.status)) {
      return res.status(400).json({ message: `Cannot assign player with status '${player.status}'` });
    }
    
    // Prevent assigning the current active player
    if (auctionState.activePlayer?.id === playerId) {
      return res.status(400).json({ message: "Cannot assign the currently active auction player" });
    }
    
    const captain = await storage.getUser(captainId);
    if (!captain || captain.role !== 'captain') {
      return res.status(400).json({ message: "Invalid captain" });
    }
    
    // Check if captain can afford
    if (captain.purse < price) {
      return res.status(400).json({ message: "Team cannot afford this player" });
    }
    
    const updated = await storage.assignPlayerToTeam(playerId, captainId, price);
    
    // Update auction state and broadcast
    auctionState.playersSoldCount++;
    broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
    broadcast(wss, 'REFRESH_DATA', {});
    
    res.json(updated);
  });

  // === WebSocket Server ===
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Auction Timer Loop
  setInterval(async () => {
    if (!auctionState.isPaused && auctionState.timer > 0 && auctionState.activePlayer) {
      auctionState.timer--;
      
      // Broadcast timer update every second
      broadcast(wss, WS_EVENTS.TIMER_UPDATE, { timer: auctionState.timer });

      if (auctionState.timer === 0) {
        // Timer expired - pause auction and wait for admin to click Sold/Unsold
        auctionState.isPaused = true;
        broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
      }
    }
  }, 1000);

  // DEBUG: Auto-start first player after 5 seconds
  if (DEBUG_AUTO_ADVANCE) {
    setTimeout(() => autoStartNextPlayer(wss), 5000);
  }

  wss.on('connection', (ws) => {
    // Send initial state on connection
    ws.send(JSON.stringify({ type: WS_EVENTS.AUCTION_STATE, payload: auctionState }));

    ws.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        // Handle Bids (From Captains)
        if (message.type === WS_EVENTS.BID) {
          const { amount, bidderId } = message.payload;
          
          // Validation
          if (!auctionState.activePlayer || auctionState.isPaused || auctionState.timer === 0) return;
          if (amount <= auctionState.currentBid) return; // Bid must be higher
          
          // Check if bidder is blocked by STOP power
          if (auctionState.blockedCaptainId === bidderId) {
            console.log(`[STOP] Captain ${bidderId} is blocked from bidding`);
            return;
          }
          
          // SALARY SNEEZE: Affected captain must bid 3x increment (min ₹15,000)
          if (auctionState.salarySneezeCaptainId === bidderId && auctionState.salarySneezeRoundsLeft > 0) {
            const minIncrement = 15000;
            const requiredMinBid = auctionState.currentBid + minIncrement;
            if (amount < requiredMinBid) {
              console.log(`[SALARY SNEEZE] Captain ${bidderId} must bid at least ${requiredMinBid} (3x increment, min 15000)`);
              return;
            }
          }
          
          // Check if bidder has funds
          const bidder = await storage.getUser(bidderId);
          if (!bidder || bidder.purse < amount) return;

          // Track second-highest bid (before updating current bid)
          if (auctionState.currentBidderId && auctionState.currentBidderId !== bidderId) {
            auctionState.secondHighestBid = auctionState.currentBid;
            auctionState.secondHighestBidderId = auctionState.currentBidderId;
          }

          // Update State
          auctionState.currentBid = amount;
          auctionState.currentBidderId = bidderId;
          auctionState.timer = POST_BID_TIMER_SECONDS; // Reset timer on new bid (Broadcast style)
          
          // Clear fake bid flag if someone else bids over the fake bid
          if (auctionState.fakeBidActive && auctionState.fakeBidCaptainId !== bidderId) {
            auctionState.fakeBidActive = false;
            auctionState.adminNotification = null;
          }
          
          // Check if bid exceeds sealed bid amount - void the sealed bid
          if (auctionState.sealedBidActive && auctionState.sealedBidAmount && amount > auctionState.sealedBidAmount) {
            // Sealed bid is voided - bid went too high
            const sealedCaptainId = auctionState.sealedBidCaptainId;
            if (sealedCaptainId) {
              await storage.clearSealedBid(sealedCaptainId);
            }
            auctionState.sealedBidActive = false;
            auctionState.sealedBidCaptainId = null;
            auctionState.sealedBidAmount = null;
            auctionState.adminNotification = `SEALED BID VOIDED - Bid exceeded ${auctionState.sealedBidCaptainName}'s sealed amount!`;
            auctionState.sealedBidCaptainName = null;
            console.log(`[SEALED BID] Voided - current bid ${amount} exceeds sealed amount`);
          }
          
          // Broadcast new state
          broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
        }
        
        // Handle FAKE BID from captain
        if (message.type === 'FAKE_BID') {
          const { bidderId, amount } = message.payload;
          
          // Validation
          if (!auctionState.activePlayer || auctionState.isPaused || auctionState.timer === 0) return;
          if (amount <= auctionState.currentBid) return;
          
          const bidder = await storage.getUser(bidderId);
          if (!bidder || !bidder.hasFakeBid || bidder.fakeBidCount >= 2) return;
          
          // Track second-highest bid (before updating current bid)
          if (auctionState.currentBidderId && auctionState.currentBidderId !== bidderId) {
            auctionState.secondHighestBid = auctionState.currentBid;
            auctionState.secondHighestBidderId = auctionState.currentBidderId;
          }
          
          // Mark fake bid as used
          await storage.useFakeBid(bidderId);
          
          // Update state - bid appears normal to others
          auctionState.currentBid = amount;
          auctionState.currentBidderId = bidderId;
          auctionState.timer = POST_BID_TIMER_SECONDS;
          auctionState.fakeBidActive = true;
          auctionState.fakeBidCaptainId = bidderId;
          auctionState.adminNotification = `FAKE BID by ${bidder.teamName || bidder.username}!`;
          
          console.log(`[FAKE BID] Captain ${bidder.teamName} placed fake bid of ${amount}`);
          
          // Broadcast new state (admin will see notification)
          broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          broadcast(wss, 'REFRESH_DATA', {});
        }

        // Handle SEALED BID - Captain places a secret max bid
        if (message.type === 'SEALED_BID') {
          const { bidderId, amount } = message.payload;
          if (!auctionState.activePlayer) return;
          
          const bidder = await storage.getUser(bidderId);
          if (!bidder || !bidder.hasSealedBid || bidder.sealedBidUsed) return;
          
          // Validate bid amount (must be more than current bid and within purse)
          if (amount <= auctionState.currentBid || amount > bidder.purse) return;
          
          // Store the sealed bid in database
          await storage.placeSealedBid(bidderId, amount, auctionState.activePlayer.id);
          
          // Update auction state (only admin sees this info)
          auctionState.sealedBidActive = true;
          auctionState.sealedBidCaptainId = bidderId;
          auctionState.sealedBidAmount = amount;
          auctionState.sealedBidCaptainName = bidder.teamName || bidder.username;
          auctionState.adminNotification = `SEALED BID placed by ${bidder.teamName || bidder.username}!`;
          
          console.log(`[SEALED BID] Captain ${bidder.teamName} placed sealed bid of ${amount}`);
          
          broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          broadcast(wss, 'REFRESH_DATA', {});
        }

        // Handle Admin Actions
        if (message.type === WS_EVENTS.ADMIN_ACTION) {
          const { action, playerId } = message.payload;

          if (action === 'SET_TIMERS') {
            const { initialTimer, postBidTimer } = message.payload;
            if (initialTimer && typeof initialTimer === 'number' && initialTimer >= 10 && initialTimer <= 120) {
              INITIAL_TIMER_SECONDS = initialTimer;
            }
            if (postBidTimer && typeof postBidTimer === 'number' && postBidTimer >= 10 && postBidTimer <= 120) {
              POST_BID_TIMER_SECONDS = postBidTimer;
            }
            console.log(`[ADMIN] Timers updated: Initial=${INITIAL_TIMER_SECONDS}s, PostBid=${POST_BID_TIMER_SECONDS}s`);
            broadcast(wss, 'TIMER_SETTINGS', { initialTimer: INITIAL_TIMER_SECONDS, postBidTimer: POST_BID_TIMER_SECONDS });
          }
          else if (action === 'GET_TIMER_SETTINGS') {
            ws.send(JSON.stringify({ type: 'TIMER_SETTINGS', payload: { initialTimer: INITIAL_TIMER_SECONDS, postBidTimer: POST_BID_TIMER_SECONDS } }));
          }
          else if (action === 'START_PLAYER') {
            // Block starting next auction if relief is pending
            if (auctionState.reliefPendingCaptainId) {
              console.log(`[BLOCKED] Cannot start auction - ${auctionState.reliefPendingCaptainName} must relieve a player first`);
              broadcast(wss, 'ADMIN_ERROR', { 
                message: `Cannot start auction - ${auctionState.reliefPendingCaptainName} must relieve a player first!` 
              });
              return;
            }
            
            const player = await storage.getPlayer(playerId);
            if (player) {
              await storage.updatePlayerStatus(player.id, 'current');
              auctionState = {
                activePlayer: player,
                currentBid: 0,
                currentBidderId: null,
                timer: INITIAL_TIMER_SECONDS,
                isPaused: false,
                playersSoldCount: auctionState.playersSoldCount,
                blockedCaptainId: null,
                stealModeActive: auctionState.stealModeActive,
                adminNotification: null,
                secondHighestBid: 0,
                secondHighestBidderId: null,
                fakeBidActive: false,
                fakeBidCaptainId: null,
                sealedBidActive: false,
                sealedBidCaptainId: null,
                sealedBidAmount: null,
                sealedBidCaptainName: null,
                reliefPendingCaptainId: null,
                reliefPendingCaptainName: null,
                reliefExcludePlayerId: null,
                salarySneezeCaptainId: auctionState.salarySneezeCaptainId,
                salarySneezeCaptainName: auctionState.salarySneezeCaptainName,
                salarySneezeRoundsLeft: auctionState.salarySneezeRoundsLeft,
              };
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'REFRESH_DATA', {}); 
            }
          }
          else if (action === 'TOGGLE_DEBUG') {
            DEBUG_AUTO_ADVANCE = !DEBUG_AUTO_ADVANCE;
            broadcast(wss, 'DEBUG_STATUS', { enabled: DEBUG_AUTO_ADVANCE });
            if (DEBUG_AUTO_ADVANCE && !auctionState.activePlayer) {
              setTimeout(() => autoStartNextPlayer(wss), 2000);
            }
          } 
          else if (action === 'SOLD') {
            if (auctionState.activePlayer && auctionState.currentBidderId) {
              const soldPlayer = auctionState.activePlayer;
              let soldPrice = auctionState.currentBid;
              const winnerId = auctionState.currentBidderId;
              
              // Check if winner has discount shocker
              const winner = await storage.getUser(winnerId);
              let discountApplied = false;
              let discountRefund = 0;
              if (winner && winner.hasDiscount) {
                // Fixed ₹20,000 refund (not applied to player price)
                discountRefund = 20000;
                discountApplied = true;
                // Remove the discount token (it's been used)
                await storage.clearDiscountShocker(winnerId);
                broadcast(wss, 'DISCOUNT_APPLIED', { 
                  captainId: winnerId, 
                  originalPrice: soldPrice,
                  refundAmount: discountRefund,
                  playerName: soldPlayer.name
                });
              }
              
              // 1. Deduct full price from winner, then add back discount refund if applicable
              if (winner) {
                const newPurse = winner.purse - soldPrice + discountRefund;
                await storage.updateUserPurse(winner.id, newPurse);
              }

              // 2. Mark player sold at FULL price (discount doesn't affect recorded price)
              await storage.updatePlayerStatus(soldPlayer.id, 'sold', soldPrice, winnerId);
              
              // 3. Check for Shocker and grant to winner
              let reliefRequired = false;
              if (soldPlayer.hasShocker && soldPlayer.shockerType && winner) {
                // For relieve shocker, check if captain has other players to relieve
                if (soldPlayer.shockerType === 'relieve') {
                  const captainPlayers = await storage.getAllPlayers();
                  const ownedPlayers = captainPlayers.filter(p => p.soldToUserId === winnerId && p.id !== soldPlayer.id);
                  if (ownedPlayers.length > 0) {
                    reliefRequired = true;
                  }
                }
                
                await storage.grantShocker(winnerId, soldPlayer.shockerType);
                broadcast(wss, 'SHOCKER_REVEALED', { 
                  playerId: soldPlayer.id, 
                  shockerType: soldPlayer.shockerType,
                  winnerId 
                });
              }

              // Handle SALARY SNEEZE: Set up 3 rounds of penalty for the winner
              let newSalarySneezeCaptainId = auctionState.salarySneezeCaptainId;
              let newSalarySneezeCaptainName = auctionState.salarySneezeCaptainName;
              let newSalarySneezeRoundsLeft = auctionState.salarySneezeRoundsLeft;
              
              if (soldPlayer.shockerType === 'salary_sneeze') {
                newSalarySneezeCaptainId = winnerId;
                newSalarySneezeCaptainName = winner?.teamName || winner?.username || null;
                newSalarySneezeRoundsLeft = 3;
                console.log(`[SALARY SNEEZE] Captain ${newSalarySneezeCaptainName} must bid 3x increment for next 3 lots`);
              } else if (newSalarySneezeRoundsLeft > 0) {
                // Decrement rounds for any sold player (but not for the shocker player itself)
                newSalarySneezeRoundsLeft = Math.max(0, newSalarySneezeRoundsLeft - 1);
                if (newSalarySneezeRoundsLeft === 0) {
                  newSalarySneezeCaptainId = null;
                  newSalarySneezeCaptainName = null;
                  console.log(`[SALARY SNEEZE] Penalty expired for captain`);
                } else {
                  console.log(`[SALARY SNEEZE] ${newSalarySneezeRoundsLeft} rounds left for ${newSalarySneezeCaptainName}`);
                }
              }

              // 3. Reset state and increment sold count
              let notification = null;
              if (reliefRequired) {
                notification = `${winner?.teamName || winner?.username} must RELIEVE a player!`;
              } else if (soldPlayer.shockerType === 'salary_sneeze') {
                notification = `SALARY SNEEZE! ${winner?.teamName || winner?.username} must bid 3x increment for next 3 lots!`;
              }
              
              auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
                playersSoldCount: auctionState.playersSoldCount + 1,
                blockedCaptainId: null,
                stealModeActive: auctionState.stealModeActive,
                adminNotification: notification,
                secondHighestBid: 0,
                secondHighestBidderId: null,
                fakeBidActive: false,
                fakeBidCaptainId: null,
                sealedBidActive: false,
                sealedBidCaptainId: null,
                sealedBidAmount: null,
                sealedBidCaptainName: null,
                reliefPendingCaptainId: reliefRequired ? winnerId : null,
                reliefPendingCaptainName: reliefRequired ? (winner?.teamName || winner?.username || null) : null,
                reliefExcludePlayerId: reliefRequired ? soldPlayer.id : null,
                salarySneezeCaptainId: newSalarySneezeCaptainId,
                salarySneezeCaptainName: newSalarySneezeCaptainName,
                salarySneezeRoundsLeft: newSalarySneezeRoundsLeft,
              };
              
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'SOLD_ANIMATION', { player: soldPlayer, price: soldPrice, winnerId });
              broadcast(wss, 'REFRESH_DATA', {});
              
              // DEBUG: Auto-start next player after 3 seconds
              if (DEBUG_AUTO_ADVANCE) {
                setTimeout(() => autoStartNextPlayer(wss), 3000);
              }
            }
          }
          else if (action === 'UNSOLD') {
            if (auctionState.activePlayer) {
              await storage.updatePlayerStatus(auctionState.activePlayer.id, 'unsold');
              auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
                playersSoldCount: auctionState.playersSoldCount,
                blockedCaptainId: null,
                stealModeActive: auctionState.stealModeActive,
                adminNotification: null,
                secondHighestBid: 0,
                secondHighestBidderId: null,
                fakeBidActive: false,
                fakeBidCaptainId: null,
                sealedBidActive: false,
                sealedBidCaptainId: null,
                sealedBidAmount: null,
                sealedBidCaptainName: null,
                reliefPendingCaptainId: null,
                reliefPendingCaptainName: null,
                reliefExcludePlayerId: null,
                salarySneezeCaptainId: auctionState.salarySneezeCaptainId,
                salarySneezeCaptainName: auctionState.salarySneezeCaptainName,
                salarySneezeRoundsLeft: auctionState.salarySneezeRoundsLeft,
              };
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'REFRESH_DATA', {});
              
              // DEBUG: Auto-start next player after 3 seconds
              if (DEBUG_AUTO_ADVANCE) {
                setTimeout(() => autoStartNextPlayer(wss), 3000);
              }
            }
          }
          else if (action === 'PAUSE_RESUME') {
            auctionState.isPaused = !auctionState.isPaused;
            broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          }
          else if (action === 'RESET_AUCTION') {
            // Reset all players and team purses
            await storage.resetAuction();
            auctionState = {
              activePlayer: null,
              currentBid: 0,
              currentBidderId: null,
              timer: 0,
              isPaused: true,
              playersSoldCount: 0,
              blockedCaptainId: null,
              stealModeActive: false,
              adminNotification: null,
              secondHighestBid: 0,
              secondHighestBidderId: null,
              fakeBidActive: false,
              fakeBidCaptainId: null,
              sealedBidActive: false,
              sealedBidCaptainId: null,
              sealedBidAmount: null,
              sealedBidCaptainName: null,
              reliefPendingCaptainId: null,
              reliefPendingCaptainName: null,
              reliefExcludePlayerId: null,
              salarySneezeCaptainId: null,
              salarySneezeCaptainName: null,
              salarySneezeRoundsLeft: 0,
            };
            broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
            broadcast(wss, 'REFRESH_DATA', {});
          }
          // POWER: STOP - Block a captain from bidding on current player
          else if (action === 'STOP_CAPTAIN') {
            const { blockerId, targetCaptainId } = message.payload;
            const blocker = await storage.getUser(blockerId);
            const target = await storage.getUser(targetCaptainId);
            if (blocker && target && !blocker.stopUsed && auctionState.activePlayer) {
              // Mark STOP as used
              await storage.updateUserStopUsed(blockerId, true);
              auctionState.blockedCaptainId = targetCaptainId;
              auctionState.adminNotification = `${blocker.teamName || blocker.username} blocked ${target.teamName || target.username}`;
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'POWER_USED', { power: 'STOP', blockerId, targetCaptainId, blockerName: blocker.teamName || blocker.username, targetName: target.teamName || target.username });
              broadcast(wss, 'REFRESH_DATA', {});
            }
          }
          // ADMIN: Toggle Steal Mode
          else if (action === 'TOGGLE_STEAL_MODE') {
            auctionState.stealModeActive = !auctionState.stealModeActive;
            auctionState.adminNotification = auctionState.stealModeActive ? 'STEAL MODE ACTIVATED' : 'STEAL MODE DEACTIVATED';
            broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          }
          // POWER: STEAL - Steal a sold player (requires stealModeActive)
          else if (action === 'STEAL_PLAYER') {
            const { stealerId, playerId } = message.payload;
            const stealer = await storage.getUser(stealerId);
            const player = await storage.getPlayer(playerId);
            
            // VCs (soldPrice null) cannot be stolen
            if (stealer && player && !stealer.stealUsed && player.status === 'sold' && player.soldPrice !== null && auctionState.stealModeActive) {
              const originalOwnerId = player.soldToUserId;
              const stealCost = Math.max((player.soldPrice || 0) - 25000, 0);
              const compensation = stealCost;
              
              // Check stealer can afford
              if (stealer.purse < stealCost) {
                return; // Can't afford steal
              }
              
              // Deduct from stealer
              await storage.updateUserPurse(stealerId, stealer.purse - stealCost);
              // Compensate original owner
              if (originalOwnerId) {
                const originalOwner = await storage.getUser(originalOwnerId);
                if (originalOwner) {
                  await storage.updateUserPurse(originalOwnerId, originalOwner.purse + compensation);
                }
              }
              // Transfer player ownership and update sold price to steal cost
              await storage.updatePlayerSoldTo(playerId, stealerId, stealCost);
              // Mark STEAL as used
              await storage.updateUserStealUsed(stealerId, true);
              
              auctionState.adminNotification = `${stealer.teamName || stealer.username} stole ${player.name}!`;
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'POWER_USED', { power: 'STEAL', stealerId, playerId, originalOwnerId, stealerName: stealer.teamName || stealer.username, playerName: player.name });
              broadcast(wss, 'REFRESH_DATA', {});
            }
          }
          // ADMIN: Forfeit fake bid - sell to second highest bidder
          else if (action === 'FORFEIT_FAKE_BID') {
            if (auctionState.fakeBidActive && auctionState.activePlayer && auctionState.secondHighestBidderId) {
              const soldPlayer = auctionState.activePlayer;
              const soldPrice = auctionState.secondHighestBid;
              const winnerId = auctionState.secondHighestBidderId;
              
              const winner = await storage.getUser(winnerId);
              if (!winner) return;
              
              // 1. Update player status
              await storage.updatePlayerStatus(soldPlayer.id, 'sold', soldPrice, winnerId);
              
              // 2. Deduct price from winner's purse
              await storage.updateUserPurse(winnerId, winner.purse - soldPrice);
              
              // 3. Check for Shocker and grant to winner
              if (soldPlayer.hasShocker && soldPlayer.shockerType) {
                await storage.grantShocker(winnerId, soldPlayer.shockerType);
                broadcast(wss, 'SHOCKER_REVEALED', { 
                  playerId: soldPlayer.id, 
                  shockerType: soldPlayer.shockerType,
                  winnerId 
                });
              }
              
              // 4. Reset state
              auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
                playersSoldCount: auctionState.playersSoldCount + 1,
                blockedCaptainId: null,
                stealModeActive: auctionState.stealModeActive,
                adminNotification: `Fake bid forfeited! Player sold to second bidder.`,
                secondHighestBid: 0,
                secondHighestBidderId: null,
                fakeBidActive: false,
                fakeBidCaptainId: null,
                sealedBidActive: false,
                sealedBidCaptainId: null,
                sealedBidAmount: null,
                sealedBidCaptainName: null,
                reliefPendingCaptainId: null,
                reliefPendingCaptainName: null,
                reliefExcludePlayerId: null,
                salarySneezeCaptainId: auctionState.salarySneezeCaptainId,
                salarySneezeCaptainName: auctionState.salarySneezeCaptainName,
                salarySneezeRoundsLeft: auctionState.salarySneezeRoundsLeft,
              };
              
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'SOLD_ANIMATION', { player: soldPlayer, price: soldPrice, winnerId });
              broadcast(wss, 'REFRESH_DATA', {});
            }
          }
          // ADMIN: REVEAL SEALED BID - Sell player to sealed bidder at their sealed amount
          else if (action === 'REVEAL_SEALED_BID') {
            if (auctionState.activePlayer && auctionState.sealedBidActive && auctionState.sealedBidCaptainId && auctionState.sealedBidAmount) {
              const soldPlayer = auctionState.activePlayer;
              const soldPrice = auctionState.sealedBidAmount;
              const winnerId = auctionState.sealedBidCaptainId;
              
              // 1. Deduct money from sealed bidder
              const winner = await storage.getUser(winnerId);
              if (winner) {
                await storage.updateUserPurse(winner.id, winner.purse - soldPrice);
              }
              
              // 2. Mark player sold at sealed bid amount
              await storage.updatePlayerStatus(soldPlayer.id, 'sold', soldPrice, winnerId);
              
              // 3. Clear sealed bid from database
              await storage.clearSealedBid(winnerId);
              
              // 4. Check for Shocker and grant to winner
              if (soldPlayer.hasShocker && soldPlayer.shockerType && winner) {
                await storage.grantShocker(winnerId, soldPlayer.shockerType);
                broadcast(wss, 'SHOCKER_REVEALED', { 
                  playerId: soldPlayer.id, 
                  shockerType: soldPlayer.shockerType,
                  winnerId 
                });
              }
              
              // 5. Reset state
              auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
                playersSoldCount: auctionState.playersSoldCount + 1,
                blockedCaptainId: null,
                stealModeActive: auctionState.stealModeActive,
                adminNotification: `SEALED BID REVEALED! Player sold to ${auctionState.sealedBidCaptainName} at sealed price!`,
                secondHighestBid: 0,
                secondHighestBidderId: null,
                fakeBidActive: false,
                fakeBidCaptainId: null,
                sealedBidActive: false,
                sealedBidCaptainId: null,
                sealedBidAmount: null,
                sealedBidCaptainName: null,
                reliefPendingCaptainId: null,
                reliefPendingCaptainName: null,
                reliefExcludePlayerId: null,
                salarySneezeCaptainId: auctionState.salarySneezeCaptainId,
                salarySneezeCaptainName: auctionState.salarySneezeCaptainName,
                salarySneezeRoundsLeft: auctionState.salarySneezeRoundsLeft,
              };
              
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'SOLD_ANIMATION', { player: soldPlayer, price: soldPrice, winnerId });
              broadcast(wss, 'SEALED_BID_REVEALED', { captainName: winner?.teamName || winner?.username, amount: soldPrice });
              broadcast(wss, 'REFRESH_DATA', {});
              
              console.log(`[SEALED BID] Revealed - Player ${soldPlayer.name} sold to ${winner?.teamName} for ${soldPrice}`);
            }
          }
        }

        // Handle RELIEVE_PLAYER action from captain
        if (message.type === 'RELIEVE_PLAYER') {
          const { captainId, playerId } = message.payload;
          
          // Verify this is the captain who needs to relieve
          if (auctionState.reliefPendingCaptainId !== captainId) {
            console.log(`[RELIEVE] Rejected - Captain ${captainId} is not the one who needs to relieve`);
            return;
          }
          
          // Verify the player belongs to this captain
          const player = await storage.getPlayer(playerId);
          const captain = await storage.getUser(captainId);
          
          if (!player || player.soldToUserId !== captainId) {
            console.log(`[RELIEVE] Rejected - Player ${playerId} doesn't belong to captain ${captainId}`);
            return;
          }
          
          // Cannot relieve the shocker player itself (the player that triggered the relief)
          if (playerId === auctionState.reliefExcludePlayerId) {
            console.log(`[RELIEVE] Rejected - Cannot relieve the shocker player ${playerId}`);
            return;
          }
          
          // Cannot relieve VCs (soldPrice null)
          if (player.soldPrice === null) {
            console.log(`[RELIEVE] Rejected - Cannot relieve vice captain ${playerId}`);
            return;
          }
          
          // Relieve the player (put back into auction pool without refund)
          await storage.relievePlayer(playerId);
          
          // Clear the relieve token from captain
          await storage.clearRelieveShocker(captainId);
          
          // Clear the relief pending state
          auctionState.reliefPendingCaptainId = null;
          auctionState.reliefPendingCaptainName = null;
          auctionState.reliefExcludePlayerId = null;
          auctionState.adminNotification = `${captain?.teamName || captain?.username} relieved ${player.name}! Player is back in auction pool.`;
          
          broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          broadcast(wss, 'PLAYER_RELIEVED', { 
            playerId, 
            playerName: player.name, 
            captainId, 
            captainName: captain?.teamName || captain?.username 
          });
          broadcast(wss, 'REFRESH_DATA', {});
          
          console.log(`[RELIEVE] ${captain?.teamName} relieved ${player.name} - player back in pool`);
        }

      } catch (e) {
        console.error("WS Message Error", e);
      }
    });
  });

  return httpServer;
}

// Seed Function
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt);

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

export async function seed() {
  const existingUsers = await storage.getAllUsers();
  if (existingUsers.length === 0) {
    const adminPwd = await hashPassword("password123");
    const captainPwd = await hashPassword("q123");
    
    // Create Admin
    await storage.createUser({ username: "admin", password: adminPwd, role: "admin", isAdmin: true, purse: 0 });

    // Create 4 Captains
    await storage.createUser({ username: "shaurya", password: captainPwd, role: "captain", teamName: "Shaurya M", purse: 1000000 });
    await storage.createUser({ username: "rahul", password: captainPwd, role: "captain", teamName: "Rahul J", purse: 1000000 });
    await storage.createUser({ username: "nikhil", password: captainPwd, role: "captain", teamName: "Nikhil B", purse: 1000000 });
    await storage.createUser({ username: "ritoban", password: captainPwd, role: "captain", teamName: "Ritoban B", purse: 1000000 });

    // Create Players - Only 3 star players with images
    const playersList = [
      { name: "Virat Kohli", category: "Batsman", basePrice: 20000, imageUrl: "/player-images/virat-kohli.png" },
      { name: "Rohit Sharma", category: "Batsman", basePrice: 20000, imageUrl: "/player-images/rohit-sharma.png" },
      { name: "Jasprit Bumrah", category: "Bowler", basePrice: 20000, imageUrl: "/player-images/jasprit-bumrah.png" },
    ];

    for (const p of playersList) {
      await storage.createPlayer(p);
    }
    console.log("Database seeded!");
  }
}
