import express from 'express';
import { randomUUID } from 'crypto';
import { 
  createInstructorSession,
  getInstructorSession,
  getInstructorSessions,
  updateSessionStatus,
  updateSessionGameRoom,
  deactivateAllInstructorSessions,
  InstructorStudentSession,
  getActiveSessions,
  getActiveSessionByGameRoomId,
  ActiveSessionWithInstructor
} from './database';
import { authenticateToken, AuthenticatedRequest } from './auth';
import { initializeGameForSession } from './socketUtils';

const router = express.Router();

// Input validation interfaces - no data required from instructor
interface CreateSessionRequest {
  // No fields required - all IDs auto-generated
}

interface UpdateSessionStatusRequest {
  status: 'pending' | 'active' | 'completed' | 'cancelled';
}

interface UpdateGameRoomRequest {
  gameRoomId: string;
}

// Middleware to check if user is instructor
function requireInstructor(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): void {
  if (req.user?.userType !== 'instructor') {
    res.status(403).json({ error: 'Access denied. Instructor role required.' });
    return;
  }
  next();
}

// Middleware to check if user is student
function requireStudent(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction): void {
  if (req.user?.userType !== 'student') {
    res.status(403).json({ error: 'Access denied. Student role required.' });
    return;
  }
  next();
}

// STUDENT ENDPOINTS - Get active sessions

// Get all active sessions (for students)
router.get('/active', authenticateToken, requireStudent, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const activeSessions = await getActiveSessions();

    res.json({
      message: 'Active sessions retrieved successfully',
      sessions: activeSessions.map(session => ({
        id: session.id,
        instructorId: session.instructor_id,
        instructor: {
          username: session.instructor_username,
          email: session.instructor_email,
          firstName: session.instructor_first_name,
          lastName: session.instructor_last_name
        },
        gameRoomId: session.game_room_id,
        meetingId: session.meeting_id,
        status: session.status,
        notes: session.notes,
        createdAt: session.created_at,
        updatedAt: session.updated_at
      }))
    });
    return;

  } catch (error) {
    console.error('Get active sessions error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Get active session by gameRoomId (for students to join)
router.get('/active/game-room/:gameRoomId', authenticateToken, requireStudent, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { gameRoomId } = req.params;

    const session = await getActiveSessionByGameRoomId(gameRoomId);
    
    if (!session) {
      res.status(404).json({ error: 'Active session not found for this game room' });
      return;
    }

    res.json({
      message: 'Active session retrieved successfully',
      session: {
        id: session.id,
        instructorId: session.instructor_id,
        instructor: {
          username: session.instructor_username,
          email: session.instructor_email,
          firstName: session.instructor_first_name,
          lastName: session.instructor_last_name
        },
        gameRoomId: session.game_room_id,
        meetingId: session.meeting_id,
        status: session.status,
        notes: session.notes,
        createdAt: session.created_at,
        updatedAt: session.updated_at
      }
    });
    return;

  } catch (error) {
    console.error('Get active session by gameRoomId error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// INSTRUCTOR ENDPOINTS

// Create a new instructor session
router.post('/', authenticateToken, requireInstructor, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const instructorId = req.user!.userId.toString();

    // Deactivate all previous sessions for this instructor
    await deactivateAllInstructorSessions(instructorId);

    // Generate proper UUIDs for gameRoomId and meetingId
    const gameRoomId = randomUUID();
    const meetingId = randomUUID();

    // Create the session with generated IDs
    const session = await createInstructorSession(
      instructorId,
      gameRoomId,
      meetingId,
      'Session created via API', // notes
      instructorId
    );

    // Initialize chess game for this session's game room
    initializeGameForSession(gameRoomId);

    res.status(201).json({
      message: 'Session created successfully',
      session: {
        id: session.id,
        instructorId: session.instructor_id,
        gameRoomId: session.game_room_id,
        meetingId: session.meeting_id,
        status: session.status,
        notes: session.notes,
        createdAt: session.created_at,
        updatedAt: session.updated_at
      }
    });
    return;

  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Get all sessions for the authenticated instructor
router.get('/', authenticateToken, requireInstructor, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const instructorId = req.user!.userId.toString();
    const sessions = await getInstructorSessions(instructorId);

    res.json({
      message: 'Sessions retrieved successfully',
      sessions: sessions.map(session => ({
        id: session.id,
        instructorId: session.instructor_id,
        gameRoomId: session.game_room_id,
        meetingId: session.meeting_id,
        status: session.status,
        notes: session.notes,
        createdAt: session.created_at,
        updatedAt: session.updated_at
      }))
    });
    return;

  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Get a specific session by ID
router.get('/:sessionId', authenticateToken, requireInstructor, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { sessionId } = req.params;
    const instructorId = req.user!.userId.toString();

    const session = await getInstructorSession(sessionId);
    
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    // Check if the session belongs to the authenticated instructor
    if (session.instructor_id !== instructorId) {
      res.status(403).json({ error: 'Access denied. Session does not belong to you.' });
      return;
    }

    res.json({
      message: 'Session retrieved successfully',
      session: {
        id: session.id,
        instructorId: session.instructor_id,
        gameRoomId: session.game_room_id,
        meetingId: session.meeting_id,
        status: session.status,
        notes: session.notes,
        createdAt: session.created_at,
        updatedAt: session.updated_at
      }
    });
    return;

  } catch (error) {
    console.error('Get session error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Update session status
router.patch('/:sessionId/status', authenticateToken, requireInstructor, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { sessionId } = req.params;
    const { status }: UpdateSessionStatusRequest = req.body;
    const instructorId = req.user!.userId.toString();

    // Validate status
    if (!['pending', 'active', 'completed', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid status. Must be one of: pending, active, completed, cancelled' });
      return;
    }

    // Check if session exists and belongs to instructor
    const existingSession = await getInstructorSession(sessionId);
    if (!existingSession) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    if (existingSession.instructor_id !== instructorId) {
      res.status(403).json({ error: 'Access denied. Session does not belong to you.' });
      return;
    }

    // Update the status
    const updatedSession = await updateSessionStatus(sessionId, status);

    res.json({
      message: 'Session status updated successfully',
      session: {
        id: updatedSession!.id,
        instructorId: updatedSession!.instructor_id,
        gameRoomId: updatedSession!.game_room_id,
        meetingId: updatedSession!.meeting_id,
        status: updatedSession!.status,
        notes: updatedSession!.notes,
        createdAt: updatedSession!.created_at,
        updatedAt: updatedSession!.updated_at
      }
    });
    return;

  } catch (error) {
    console.error('Update session status error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Update session game room
router.patch('/:sessionId/game-room', authenticateToken, requireInstructor, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { sessionId } = req.params;
    const { gameRoomId }: UpdateGameRoomRequest = req.body;
    const instructorId = req.user!.userId.toString();

    // Check if session exists and belongs to instructor
    const existingSession = await getInstructorSession(sessionId);
    if (!existingSession) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }

    if (existingSession.instructor_id !== instructorId) {
      res.status(403).json({ error: 'Access denied. Session does not belong to you.' });
      return;
    }

    // Update the game room
    const updatedSession = await updateSessionGameRoom(sessionId, gameRoomId);

    res.json({
      message: 'Session game room updated successfully',
      session: {
        id: updatedSession!.id,
        instructorId: updatedSession!.instructor_id,
        gameRoomId: updatedSession!.game_room_id,
        meetingId: updatedSession!.meeting_id,
        status: updatedSession!.status,
        notes: updatedSession!.notes,
        createdAt: updatedSession!.created_at,
        updatedAt: updatedSession!.updated_at
      }
    });
    return;

  } catch (error) {
    console.error('Update session game room error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

export default router;
