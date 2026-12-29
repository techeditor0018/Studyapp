import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface CacheEntry {
  user: AuthenticatedUser;
  expiresAt: number;
}

const tokenCache = new Map<string, CacheEntry>();
const inFlightVerifications = new Map<string, Promise<AuthenticatedUser | null>>();
const CACHE_TTL_MS = 4 * 60 * 1000;

let firebaseApiKey = '';
try {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
    firebaseApiKey = raw.apiKey || '';
  }
} catch {
  firebaseApiKey = '';
}

export async function verifyFirebaseIdToken(idToken: string): Promise<AuthenticatedUser | null> {
  if (!idToken || idToken.length > 8192 || !firebaseApiKey) {
    return null;
  }

  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  const existing = inFlightVerifications.get(idToken);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<AuthenticatedUser | null> => {
    try {
      const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };

      const userRecord = data.users?.[0];
      if (!userRecord?.localId) {
        return null;
      }

      const user: AuthenticatedUser = {
        uid: userRecord.localId,
        email: userRecord.email || '',
        emailVerified: Boolean(userRecord.emailVerified),
        displayName: userRecord.displayName || userRecord.email || 'Student',
      };

      if (tokenCache.size > 500) {
        const now = Date.now();
        for (const [k, v] of tokenCache.entries()) {
          if (v.expiresAt <= now) tokenCache.delete(k);
        }
      }
      tokenCache.set(idToken, { user, expiresAt: Date.now() + CACHE_TTL_MS });
      return user;
    } catch {
      return null;
    } finally {
      inFlightVerifications.delete(idToken);
    }
  })();

  inFlightVerifications.set(idToken, promise);
  return promise;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
    return;
  }

  req.user = user;
  next();
}
