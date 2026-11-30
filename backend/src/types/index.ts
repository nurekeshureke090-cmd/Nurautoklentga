export interface User {
  id: number;
  google_id: string;
  email: string;
  name: string;
  avatar: string | null;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: number;
  user_id: number;
  refresh_token: string;
  expires_at: string;
  created_at: string;
}

export interface JwtPayload {
  userId: number;
  email: string;
  googleId: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUser {
  id: number;
  googleId: string;
  email: string;
  name: string;
  avatar: string | null;
}