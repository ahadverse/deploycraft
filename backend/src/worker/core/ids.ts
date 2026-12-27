/** The number `pattern` captures in each line that matches it. */
export const idsIn = (lines: string[], pattern: RegExp): number[] =>
  lines.flatMap((line) => {
    const id = pattern.exec(line)?.[1];
    return id ? [Number(id)] : [];
  });
