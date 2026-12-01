import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models/User';

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

const JWT_SECRET = process.env.JWT_SECRET as string;

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: (process.env.JWT_EXPIRES_IN as any) ?? '7d' });
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : ((req.query?.token as string) || null);
    if (!token) return res.status(401).json({ success: false, message: 'Not authenticated.' });

    const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
    const user = await User.findById(payload.sub).select('_id role');
    if (!user) return res.status(401).json({ success: false, message: 'User not found.' });

    req.userId = String(user._id);
    req.userRole = user.role;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      const user = await User.findById(payload.sub).select('_id role');
      if (user) {
        req.userId = String(user._id);
        req.userRole = user.role;
      }
    }
  } catch {}
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'admin' && req.userRole !== 'manager') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  next();
}

