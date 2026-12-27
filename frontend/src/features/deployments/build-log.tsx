'use client';

import { Button, Input } from '@deploycraft/ui';
import { ArrowDown, ChevronDown, ChevronUp } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

export interface LogLine {
  seq: number;
  line: string;
}

function highlight(line: string, query: string, current: boolean) {
  if (!query) return line;
  const lower = line.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = lower.indexOf(query); at !== -1; at = lower.indexOf(query, from)) {
    parts.push(line.slice(from, at));
    parts.push(
      <mark key={at} className={current ? 'bg-orange-400 text-black' : 'bg-yellow-300 text-black'}>
        {line.slice(at, at + query.length)}
      </mark>,
    );
    from = at + query.length;
  }
  parts.push(line.slice(from));
  return parts.map((part, i) => <Fragment key={i}>{part}</Fragment>);
}

/** T31: numbered lines, follows new output until the user scrolls up, with search. */
export function BuildLog({ lines, waiting }: { lines: LogLine[]; waiting: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [search, setSearch] = useState('');
  const [current, setCurrent] = useState(0);
  const query = search.trim().toLowerCase();

  const matches = useMemo(
    () =>
      query ? lines.filter((l) => l.line.toLowerCase().includes(query)).map((l) => l.seq) : [],
    [lines, query],
  );
  const active = matches.length ? matches[Math.min(current, matches.length - 1)] : undefined;

  useLayoutEffect(() => {
    if (follow && !query && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines, follow, query]);

  useEffect(() => {
    if (active === undefined) return;
    document.getElementById(`log-line-${active}`)?.scrollIntoView({ block: 'center' });
  }, [active]);

  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
  };
  const jumpToLatest = () => {
    setFollow(true);
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  };
  const move = (by: number) => {
    if (!matches.length) return;
    setCurrent((i) => (Math.min(i, matches.length - 1) + by + matches.length) % matches.length);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="w-64"
          placeholder="Search the log"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setCurrent(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') move(e.shiftKey ? -1 : 1);
          }}
        />
        {query && (
          <>
            <span className="text-sm text-muted-foreground">
              {matches.length
                ? `${Math.min(current, matches.length - 1) + 1} / ${matches.length}`
                : 'No matches'}
            </span>
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous match"
              onClick={() => move(-1)}
            >
              <ChevronUp className="size-4" />
            </Button>
            <Button size="icon" variant="outline" aria-label="Next match" onClick={() => move(1)}>
              <ChevronDown className="size-4" />
            </Button>
          </>
        )}
        <span className="ml-auto text-xs text-muted-foreground">{lines.length} lines</span>
      </div>
      <div className="relative">
        <div
          ref={box}
          onScroll={onScroll}
          className="h-[28rem] overflow-auto rounded-lg border bg-zinc-950 p-3 font-mono text-xs leading-5 text-zinc-100"
        >
          {lines.length === 0 ? (
            <p className="text-zinc-400">
              {waiting ? 'Waiting for the build to start…' : 'No log output.'}
            </p>
          ) : (
            lines.map((l) => (
              <div
                key={l.seq}
                id={`log-line-${l.seq}`}
                className="flex gap-3 whitespace-pre-wrap break-all"
              >
                <span className="w-10 shrink-0 select-none text-right text-zinc-500">{l.seq}</span>
                <span>{highlight(l.line, query, l.seq === active)}</span>
              </div>
            ))
          )}
        </div>
        {!follow && !query && (
          <Button size="sm" className="absolute bottom-3 right-5" onClick={jumpToLatest}>
            <ArrowDown className="size-4" /> Jump to latest
          </Button>
        )}
      </div>
    </div>
  );
}
