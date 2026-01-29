import { users, players, type User, type InsertUser, type Player, type InsertPlayer } from "@shared/schema";
import { db } from "./db";
import { eq, sql } from "drizzle-orm";

import session from "express-session";
import connectPg from "connect-pg-simple";
import { pool } from "./db";

const PostgresSessionStore = connectPg(session);

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserPurse(id: number, newPurse: number): Promise<User>;
  getAllUsers(): Promise<User[]>; // For leaderboards

  getPlayer(id: number): Promise<Player | undefined>;
  getAllPlayers(): Promise<Player[]>;
  createPlayer(player: InsertPlayer): Promise<Player>;
  updatePlayerStatus(id: number, status: string, soldPrice?: number, soldToId?: number): Promise<Player>;
  updateSoldPlayerDetails(playerId: number, newPrice: number, newTeamId: number, oldTeamId: number | null, oldPrice: number | null): Promise<Player>;
  assignViceCaptain(playerId: number, captainId: number): Promise<Player>; // Assign player to team without price
  assignPlayerToTeam(playerId: number, captainId: number, price: number): Promise<Player>; // Assign player to team with price
  resetAuction(): Promise<void>; // For testing/reset
  
  sessionStore: session.Store;
}

export class DatabaseStorage implements IStorage {
  sessionStore: session.Store;

  constructor() {
    this.sessionStore = new PostgresSessionStore({
      pool,
      createTableIfMissing: true,
    });
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUserPurse(id: number, newPurse: number): Promise<User> {
    const [user] = await db.update(users)
      .set({ purse: newPurse })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(users.id);
  }

  async getPlayer(id: number): Promise<Player | undefined> {
    const [player] = await db.select().from(players).where(eq(players.id, id));
    return player;
  }

  async getAllPlayers(): Promise<Player[]> {
    // Order by auctionOrder first (nulls last), then by id as fallback
    return await db.select().from(players).orderBy(players.auctionOrder, players.id);
  }

  async createPlayer(player: InsertPlayer): Promise<Player> {
    const [newPlayer] = await db.insert(players).values(player).returning();
    return newPlayer;
  }

  async updatePlayerStatus(id: number, status: "waiting" | "current" | "sold" | "unsold" | "available", soldPrice?: number, soldToId?: number): Promise<Player> {
    const [updated] = await db.update(players)
      .set({ 
        status, 
        soldPrice: soldPrice || null, 
        soldToUserId: soldToId || null 
      })
      .where(eq(players.id, id))
      .returning();
    return updated;
  }

  async updatePlayerImage(playerId: number, imageUrl: string): Promise<Player> {
    const [updated] = await db.update(players)
      .set({ imageUrl })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async updateSoldPlayerDetails(playerId: number, newPrice: number, newTeamId: number, oldTeamId: number | null, oldPrice: number | null): Promise<Player> {
    // Refund old team if changing teams
    if (oldTeamId && oldTeamId !== newTeamId && oldPrice) {
      const oldTeam = await this.getUser(oldTeamId);
      if (oldTeam) {
        await this.updateUserPurse(oldTeamId, oldTeam.purse + oldPrice);
      }
    }
    
    // Adjust old team's purse for price difference if same team
    if (oldTeamId === newTeamId && oldPrice) {
      const team = await this.getUser(oldTeamId);
      if (team) {
        const priceDiff = oldPrice - newPrice;
        await this.updateUserPurse(oldTeamId, team.purse + priceDiff);
      }
    }
    
    // Deduct from new team if changing teams
    if (oldTeamId !== newTeamId) {
      const newTeam = await this.getUser(newTeamId);
      if (newTeam) {
        await this.updateUserPurse(newTeamId, newTeam.purse - newPrice);
      }
    }
    
    // Update player
    const [updated] = await db.update(players)
      .set({ 
        soldPrice: newPrice, 
        soldToUserId: newTeamId 
      })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async assignViceCaptain(playerId: number, captainId: number): Promise<Player> {
    // Assign player to team as vice captain (no price deducted)
    const [updated] = await db.update(players)
      .set({ 
        status: 'sold',
        soldPrice: null, // No price for vice captains
        soldToUserId: captainId 
      })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async assignPlayerToTeam(playerId: number, captainId: number, price: number): Promise<Player> {
    // Deduct price from captain's purse
    const captain = await this.getUser(captainId);
    if (captain) {
      await this.updateUserPurse(captainId, captain.purse - price);
    }
    
    // Assign player to team with price
    const [updated] = await db.update(players)
      .set({ 
        status: 'sold',
        soldPrice: price,
        soldToUserId: captainId 
      })
      .where(eq(players.id, playerId))
      .returning();
    return updated;
  }

  async resetAuction(): Promise<void> {
    // Reset all players to available (preserve shocker configurations)
    await db.update(players).set({ 
      status: 'available', 
      soldPrice: null, 
      soldToUserId: null,
    });
    // Reset all purses and powers
    await db.update(users).set({ 
      purse: 1000000,
      stealUsed: false,
      stopUsed: false,
      blockedForPlayerId: null,
      hasFakeBid: false,
      fakeBidCount: 0,
      hasSealedBid: false,
      sealedBidUsed: false,
      sealedBidAmount: null,
      sealedBidPlayerId: null,
      hasDiscount: false,
      salarySneezeRounds: 0,
      hasRelieve: false,
    }).where(eq(users.role, 'captain'));
  }

  // Power functions
  async updateUserStopUsed(id: number, used: boolean): Promise<User> {
    const [user] = await db.update(users)
      .set({ stopUsed: used })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async updateUserStealUsed(id: number, used: boolean): Promise<User> {
    const [user] = await db.update(users)
      .set({ stealUsed: used })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async updatePlayerSoldTo(playerId: number, newOwnerId: number, newSoldPrice?: number): Promise<Player> {
    const updateData: any = { soldToUserId: newOwnerId };
    if (newSoldPrice !== undefined) {
      updateData.soldPrice = newSoldPrice;
    }
    const [player] = await db.update(players)
      .set(updateData)
      .where(eq(players.id, playerId))
      .returning();
    return player;
  }

  // Shocker functions
  async grantShocker(userId: number, shockerType: string): Promise<User> {
    const updates: any = {};
    if (shockerType === 'fake_bid') {
      updates.hasFakeBid = true;
    } else if (shockerType === 'sealed_bid') {
      updates.hasSealedBid = true;
    } else if (shockerType === 'discount') {
      updates.hasDiscount = true;
    } else if (shockerType === 'salary_sneeze') {
      updates.salarySneezeRounds = 3;
    } else if (shockerType === 'relieve') {
      updates.hasRelieve = true;
    }
    const [user] = await db.update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async clearDiscountShocker(userId: number): Promise<User> {
    const [user] = await db.update(users)
      .set({ hasDiscount: false })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async useFakeBid(userId: number): Promise<User> {
    // Increment fake bid count (max 2 uses)
    const currentUser = await this.getUser(userId);
    const newCount = (currentUser?.fakeBidCount || 0) + 1;
    const [user] = await db.update(users)
      .set({ fakeBidCount: newCount })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async placeSealedBid(userId: number, amount: number, playerId: number): Promise<User> {
    const [user] = await db.update(users)
      .set({ 
        sealedBidUsed: true,
        sealedBidAmount: amount,
        sealedBidPlayerId: playerId
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async clearSealedBid(userId: number): Promise<User> {
    const [user] = await db.update(users)
      .set({ 
        sealedBidAmount: null,
        sealedBidPlayerId: null
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  // Relieve player - put back into auction pool without refund
  async relievePlayer(playerId: number): Promise<Player> {
    const [player] = await db.update(players)
      .set({ 
        status: 'available',
        soldPrice: null,
        soldToUserId: null
      })
      .where(eq(players.id, playerId))
      .returning();
    return player;
  }

  // Clear relieve token after use
  async clearRelieveShocker(userId: number): Promise<User> {
    const [user] = await db.update(users)
      .set({ hasRelieve: false })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }
}

export const storage = new DatabaseStorage();
