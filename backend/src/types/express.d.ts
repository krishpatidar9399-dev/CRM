export type UserRole = 'ADMIN' | 'USER';
export type MainGroup = 'B2B' | 'B2C';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mainGroup: MainGroup | null;
  isActive: boolean;
}

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    impersonatorUserId?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      impersonatorAdmin?: Pick<AuthenticatedUser, 'id' | 'name'>;
    }
  }
}
