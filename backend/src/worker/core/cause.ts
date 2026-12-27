// The error itself is far above the end of a log, which only says that a command failed.
const ERROR = new RegExp(
  [
    '(?:[A-Z]\\w*)?Error: .+',
    'Type error: .+',
    'npm error (?!code |A complete log|path |errno ).+',
    'ERR_PNPM_\\w+ .+',
    'sh: .+: not found',
  ]
    .map((kind) => `(?:^|\\s)(${kind})$`)
    .join('|'),
);

/** The error a line of output reports, without Docker's step number and time in front. */
export function errorIn(line: string): string | null {
  const found = ERROR.exec(line.replace(/^#\d+ [\d.]+ /, ''))
    ?.slice(1)
    .find(Boolean);
  return found ? found.replace(/^(?:Error: |npm error )/, '').slice(0, 300) : null;
}

/** Says what to do when the error is about variables the project was not given. */
export function withHint(cause: string): string {
  const names = [...new Set(cause.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g))].filter(
    (name) => !name.startsWith('ERR_'),
  );
  const missing =
    /\benv\b|environment|missing|undefined|required|not (?:set|defined|found|provided)/i;
  if (names.length === 0 || !missing.test(cause)) return cause;
  return `${cause.replace(/[.!]$/, '')}. Add ${names.join(', ')} to the Environment variables, then deploy again.`;
}
