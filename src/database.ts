import { Pool, PoolClient } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

export interface UserWithType {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  user_type_id: number;
  first_name: string;
  last_name: string;
  age?: number | null;
  created_at: Date;
  user_type: string;
}

export interface RefreshToken {
  id: number;
  user_id: string;
  token: string;
  expires_at: Date;
  created_at: Date;
}

export interface InstructorStudentSession {
  id: string;
  instructor_id: string;
  game_room_id: string | null;
  meeting_id: string | null;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  notes: string | null;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

// Database initialization removed - schema already exists

// User operations
export async function createUser(username: string, email: string, passwordHash: string, firstName: string, lastName: string, userTypeId: number = 2): Promise<UserWithType> {
  const client = await pool.connect();
  
  try {
    // First insert the user
    const insertResult = await client.query(
      'INSERT INTO users (username, email, password_hash, first_name, last_name, user_type_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [username, email, passwordHash, firstName, lastName, userTypeId]
    );
    
    const userId = insertResult.rows[0].id;
    
    // Then get the user with type information
    const userResult = await client.query(
      'SELECT u.*, ut.name as user_type FROM users u JOIN user_types ut ON u.user_type_id = ut.id WHERE u.id = $1',
      [userId]
    );
    
    return userResult.rows[0];
  } catch (error) {
    console.error('Error creating user:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Keep only the functions that return user with type information

export async function getUserWithTypeById(id: string): Promise<UserWithType | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT u.*, ut.name as user_type FROM users u JOIN user_types ut ON u.user_type_id = ut.id WHERE u.id = $1',
      [id]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting user with type by id:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getUserWithTypeByEmail(email: string): Promise<UserWithType | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT u.*, ut.name as user_type FROM users u JOIN user_types ut ON u.user_type_id = ut.id WHERE u.email = $1',
      [email]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting user with type by email:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getUserWithTypeByUsername(username: string): Promise<UserWithType | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT u.*, ut.name as user_type FROM users u JOIN user_types ut ON u.user_type_id = ut.id WHERE u.username = $1',
      [username]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting user with type by username:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Refresh token operations
export async function createRefreshToken(userId: string, token: string, expiresAt: Date): Promise<RefreshToken> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3) RETURNING *',
      [userId, token, expiresAt]
    );
    return result.rows[0];
  } catch (error) {
    console.error('Error creating refresh token:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getRefreshToken(token: string): Promise<RefreshToken | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT * FROM refresh_tokens WHERE token = $1 AND expires_at > CURRENT_TIMESTAMP',
      [token]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting refresh token:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteRefreshToken(token: string): Promise<void> {
  const client = await pool.connect();
  
  try {
    await client.query('DELETE FROM refresh_tokens WHERE token = $1', [token]);
  } catch (error) {
    console.error('Error deleting refresh token:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteAllRefreshTokensForUser(userId: string): Promise<void> {
  const client = await pool.connect();
  
  try {
    await client.query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
  } catch (error) {
    console.error('Error deleting all refresh tokens for user:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function cleanupExpiredTokens(): Promise<void> {
  const client = await pool.connect();
  
  try {
    await client.query('DELETE FROM refresh_tokens WHERE expires_at < CURRENT_TIMESTAMP');
  } catch (error) {
    console.error('Error cleaning up expired tokens:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Session operations
export async function createInstructorSession(
  instructorId: string,
  gameRoomId: string | null = null,
  meetingId: string | null = null,
  notes: string | null = null,
  createdBy: string | null = null
): Promise<InstructorStudentSession> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `INSERT INTO instructor_student_sessions 
       (instructor_id, game_room_id, meeting_id, notes, created_by) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [instructorId, gameRoomId, meetingId, notes, createdBy]
    );
    return result.rows[0];
  } catch (error) {
    console.error('Error creating instructor session:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getInstructorSession(sessionId: string): Promise<InstructorStudentSession | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT * FROM instructor_student_sessions WHERE id = $1',
      [sessionId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting instructor session:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function getInstructorSessions(instructorId: string): Promise<InstructorStudentSession[]> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      'SELECT * FROM instructor_student_sessions WHERE instructor_id = $1 ORDER BY created_at DESC',
      [instructorId]
    );
    return result.rows;
  } catch (error) {
    console.error('Error getting instructor sessions:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSessionStatus(
  sessionId: string, 
  status: 'pending' | 'active' | 'completed' | 'cancelled'
): Promise<InstructorStudentSession | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `UPDATE instructor_student_sessions 
       SET status = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2 
       RETURNING *`,
      [status, sessionId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error updating session status:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function deactivateAllInstructorSessions(instructorId: string): Promise<void> {
  const client = await pool.connect();
  
  try {
    await client.query(
      `UPDATE instructor_student_sessions 
       SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP 
       WHERE instructor_id = $1 AND status IN ('pending', 'active')`,
      [instructorId]
    );
  } catch (error) {
    console.error('Error deactivating instructor sessions:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateSessionGameRoom(sessionId: string, gameRoomId: string): Promise<InstructorStudentSession | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `UPDATE instructor_student_sessions 
       SET game_room_id = $1, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $2 
       RETURNING *`,
      [gameRoomId, sessionId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error updating session game room:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Get active sessions for students (with instructor details)
export interface ActiveSessionWithInstructor extends InstructorStudentSession {
  instructor_username: string;
  instructor_email: string;
  instructor_first_name: string;
  instructor_last_name: string;
}

export async function getActiveSessions(): Promise<ActiveSessionWithInstructor[]> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT 
        s.*,
        u.username as instructor_username,
        u.email as instructor_email,
        u.first_name as instructor_first_name,
        u.last_name as instructor_last_name
      FROM instructor_student_sessions s
      JOIN users u ON s.instructor_id = u.id
      WHERE s.status IN ('pending', 'active')
      ORDER BY s.created_at DESC`
    );
    return result.rows;
  } catch (error) {
    console.error('Error getting active sessions:', error);
    throw error;
  } finally {
    client.release();
  }
}

// Get active session by gameRoomId (for students to join)
export async function getActiveSessionByGameRoomId(gameRoomId: string): Promise<ActiveSessionWithInstructor | null> {
  const client = await pool.connect();
  
  try {
    const result = await client.query(
      `SELECT 
        s.*,
        u.username as instructor_username,
        u.email as instructor_email,
        u.first_name as instructor_first_name,
        u.last_name as instructor_last_name
      FROM instructor_student_sessions s
      JOIN users u ON s.instructor_id = u.id
      WHERE s.game_room_id = $1 AND s.status IN ('pending', 'active')
      ORDER BY s.created_at DESC
      LIMIT 1`,
      [gameRoomId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting active session by gameRoomId:', error);
    throw error;
  } finally {
    client.release();
  }
}

export { pool };
