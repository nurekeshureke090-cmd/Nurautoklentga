import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { type User, type AuthUser } from '../types/index.js';

export function generateId(): string {
  return uuidv4();
}

export function generateRefreshToken(): string {
  return randomBytes(64).toString('hex');
}

export function getExpiryDate(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

export function sanitizeUser(user: User): AuthUser {
  if (!user) return null as any;
  return {
    id: user.id,
    googleId: user.google_id,
    email: user.email,
    name: user.name,
    avatar: user.avatar,
  };
}