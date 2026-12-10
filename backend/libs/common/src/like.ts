/**
 * A LIKE pattern matching `search` anywhere. MySQL reads a backslash as the escape character,
 * so a typed `%` or `_` stays a literal instead of matching everything.
 */
export function containing(search: string): string {
  return `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
