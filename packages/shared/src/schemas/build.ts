import { z } from 'zod';
import {
  deploymentStatusSchema,
  deploymentStepNameSchema,
  deploymentStepStatusSchema,
} from './enums';
import { dateTimeSchema, idSchema } from './fields';

// T12: the contract between the API and the build worker, and what the worker reports back.
export const BUILD_QUEUE = 'builds';
/** A deployment id published here stops its running build. */
export const BUILD_CANCEL_CHANNEL = 'builds:cancel';
/** A project id published here moves its live sites to the project's new address. */
export const SITE_ADDRESS_CHANNEL = 'sites:address';
/** Where the worker publishes everything about one deployment (read by T24 and T30). */
export const deploymentChannel = (deploymentId: number) => `deployment:${deploymentId}`;

export const buildJobSchema = z.object({ deploymentId: idSchema });

const common = { deploymentId: idSchema, at: dateTimeSchema };

export const deploymentEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    ...common,
    status: deploymentStatusSchema,
    url: z.string().nullable(),
    errorMessage: z.string().nullable(),
  }),
  z.object({
    type: z.literal('step'),
    ...common,
    name: deploymentStepNameSchema,
    status: deploymentStepStatusSchema,
  }),
  /** Secrets are already masked. */
  z.object({
    type: z.literal('log'),
    ...common,
    seq: z.number().int().positive(),
    line: z.string(),
  }),
]);

/** How the reason of a deployment stopped for malware begins; the names of the files follow. */
export const MALWARE_FOUND = 'Malware found in the repository';
