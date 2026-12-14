import { stripVTControlCharacters } from 'node:util';
import { describe, expect, it } from 'vitest';
import { formatMessage } from '@/core/log-format';

describe('log format', () => {
  it('prints a request as one coloured line', () => {
    const line = formatMessage(
      {
        req: { method: 'GET', url: '/api/v1/nope' },
        res: { statusCode: 404 },
        responseTime: 1.4,
        errorCode: 'ROUTE_NOT_FOUND',
      },
      'msg',
    );
    expect(line).toContain('\u001b[');
    expect(stripVTControlCharacters(line)).toBe('GET    404 /api/v1/nope 1ms ROUTE_NOT_FOUND');
  });

  it('removes control characters sent by a client', () => {
    expect(formatMessage({ msg: 'a\u001b[2Jb' }, 'msg')).toBe('a[2Jb');
  });
});
