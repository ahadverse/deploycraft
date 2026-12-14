import type { IncomingMessage, ServerResponse } from 'node:http';

export type LoggedRequest = IncomingMessage & { originalUrl?: string };
export type LoggedResponse = ServerResponse & { locals?: Express.Locals };
