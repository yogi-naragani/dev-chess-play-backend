# Dev Chess Play Backend

TypeScript backend for the Dev Chess Play application with real-time multiplayer chess using Socket.IO and chess.js.

## Features

- Real-time multiplayer chess games using Socket.IO
- Chess game logic powered by chess.js
- TypeScript for type safety and better development experience
- Express.js for REST API endpoints
- Game state management and validation
- Support for multiple concurrent games

## Getting Started

### Prerequisites

- Node.js (version 16.0.0 or higher)
- npm (comes with Node.js)

### Installation

1. Clone or download this project
2. Navigate to the project directory:
   ```bash
   cd dev-chess-play-backend
   ```

3. Install dependencies:
   ```bash
   npm install
   ```

4. Set up environment variables:
   ```bash
   cp env.example .env
   ```
   
   Edit `.env` file with your configuration:
   ```env
   # Database Configuration
   DATABASE_URL=postgresql://postgres:[YOUR_PASSWORD]@db.qphixnoleqwrvqwaakuj.supabase.co:5432/postgres
   
   # JWT Configuration
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   JWT_REFRESH_SECRET=your-super-secret-refresh-key-change-this-in-production
   JWT_EXPIRES_IN=15m
   JWT_REFRESH_EXPIRES_IN=7d
   
   # Server Configuration
   PORT=3000
   NODE_ENV=development
   
   # CORS Configuration
   CORS_ORIGIN=*
   ```

### Running the Project

- **Build the TypeScript code:**
  ```bash
  npm run build
  ```

- **Start the application (production):**
  ```bash
  npm start
  ```

- **Run in development mode:**
  ```bash
  npm run dev
  ```

- **Run in development mode with auto-restart:**
  ```bash
  npm run dev:watch
  ```

### Project Structure

```
dev-chess-play-backend/
├── src/
│   └── index.ts        # Main TypeScript entry point
├── dist/               # Compiled JavaScript output
├── package.json        # Project configuration and dependencies
├── tsconfig.json       # TypeScript configuration
├── .gitignore         # Git ignore rules
└── README.md          # Project documentation
```

### Available Scripts

- `npm run build` - Compile TypeScript to JavaScript
- `npm start` - Run the compiled application
- `npm run dev` - Run in development mode with ts-node
- `npm run dev:watch` - Run in development mode with auto-restart
- `npm test` - Run tests (currently not implemented)

## API Endpoints

### REST API

- `GET /health` - Health check endpoint

### Authentication API (`/api/auth`)

#### User Registration
- `POST /api/auth/register` - Register a new user
  ```json
  {
    "username": "string (3-50 chars, alphanumeric + underscore)",
    "email": "string (valid email)",
    "password": "string (min 6 chars)"
  }
  ```

#### User Login
- `POST /api/auth/login` - Login with email and password
  ```json
  {
    "email": "string (valid email)",
    "password": "string"
  }
  ```

#### Token Management
- `POST /api/auth/refresh` - Refresh access token using refresh token
  ```json
  {
    "refreshToken": "string"
  }
  ```

- `POST /api/auth/logout` - Logout (requires authentication)
  ```json
  {
    "refreshToken": "string (optional - if not provided, all tokens for user are invalidated)"
  }
  ```

#### User Profile
- `GET /api/auth/profile` - Get current user profile (requires authentication)
- `PUT /api/auth/profile` - Update user profile (requires authentication)
  ```json
  {
    "username": "string (optional)",
    "email": "string (optional)"
  }
  ```

### Socket.IO Events

#### Client to Server

- `createGame` - Create a new chess game
- `joinGame(gameId)` - Join an existing game
- `makeMove({ gameId, move })` - Make a chess move
- `getGameState(gameId)` - Get current game state
- `resetGame(gameId)` - Reset the game to starting position
- `leaveGame(gameId)` - Leave a game

#### Server to Client

- `gameCreated` - Game created successfully
- `gameJoined` - Successfully joined a game
- `playerJoined` - Another player joined the game
- `moveMade` - A move was made in the game
- `gameReset` - Game was reset
- `playerLeft` - A player left the game
- `moveError` - Error with move validation
- `resetError` - Error resetting game

## Dependencies

### Core Dependencies
- **chess.js** - Chess game logic and validation
- **socket.io** - Real-time bidirectional communication
- **express** - Web framework for REST API
- **typescript** - TypeScript compiler and language support
- **ts-node** - TypeScript execution for development

### Authentication Dependencies
- **jsonwebtoken** - JWT token generation and verification
- **bcryptjs** - Password hashing and verification
- **pg** - PostgreSQL database client
- **dotenv** - Environment variable management
- **cors** - Cross-Origin Resource Sharing middleware

### Development Dependencies
- **@types/node** - Node.js type definitions
- **@types/express** - Express type definitions
- **@types/jsonwebtoken** - JWT type definitions
- **@types/bcryptjs** - bcryptjs type definitions
- **@types/pg** - PostgreSQL type definitions
- **@types/cors** - CORS type definitions

## License

MIT
