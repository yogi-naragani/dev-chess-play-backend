# Authentication API Usage Examples

## Registration

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "chessplayer",
    "email": "player@example.com",
    "password": "securepassword123"
  }'
```

**Response:**
```json
{
  "message": "User registered successfully",
  "user": {
    "id": 1,
    "username": "chessplayer",
    "email": "player@example.com",
    "createdAt": "2024-01-01T00:00:00.000Z"
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

## Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "player@example.com",
    "password": "securepassword123"
  }'
```

**Response:**
```json
{
  "message": "Login successful",
  "user": {
    "id": 1,
    "username": "chessplayer",
    "email": "player@example.com",
    "createdAt": "2024-01-01T00:00:00.000Z"
  },
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

## Get Profile (Protected Route)

```bash
curl -X GET http://localhost:3000/api/auth/profile \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

**Response:**
```json
{
  "user": {
    "id": 1,
    "username": "chessplayer",
    "email": "player@example.com",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

## Refresh Token

```bash
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "YOUR_REFRESH_TOKEN"
  }'
```

**Response:**
```json
{
  "message": "Tokens refreshed successfully",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

## Logout

```bash
curl -X POST http://localhost:3000/api/auth/logout \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "refreshToken": "YOUR_REFRESH_TOKEN"
  }'
```

**Response:**
```json
{
  "message": "Logout successful"
}
```

## Error Responses

### Validation Errors (400)
```json
{
  "error": "Username must be 3-50 characters and contain only letters, numbers, and underscores"
}
```

### Authentication Errors (401)
```json
{
  "error": "Invalid email or password"
}
```

### Authorization Errors (403)
```json
{
  "error": "Invalid or expired access token"
}
```

### Conflict Errors (409)
```json
{
  "error": "User with this email already exists"
}
```

## Token Usage

- **Access Token**: Include in the `Authorization` header as `Bearer TOKEN` for protected routes
- **Refresh Token**: Use to get new access tokens when the current one expires
- **Access Token Expiry**: 15 minutes (configurable via `JWT_EXPIRES_IN`)
- **Refresh Token Expiry**: 7 days (configurable via `JWT_REFRESH_EXPIRES_IN`)

## Security Features

- Passwords are hashed using bcrypt with salt rounds of 12
- JWT tokens are signed with separate secrets for access and refresh tokens
- Refresh tokens are stored in the database and can be invalidated
- Automatic cleanup of expired tokens
- Input validation for all endpoints
- CORS support for cross-origin requests
