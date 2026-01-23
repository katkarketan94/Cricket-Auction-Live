import { pgTable, text, serial, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// === TABLE DEFINITIONS ===

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  role: text("role", { enum: ["admin", "captain"] }).notNull(),
  teamName: text("team_name"),
  purse: integer("purse").default(1000000).notNull(),
  isAdmin: boolean("is_admin").default(false).notNull(),
  // Power: STEAL - can steal a sold player after player 10
  stealUsed: boolean("steal_used").default(false).notNull(),
  // Power: STOP - can block a rival captain from bidding
  stopUsed: boolean("stop_used").default(false).notNull(),
  blockedForPlayerId: integer("blocked_for_player_id"),
  // Shocker: FAKE BID - one fake bid that doesn't reduce purse
  hasFakeBid: boolean("has_fake_bid").default(false).notNull(),
  fakeBidUsed: boolean("fake_bid_used").default(false).notNull(),
  // Shocker: SEALED BID - hidden max bid
  hasSealedBid: boolean("has_sealed_bid").default(false).notNull(),
  sealedBidUsed: boolean("sealed_bid_used").default(false).notNull(),
  sealedBidAmount: integer("sealed_bid_amount"),
  sealedBidPlayerId: integer("sealed_bid_player_id"),
  // Shocker: NEXT PLAYER DISCOUNT - 20000 off next purchase
  hasDiscount: boolean("has_discount").default(false).notNull(),
  // Shocker: SALARY CAP SNEEZE - 15000 increment for 3 players
  salarySneezeRounds: integer("salary_sneeze_rounds").default(0).notNull(),
  // Shocker: RELIEVE - release a player from squad
  hasRelieve: boolean("has_relieve").default(false).notNull(),
});

export const players = pgTable("players", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  basePrice: integer("base_price").notNull(),
  status: text("status", { enum: ["waiting", "current", "sold", "unsold", "available"] }).default("available").notNull(),
  soldPrice: integer("sold_price"),
  soldToUserId: integer("sold_to_user_id").references(() => users.id),
  imageUrl: text("image_url"),
  facts: text("facts"),
  // Shocker system
  hasShocker: boolean("has_shocker").default(false).notNull(),
  shockerType: text("shocker_type", { enum: ["discount", "fake_bid", "sealed_bid", "relieve", "salary_sneeze"] }),
  auctionOrder: integer("auction_order"), // Track auction sequence for "after 10 players" rule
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
  playersSoldCount: number; // Track how many players sold for STEAL availability
  blockedCaptainId: number | null; // Captain blocked by STOP power for current player
  stealModeActive: boolean; // Admin-controlled: when true, captains can steal sold players
  adminNotification: string | null; // Notification message to display on admin dashboard
  secondHighestBid: number; // Track second highest bid for fake bid forfeit
  secondHighestBidderId: number | null; // Track second highest bidder
  fakeBidActive: boolean; // Whether current leading bid is a fake bid
  fakeBidCaptainId: number | null; // Captain who used fake bid on current auction
  // Sealed bid tracking (only admin sees details)
  sealedBidActive: boolean; // Whether there's an active sealed bid on current player
  sealedBidCaptainId: number | null; // Captain who placed sealed bid
  sealedBidAmount: number | null; // The sealed bid amount (only sent to admin)
  sealedBidCaptainName: string | null; // Captain name for admin display
  // Relief pending tracking - blocks next auction until captain relieves a player
  reliefPendingCaptainId: number | null; // Captain who must relieve a player before auction can continue
  reliefPendingCaptainName: string | null; // Captain name for display
  reliefExcludePlayerId: number | null; // Player ID that cannot be relieved (the shocker player itself)
  // Salary Sneeze tracking - captain must bid 3x increment (min 15000) for next 3 lots
  salarySneezeCaptainId: number | null;
  salarySneezeCaptainName: string | null;
  salarySneezeRoundsLeft: number;
};
