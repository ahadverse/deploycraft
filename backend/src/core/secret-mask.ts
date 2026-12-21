// T10: hides secret values in log output.
const MASK = '***';
// Masking a value like "1" or "dev" would wreck every log and protect nothing.
const MIN_LENGTH = 4;

/** The shapes a value takes in a log: as it is, line by line, inside JSON and inside a URL. */
function forms(secret: string): string[] {
  return [secret, ...secret.split(/[\r\n]+/)]
    .flatMap((part) => [part, JSON.stringify(part).slice(1, -1), encodeURIComponent(part)])
    .filter((form) => form.length >= MIN_LENGTH);
}

/**
 * Returns a function that masks one line. Feed it whole lines (node:readline): a secret cut
 * in two by a chunk boundary would get through.
 */
export function createSecretMasker(secrets: string[]): (line: string) => string {
  const needles = [...new Set(secrets.flatMap(forms))];

  return (line) => {
    // Find every match before replacing: overlapping secrets must not leave a tail behind.
    const hits: [start: number, end: number][] = [];
    for (const needle of needles) {
      for (let at = line.indexOf(needle); at !== -1; at = line.indexOf(needle, at + 1)) {
        hits.push([at, at + needle.length]);
      }
    }
    hits.sort(([a], [b]) => a - b);

    let masked = '';
    let done = 0;
    for (const [start, end] of hits) {
      if (start >= done) masked += line.slice(done, start) + MASK;
      done = Math.max(done, end);
    }
    return masked + line.slice(done);
  };
}
