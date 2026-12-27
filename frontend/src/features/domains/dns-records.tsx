'use client';

import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@deploycraft/ui';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '@/components/status-badge';
import type { DnsRecord } from './api';

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label="Copy value"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </Button>
  );
}

const STATE_TEXT = {
  ok: 'Found',
  missing: 'Not found yet',
  wrong: 'Wrong value',
} as const;

/** T50: the records to add at the DNS provider, and after a check, what was found. */
export function DnsRecords({ records }: { records: DnsRecord[] }) {
  const checked = records.some((r) => r.state);
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Value</TableHead>
              {checked && <TableHead>Check</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((r) => (
              <TableRow key={`${r.type}-${r.name}`}>
                <TableCell className="font-mono">{r.type}</TableCell>
                <TableCell>
                  <span className="font-mono text-xs">{r.name}</span> <CopyButton value={r.name} />
                </TableCell>
                <TableCell>
                  <span className="font-mono text-xs break-all">{r.value}</span>{' '}
                  <CopyButton value={r.value} />
                </TableCell>
                {checked && (
                  <TableCell>
                    {r.state && (
                      <StatusBadge
                        status={
                          r.state === 'ok' ? 'SUCCESS' : r.state === 'wrong' ? 'FAILED' : 'PENDING'
                        }
                      >
                        {STATE_TEXT[r.state]}
                      </StatusBadge>
                    )}
                    {r.state === 'wrong' && r.found?.length ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Found: {r.found.join(', ')}
                      </p>
                    ) : null}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        DNS changes can take a few minutes up to 48 hours. Either the CNAME or an A record to the
        server IP is enough.
      </p>
    </div>
  );
}
