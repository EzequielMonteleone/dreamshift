// Types for safefile.mjs (the service imports it through server/safefile.ts, the kit directly).
export type Opened = { fd: number; /** The real path of what was opened. */ real: string; size: number; uid: number };

export type SafeOpts = {
  /** The file must really be one of these (real paths) or below one. Missing: anywhere. */
  roots?: string[];
  /** The file must belong to this uid (the person whose file it should be). */
  uid?: number;
  /** Larger files are refused. */
  maxBytes?: number;
};

/** The most of a repository's file the service reads (instructions are cut there, settings over it are left out). */
export const REPO_FILE_MAX: number;
/** Whether `file` is `root` or below it. */
export function isInside(root: string, file: string): boolean;
/** Opens `file` for reading the safe way, or null when it is missing, not a regular file, a link at its end, outside
 *  `roots`, someone else's or too large. Close the fd (`fs.closeSync`) when done. */
export function openSafe(file: string, opts?: SafeOpts): Opened | null;
/** The bytes of `file`, opened with `openSafe`; null when it may not be read. */
export function readSafe(file: string, opts?: SafeOpts): Buffer<ArrayBuffer> | null;
/** The text of `file` (utf8), opened with `openSafe`; null when it may not be read. */
export function readTextSafe(file: string, opts?: SafeOpts): string | null;
/** The start of `file` as text, at most `bytes` of it (a character the end cuts through is left out); null when it may
 *  not be read. */
export function readTextHead(file: string, bytes: number, opts?: SafeOpts): string | null;
/** The text of a repository's small file (settings, .mcp.json); null when it may not be read. One over REPO_FILE_MAX is
 *  left out, with one line in the log per file. */
export function readRepoFile(file: string): string | null;
