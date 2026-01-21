# replit.md

## Overview

This is a real-time internal cricket auction web application designed for company events, inspired by the IPL player auction experience. The platform enables live bidding on cricket players with dramatic, data-dense visuals suitable for large screen displays during live events.

The system supports 4 captains who bid on 30-40 players using virtual currency (₹100,000 starting purse), with an admin/auctioneer controlling the auction flow. Special "Power" mechanics include STEAL (take a sold player), STOP (block a rival from bidding), and various SHOCKER random abilities.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state
- **Styling**: Tailwind CSS with shadcn/ui component library (New York style)
- **Animations**: Framer Motion for dramatic number transitions and player card animations
- **Real-time Updates**: WebSocket connection for live auction state synchronization
- **Build Tool**: Vite with custom Replit plugins for development

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **API Design**: RESTful endpoints defined in shared/routes.ts with Zod validation
- **Authentication**: Passport.js with local strategy, session-based auth using express-session
- **Real-time**: Native WebSocket server (ws package) for bidding and auction state broadcasts
- **Password Security**: Scrypt hashing with timing-safe comparison

### Data Storage
- **Database**: PostgreSQL via Drizzle ORM
- **Schema Location**: shared/schema.ts (shared between frontend and backend)
- **Session Storage**: PostgreSQL-backed sessions via connect-pg-simple
- **Migrations**: Drizzle Kit with `db:push` command

### Key Design Patterns
- **Shared Types**: Schema and route definitions in /shared directory used by both client and server
- **In-Memory Auction State**: Active auction state maintained in server memory, broadcast via WebSocket
- **Role-Based Access**: Admin (auctioneer) controls auction flow; Captains place bids
- **Debug Mode**: Auto-advance feature for testing auction flow

### Project Structure
```
client/           # React frontend
├── src/
│   ├── components/   # UI components (shadcn/ui + custom)
│   ├── hooks/        # Custom hooks (auth, websocket, data fetching)
│   ├── pages/        # Route pages (home, login, captain/admin dashboards)
│   └── lib/          # Utilities and query client
server/           # Express backend
├── routes.ts     # API routes and WebSocket handling
├── storage.ts    # Database operations
├── auth.ts       # Authentication setup
└── db.ts         # Database connection
shared/           # Shared code
├── schema.ts     # Drizzle schema definitions
└── routes.ts     # API route contracts with Zod
```

## External Dependencies

### Database
- **PostgreSQL**: Primary database, connection via DATABASE_URL environment variable
- **Drizzle ORM**: Type-safe database queries and schema management

### Authentication
- **express-session**: Session management
- **connect-pg-simple**: PostgreSQL session store
- **passport / passport-local**: Authentication strategy

### Real-time Communication
- **ws**: WebSocket server for live auction updates

### UI Components
- **@radix-ui/***: Headless UI primitives (20+ components)
- **shadcn/ui**: Pre-styled component library built on Radix
- **framer-motion**: Animation library
- **lucide-react**: Icon library
- **canvas-confetti**: Celebration effects when players are sold

### Build & Development
- **Vite**: Frontend build tool with React plugin
- **esbuild**: Server bundling for production
- **tsx**: TypeScript execution for development