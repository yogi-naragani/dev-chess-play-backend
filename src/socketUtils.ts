import { Chess } from 'chess.js';

// Store active games - keyed by gameRoomId
export const games = new Map<string, Chess>();

// Function to initialize a game for a session
export function initializeGameForSession(gameRoomId: string): void {
  if (!games.has(gameRoomId)) {
    const game = new Chess();
    games.set(gameRoomId, game);
    console.log(`Game initialized for session with gameRoomId: ${gameRoomId}`);
  }
}

