import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { setupAuth } from "./auth";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { WS_EVENTS, type AuctionState } from "@shared/schema";

// In-memory auction state
let auctionState: AuctionState = {
  activePlayer: null,
  currentBid: 0,
  currentBidderId: null,
  timer: 0,
  isPaused: true,
};

// Broadcast helper
function broadcast(wss: WebSocketServer, type: string, payload: any) {
  const message = JSON.stringify({ type, payload });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Seed Data
  await seed();

  // Setup Auth (Passport)
  setupAuth(app);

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

  // === WebSocket Server ===
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Auction Timer Loop
  setInterval(() => {
    if (!auctionState.isPaused && auctionState.timer > 0 && auctionState.activePlayer) {
      auctionState.timer--;
      
      // Broadcast timer update every second
      broadcast(wss, WS_EVENTS.TIMER_UPDATE, { timer: auctionState.timer });

      if (auctionState.timer === 0) {
        // Timer expired!
        auctionState.isPaused = true;
        // Broadcast state to show timer hit 0
        broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
      }
    }
  }, 1000);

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
          
          // Check if bidder has funds
          const bidder = await storage.getUser(bidderId);
          if (!bidder || bidder.purse < amount) return;

          // Update State
          auctionState.currentBid = amount;
          auctionState.currentBidderId = bidderId;
          auctionState.timer = 15; // Reset timer to 15s on new bid (Broadcast style)
          
          // Broadcast new state
          broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
        }

        // Handle Admin Actions
        if (message.type === WS_EVENTS.ADMIN_ACTION) {
          const { action, playerId } = message.payload;

          if (action === 'START_PLAYER') {
            const player = await storage.getPlayer(playerId);
            if (player) {
              await storage.updatePlayerStatus(player.id, 'current');
              auctionState = {
                activePlayer: player,
                currentBid: player.basePrice,
                currentBidderId: null,
                timer: 30,
                isPaused: false,
              };
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              // Also refresh player lists for everyone
              broadcast(wss, 'REFRESH_DATA', {}); 
            }
          } 
          else if (action === 'SOLD') {
            if (auctionState.activePlayer && auctionState.currentBidderId) {
              // 1. Deduct money from winner
              const winner = await storage.getUser(auctionState.currentBidderId);
              if (winner) {
                await storage.updateUserPurse(winner.id, winner.purse - auctionState.currentBid);
              }

              // 2. Mark player sold
              await storage.updatePlayerStatus(
                auctionState.activePlayer.id, 
                'sold', 
                auctionState.currentBid, 
                auctionState.currentBidderId
              );

              // 3. Reset state
              auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
              };
              
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'SOLD_ANIMATION', { 
                player: auctionState.activePlayer, 
                price: auctionState.currentBid,
                winnerId: auctionState.currentBidderId
              });
              broadcast(wss, 'REFRESH_DATA', {});
            }
          }
          else if (action === 'UNSOLD') {
            if (auctionState.activePlayer) {
              await storage.updatePlayerStatus(auctionState.activePlayer.id, 'unsold');
               // Reset state
               auctionState = {
                activePlayer: null,
                currentBid: 0,
                currentBidderId: null,
                timer: 0,
                isPaused: true,
              };
              broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
              broadcast(wss, 'REFRESH_DATA', {});
            }
          }
          else if (action === 'PAUSE_RESUME') {
            auctionState.isPaused = !auctionState.isPaused;
            broadcast(wss, WS_EVENTS.AUCTION_STATE, auctionState);
          }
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
    const pwd = await hashPassword("password123");
    
    // Create Admin
    await storage.createUser({ username: "admin", password: pwd, role: "admin", isAdmin: true, purse: 0 });

    // Create 4 Captains
    await storage.createUser({ username: "csk", password: pwd, role: "captain", teamName: "Chennai Super Kings", purse: 100000 });
    await storage.createUser({ username: "mi", password: pwd, role: "captain", teamName: "Mumbai Indians", purse: 100000 });
    await storage.createUser({ username: "rcb", password: pwd, role: "captain", teamName: "Royal Challengers", purse: 100000 });
    await storage.createUser({ username: "kkr", password: pwd, role: "captain", teamName: "Kolkata Knight Riders", purse: 100000 });

    // Create Players
    const playersList = [
      { name: "Virat Kohli", category: "Batsman", basePrice: 2000 },
      { name: "Jasprit Bumrah", category: "Bowler", basePrice: 2000 },
      { name: "MS Dhoni", category: "Wicket Keeper", basePrice: 2000 },
      { name: "Rohit Sharma", category: "Batsman", basePrice: 2000 },
      { name: "Hardik Pandya", category: "All Rounder", basePrice: 1500 },
      { name: "Ravindra Jadeja", category: "All Rounder", basePrice: 1500 },
      { name: "Rashid Khan", category: "Bowler", basePrice: 1500 },
      { name: "Suryakumar Yadav", category: "Batsman", basePrice: 1500 },
      { name: "Rishabh Pant", category: "Wicket Keeper", basePrice: 1500 },
      { name: "Shubman Gill", category: "Batsman", basePrice: 1000 },
      { name: "Mohammed Shami", category: "Bowler", basePrice: 1000 },
      { name: "KL Rahul", category: "Batsman", basePrice: 1500 },
      { name: "Trent Boult", category: "Bowler", basePrice: 1000 },
      { name: "Glenn Maxwell", category: "All Rounder", basePrice: 1500 },
      { name: "Andre Russell", category: "All Rounder", basePrice: 1500 },
    ];

    for (const p of playersList) {
      await storage.createPlayer(p);
    }
    console.log("Database seeded!");
  }
}
