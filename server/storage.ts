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
    return await db.select().from(players).orderBy(players.id);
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

  async resetAuction(): Promise<void> {
    // Reset all players to available
    await db.update(players).set({ status: 'available', soldPrice: null, soldToUserId: null });
    // Reset all purses to 100000
    await db.update(users).set({ purse: 100000 }).where(eq(users.role, 'captain'));
  }
}

export const storage = new DatabaseStorage();
