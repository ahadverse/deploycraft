import { z } from 'zod';

export const idSchema = z.number().int().positive();
/** BIGINT columns travel as strings: JSON numbers cannot hold them. */
export const bigIdSchema = z.string().regex(/^\d+$/);
export const dateTimeSchema = z.iso.datetime();
