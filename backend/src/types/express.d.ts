declare global {
  namespace Express {
    interface Locals {
      errorCode?: string;
    }
  }
}

export {};
