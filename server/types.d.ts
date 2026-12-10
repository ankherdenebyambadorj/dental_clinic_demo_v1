import type { Principal } from './features/auth/auth.types';

declare global {
  namespace Express {
    interface Request {
      principal?: Principal;
    }
  }
}

export {};
