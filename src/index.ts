import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { Chess } from 'chess.js';
import cors from 'cors';
import dotenv from 'dotenv';
// Database initialization removed - schema already exists
import authRoutes from './authRoutes';
import sessionRoutes from './sessionRoutes';
import { optionalAuth, AuthenticatedRequest } from './auth';
import { games, initializeGameForSession } from './socketUtils';

// Load environment variables
dotenv.config();

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Store socket roles - keyed by socket.id, value: { role: 'instructor' | 'student', gameRoomId: string }
const socketRoles = new Map<string, { role: 'instructor' | 'student', gameRoomId: string }>();

// Export io for use in other modules if needed
export { io };

// Express middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || "*",
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Authentication routes
app.use('/api/auth', authRoutes);

// Session routes
console.log('Mounting session routes...');
app.use('/api/sessions', sessionRoutes);
console.log('Session routes mounted successfully');

// Test route to verify sessions endpoint
app.get('/api/sessions/test', (req, res) => {
  res.json({ message: 'Sessions endpoint is working!' });
});

// Basic health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Chess Play Backend is running!' });
});

// Test login endpoint (without database)
app.post('/api/auth/test-login', (req, res) => {
  const { usernameOrEmail, password } = req.body;
  
  // Support both username and email for alice_instructor
  if ((usernameOrEmail === 'alice_instructor' || usernameOrEmail === 'alice@example.com') && password === 'InstrPass123!') {
    res.json({
      message: 'Login successful (test mode)',
      user: {
        id: 1,
        username: 'alice_instructor',
        email: 'alice@example.com',
        userType: 'instructor',
        createdAt: new Date().toISOString()
      },
      accessToken: 'test-access-token-' + Date.now() + '-expires-1d',
      refreshToken: 'test-refresh-token-' + Date.now() + '-expires-7d'
    });
  } else {
    res.status(401).json({ error: 'Invalid username/email or password' });
  }
});

// Test session creation endpoint (without database)
app.post('/api/sessions/test-create', (req, res) => {
  // No data required from instructor - all IDs auto-generated using instructor ID
  const instructorId = 'test-instructor-id';
  const timestamp = Date.now();
  
  // Simulate deactivating previous sessions
  console.log(`Deactivating all previous sessions for instructor: ${instructorId}`);
  
  const session = {
    id: 'test-session-' + timestamp,
    instructorId: instructorId,
    gameRoomId: `game-room-${instructorId}-${timestamp}`,
    meetingId: `meeting-${instructorId}-${timestamp}`,
    status: 'pending',
    notes: null,      // Can be added later
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  res.status(201).json({
    message: 'Session created successfully (test mode) - Previous sessions deactivated',
    session
  });
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);
  
  // Log all incoming events
  socket.onAny((eventName, ...args) => {
    console.log(`📡 [${socket.id}] Received event: ${eventName}`, args);
  });

  // Instructor joins a game room (using gameRoomId from session)
  socket.on('instructorJoin', (data: { gameRoomId: string }) => {
    const { gameRoomId } = data;
    console.log(`👨‍🏫 [${socket.id}] Instructor joining gameRoomId: ${gameRoomId}`);
    
    // Initialize game if it doesn't exist
    if (!games.has(gameRoomId)) {
      const game = new Chess();
      games.set(gameRoomId, game);
      console.log(`🎮 [${gameRoomId}] Game initialized for new session`);
    }
    
    socket.join(gameRoomId);
    socketRoles.set(socket.id, { role: 'instructor', gameRoomId });
    
    socket.emit('instructorJoined', { 
      gameRoomId, 
      fen: games.get(gameRoomId)!.fen(),
      message: 'Instructor joined successfully' 
    });
    
    // Notify students in the room that instructor joined
    socket.to(gameRoomId).emit('instructorConnected', { gameRoomId });
    
    console.log(`✅ [${socket.id}] Instructor successfully joined gameRoomId: ${gameRoomId}`);
  });

  // Student joins a game room (using gameRoomId from session)
  socket.on('studentJoin', (data: { gameRoomId: string }, callback) => {
    const { gameRoomId } = data;
    console.log(`👨‍🎓 [${socket.id}] Student joining gameRoomId: ${gameRoomId}`);
    
    // Check if game exists (should be initialized when session is created)
    if (!games.has(gameRoomId)) {
      console.log(`❌ [${socket.id}] Game room not found: ${gameRoomId}`);
      if (callback) {
        callback({ error: 'Game room not found. Session may not exist.' });
      }
      socket.emit('joinError', { error: 'Game room not found' });
      return;
    }
    
    socket.join(gameRoomId);
    socketRoles.set(socket.id, { role: 'student', gameRoomId });
    
    const game = games.get(gameRoomId)!;
    socket.emit('studentJoined', { 
      gameRoomId, 
      fen: game.fen(),
      message: 'Student joined successfully' 
    });
    
    if (callback) {
      callback({ gameRoomId, fen: game.fen() });
    }
    
    // Notify instructor that student joined
    socket.to(gameRoomId).emit('studentConnected', { 
      gameRoomId, 
      studentId: socket.id 
    });
    
    console.log(`✅ [${socket.id}] Student successfully joined gameRoomId: ${gameRoomId}`);
  });

  // Instructor makes a move - send to all students in the same game room
  socket.on('instructorMove', (data: { gameRoomId: string; move: string }) => {
    const { gameRoomId, move } = data;
    const socketRole = socketRoles.get(socket.id);
    console.log(`♟️ [${socket.id}] Instructor attempting move: ${move} in gameRoomId: ${gameRoomId}`);
    
    // Verify this socket is an instructor for this game room
    if (!socketRole || socketRole.role !== 'instructor' || socketRole.gameRoomId !== gameRoomId) {
      console.log(`❌ [${socket.id}] Unauthorized move attempt - not instructor for this game room`);
      socket.emit('moveError', { error: 'Unauthorized. Only instructor can make moves.' });
      return;
    }
    
    if (!games.has(gameRoomId)) {
      console.log(`❌ [${socket.id}] Game room not found: ${gameRoomId}`);
      socket.emit('moveError', { error: 'Game room not found' });
      return;
    }

    const game = games.get(gameRoomId)!;
    
    try {
      const result = game.move(move);
      
      if (result) {
        console.log(`✅ [${socket.id}] Move successful: ${result.san} (${result.lan})`);
        
        // Send move only to students in this game room (not to instructor)
        socket.to(gameRoomId).emit('instructorMoveMade', {
          gameRoomId,
          move: result,
          fen: game.fen(),
          turn: game.turn(),
          isGameOver: game.isGameOver(),
          isCheck: game.isCheck(),
          isCheckmate: game.isCheckmate(),
          isDraw: game.isDraw()
        });
        
        // Also send confirmation to instructor
        socket.emit('moveConfirmed', {
          gameRoomId,
          move: result,
          fen: game.fen(),
          turn: game.turn(),
          isGameOver: game.isGameOver(),
          isCheck: game.isCheck(),
          isCheckmate: game.isCheckmate(),
          isDraw: game.isDraw()
        });
        
        console.log(`📤 [${gameRoomId}] Move broadcasted to students in room`);
      } else {
        console.log(`❌ [${socket.id}] Invalid move: ${move}`);
        socket.emit('moveError', { error: 'Invalid move' });
      }
    } catch (error) {
      console.log(`❌ [${socket.id}] Move error: ${error}`);
      socket.emit('moveError', { error: 'Invalid move format' });
    }
  });

  // Get game state
  socket.on('getGameState', (gameRoomId: string, callback) => {
    console.log(`📊 [${socket.id}] Requesting game state for gameRoomId: ${gameRoomId}`);
    
    if (!games.has(gameRoomId)) {
      console.log(`❌ [${socket.id}] Game room not found: ${gameRoomId}`);
      if (callback) {
        callback({ error: 'Game room not found' });
      }
      return;
    }

    const game = games.get(gameRoomId)!;
    console.log(`✅ [${socket.id}] Game state retrieved for gameRoomId: ${gameRoomId}`);
    
    if (callback) {
      callback({
        gameRoomId,
        fen: game.fen(),
        turn: game.turn(),
        isGameOver: game.isGameOver(),
        isCheck: game.isCheck(),
        isCheckmate: game.isCheckmate(),
        isDraw: game.isDraw(),
        history: game.history()
      });
    }
  });

  // Reset game (only instructor can reset)
  socket.on('resetGame', (gameRoomId: string) => {
    const socketRole = socketRoles.get(socket.id);
    console.log(`🔄 [${socket.id}] Reset game requested for gameRoomId: ${gameRoomId}`);
    
    if (!socketRole || socketRole.role !== 'instructor' || socketRole.gameRoomId !== gameRoomId) {
      console.log(`❌ [${socket.id}] Unauthorized reset attempt - not instructor for this game room`);
      socket.emit('resetError', { error: 'Unauthorized. Only instructor can reset game.' });
      return;
    }
    
    if (!games.has(gameRoomId)) {
      console.log(`❌ [${socket.id}] Game room not found: ${gameRoomId}`);
      socket.emit('resetError', { error: 'Game room not found' });
      return;
    }

    const game = new Chess();
    games.set(gameRoomId, game);
    
    // Notify all students in the room
    io.to(gameRoomId).emit('gameReset', { gameRoomId, fen: game.fen() });
    console.log(`✅ [${socket.id}] Game reset successful for gameRoomId: ${gameRoomId}`);
  });

  // Leave game room
  socket.on('leaveGameRoom', (gameRoomId: string) => {
    const socketRole = socketRoles.get(socket.id);
    console.log(`🚪 [${socket.id}] Leaving gameRoomId: ${gameRoomId} (role: ${socketRole?.role || 'unknown'})`);
    
    socket.leave(gameRoomId);
    socketRoles.delete(socket.id);
    
    if (socketRole?.role === 'instructor') {
      socket.to(gameRoomId).emit('instructorLeft', { gameRoomId });
      console.log(`👨‍🏫 [${gameRoomId}] Instructor left, notifying students`);
    } else if (socketRole?.role === 'student') {
      socket.to(gameRoomId).emit('studentLeft', { gameRoomId, studentId: socket.id });
      console.log(`👨‍🎓 [${gameRoomId}] Student left, notifying instructor`);
    }
    
    console.log(`✅ [${socket.id}] Successfully left gameRoomId: ${gameRoomId}`);
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
    
    const socketRole = socketRoles.get(socket.id);
    if (socketRole) {
      const { role, gameRoomId } = socketRole;
      console.log(`👋 [${socket.id}] Disconnecting ${role} from gameRoomId: ${gameRoomId}`);
      
      if (role === 'instructor') {
        socket.to(gameRoomId).emit('instructorDisconnected', { gameRoomId });
        console.log(`👨‍🏫 [${gameRoomId}] Instructor disconnected, notifying students`);
      } else {
        socket.to(gameRoomId).emit('studentDisconnected', { gameRoomId, studentId: socket.id });
        console.log(`👨‍🎓 [${gameRoomId}] Student disconnected, notifying instructor`);
      }
      
      socketRoles.delete(socket.id);
      
      // Clean up empty games (optional - you may want to keep games for a while)
      const room = io.sockets.adapter.rooms.get(gameRoomId);
      if (!room || room.size === 0) {
        games.delete(gameRoomId);
        console.log(`🧹 [${gameRoomId}] Cleaned up empty game room`);
      } else {
        console.log(`👥 [${gameRoomId}] Game room still has ${room.size} participants`);
      }
    } else {
      console.log(`❓ [${socket.id}] Disconnected without known role`);
    }
  });
});

// Start the server
async function startServer() {
  try {
    server.listen(PORT, () => {
      console.log(`Chess Play Backend running on port ${PORT}`);
      console.log(`Health check available at http://localhost:${PORT}/health`);
      console.log(`Authentication API available at http://localhost:${PORT}/api/auth`);
      console.log(`Session API available at http://localhost:${PORT}/api/sessions`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Process terminated');
  });
});
