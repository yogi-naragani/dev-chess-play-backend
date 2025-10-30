import express from 'express';
import bcrypt from 'bcryptjs';
import { 
  createUser, 
  getUserWithTypeByEmail,
  getUserWithTypeByUsername,
  getUserWithTypeById,
  createRefreshToken,
  getRefreshToken,
  deleteRefreshToken,
  deleteAllRefreshTokensForUser,
  cleanupExpiredTokens,
  UserWithType
} from './database';
import { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyRefreshToken,
  authenticateToken,
  AuthenticatedRequest 
} from './auth';

const router = express.Router();

// Input validation interfaces
interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  userType?: string;
}

interface LoginRequest {
  usernameOrEmail: string;
  password: string;
}

interface RefreshTokenRequest {
  refreshToken: string;
}

// Validation helpers
function validateEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

function validatePassword(password: string): boolean {
  return password.length >= 6;
}

function validateUsername(username: string): boolean {
  return username.length >= 3 && username.length <= 50 && /^[a-zA-Z0-9_]+$/.test(username);
}

// Register endpoint
router.post('/register', async (req: express.Request, res: express.Response) => {
  try {
    const { username, email, password, firstName, lastName, userType = 'student' }: RegisterRequest = req.body;

    // Validation
    if (!username || !email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'Username, email, password, firstName, and lastName are required' });
    }

    if (!validateUsername(username)) {
      return res.status(400).json({ error: 'Username must be 3-50 characters and contain only letters, numbers, and underscores' });
    }

    if (!validateEmail(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    if (!validatePassword(password)) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // Check if user already exists
    const existingUserByEmail = await getUserWithTypeByEmail(email);
    if (existingUserByEmail) {
      return res.status(409).json({ error: 'User with this email already exists' });
    }

    const existingUserByUsername = await getUserWithTypeByUsername(username);
    if (existingUserByUsername) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    // Determine user type ID
    const userTypeId = userType === 'instructor' ? 1 : 2; // 1 = instructor, 2 = student

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user
    const user = await createUser(username, email, passwordHash, firstName, lastName, userTypeId);

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    // Store refresh token in database
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
    await createRefreshToken(user.id, refreshToken, expiresAt);

    // Clean up expired tokens
    await cleanupExpiredTokens();

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        userType: user.user_type,
        first_name: user.first_name,
        last_name: user.last_name,
        createdAt: user.created_at
      },
      accessToken,
      refreshToken
    });
    return;

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Login endpoint
router.post('/login', async (req: express.Request, res: express.Response) => {
  try {
    const { usernameOrEmail, password }: LoginRequest = req.body;

    // Validation
    if (!usernameOrEmail || !password) {
      return res.status(400).json({ error: 'Username/email and password are required' });
    }

    // Determine if input is email or username
    const isEmail = validateEmail(usernameOrEmail);
    
    if (isEmail && !validateEmail(usernameOrEmail)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    // Find user by email or username
    let userWithType: UserWithType | null = null;
    if (isEmail) {
      userWithType = await getUserWithTypeByEmail(usernameOrEmail);
    } else {
      
      userWithType = await getUserWithTypeByUsername(usernameOrEmail);
    }

    if (!userWithType) {
      return res.status(401).json({ error: 'Invalid username/email or password' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, userWithType.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid username/email or password' });
    }

    // Generate tokens
    const accessToken = generateAccessToken(userWithType);
    const refreshToken = generateRefreshToken(userWithType);

    // Store refresh token in database
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
    await createRefreshToken(userWithType.id, refreshToken, expiresAt);

    // Clean up expired tokens
    await cleanupExpiredTokens();

    res.json({
      message: 'Login successful',
      user: {
        id: userWithType.id,
        username: userWithType.username,
        email: userWithType.email,
        userType: userWithType.user_type,
        first_name: userWithType.first_name,
        last_name: userWithType.last_name,
        createdAt: userWithType.created_at
      },
      accessToken,
      refreshToken
    });
    return;

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Refresh token endpoint
router.post('/refresh', async (req: express.Request, res: express.Response) => {
  try {
    const { refreshToken }: RefreshTokenRequest = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token is required' });
    }

    // Verify refresh token
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded) {
      return res.status(403).json({ error: 'Invalid or expired refresh token' });
    }

    // Check if refresh token exists in database
    const storedToken = await getRefreshToken(refreshToken);
    if (!storedToken) {
      return res.status(403).json({ error: 'Invalid refresh token' });
    }

    // Get user
    const user = await getUserWithTypeById(decoded.userId);
    if (!user) {
      return res.status(403).json({ error: 'User not found' });
    }

    // Generate new tokens
    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    // Delete old refresh token and store new one
    await deleteRefreshToken(refreshToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
    await createRefreshToken(user.id, newRefreshToken, expiresAt);

    res.json({
      message: 'Tokens refreshed successfully',
      accessToken: newAccessToken,
      refreshToken: newRefreshToken
    });
    return;

  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Logout endpoint
router.post('/logout', authenticateToken, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const { refreshToken }: RefreshTokenRequest = req.body;

    if (refreshToken) {
      // Delete specific refresh token
      await deleteRefreshToken(refreshToken);
    } else {
      // Delete all refresh tokens for user
      await deleteAllRefreshTokensForUser(req.user!.userId.toString());
    }

    res.json({ message: 'Logout successful' });
    return;

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Get current user profile
router.get('/profile', authenticateToken, async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const user = await getUserWithTypeById(req.user!.userId.toString());
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        userType: user.user_type,
        first_name: user.first_name,
        last_name: user.last_name,
        createdAt: user.created_at
      }
    });
    return;

  } catch (error) {
    console.error('Profile error:', error);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }
});

// Profile update endpoint removed - not needed for basic functionality

export default router;
