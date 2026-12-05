import type { NextFunction, Request, Response } from 'express';
import type { RequestHandler } from 'express';
import type { AuthService } from './auth-service';
import type { PublicUser, UserRole } from './auth-repository';
import {
  clearSessionCookie,
  parseSessionCookie,
} from './session';

declare global {
  namespace Express {
    interface Request {
      crmUser?: PublicUser;
    }
  }
}

export interface RequireUserOptions {
  sessionCookieSecure?: boolean;
}

/**
 * Resolves the HttpOnly session cookie against PostgreSQL.
 * Authentication failures are always closed: a database error never grants access.
 */
export function requireUser(
  authService: Pick<AuthService, 'authenticate'>,
  options: RequireUserOptions = {}
): RequestHandler {
  const secure = options.sessionCookieSecure ?? process.env.NODE_ENV === 'production';

  return async (
    request: Request,
    response: Response,
    next: NextFunction
  ): Promise<void> => {
    const token = parseSessionCookie(request.headers.cookie);
    if (!token) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    try {
      const user = await authService.authenticate(token);
      if (!user) {
        response.setHeader('Set-Cookie', clearSessionCookie(secure));
        response.status(401).json({ error: 'unauthorized' });
        return;
      }

      request.crmUser = user;
      next();
    } catch {
      response.status(503).json({ error: 'authentication_unavailable' });
    }
  };
}

/** Enforces roles on the server after requireUser has loaded a verified session. */
export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (!request.crmUser) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    if (!allowedRoles.includes(request.crmUser.role)) {
      response.status(403).json({ error: 'forbidden' });
      return;
    }

    next();
  };
}
