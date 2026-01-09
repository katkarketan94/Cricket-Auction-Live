import { pgTable, text, serial, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role", { enum: ["admin", "captain"] }).notNull(), // 'admin' or 'captain'
  teamName: text("team_name"),
  purse: integer("purse").default(100000).notNull(),
  isAdmin: boolean("is_admin").default(false).notNull(),
});

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(), // Batsman, Bowler, All-rounder, Wicket-keeper
  basePrice: integer("base_price").notNull(),
  status: text("status", { enum: ["waiting", "current", "sold", "unsold", "available"] }).default("available").notNull(),
  soldPrice: integer("sold_price"),
  soldToUserId: integer("sold_to_user_id").references(() => users.id),
  imageUrl: text("image_url"),
  facts: text("facts"), // Interesting facts about the player shown during auction
});

// === SCHEMAS ===

export const insertUserSchema = createInsertSchema(users).omit({ id: true });
export const insertPlayerSchema = createInsertSchema(players).omit({ id: true });

// === EXPLICIT TYPES ===

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type Player = typeof players.$inferSelect;
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;

// Request Types
export type LoginRequest = { username: string; password: string };

// WebSocket Types
export const WS_EVENTS = {
  BID: 'bid',
  TIMER_UPDATE: 'timer_update',
  AUCTION_STATE: 'auction_state', // Full state update
  ADMIN_ACTION: 'admin_action',   // Start, Stop, Sold
} as const;

export type AuctionState = {
  activePlayer: Player | null;
  currentBid: number;
  currentBidderId: number | null;
  timer: number;
  isPaused: boolean;
};
