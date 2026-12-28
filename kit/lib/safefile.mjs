// Reading a file a person or a repository controls, from the service itself (and from the kit's code it runs, such as
// the PreToolUse hooks of pretool.mjs). On a shared server the service runs as its own user and can read its secrets
// (/srv/taskdesk/secrets) and every person's group-readable files, while each person controls their home: a name the
// service checked can be a symlink or a FIFO by the time it opens it. So such a file is opened once, never through a
// link at its end (O_NOFOLLOW) and never blocking (O_NONBLOCK: a FIFO would hang the service's event loop), and every
// check runs on what was opened: a regular file, its real place from /proc (a folder on the way may have been swapped
// for a link since any realpath), its owner, its size. The caller reads from the open fd. server/safefile.ts gives the
// same functions to the service; tested in server/safefile.test.ts. Plain Node, no dependencies.
import fs from 'node:fs'
import path from 'node:path'

/** The most of a repository's file the service reads: its instructions (cut there, see readTextHead) and its small
 *  settings and .mcp.json (a bigger one is left out, see readRepoFile). A link to a log or a disk image is no such file. */
export const REPO_FILE_MAX = 1024 * 1024

/** Whether `file` is `root` or below it. */
export const isInside = (root, file) => file === root || file.startsWith(root.endsWith(path.sep) ? root : root + path.sep)

/** Opens `file` for reading the safe way (above), or null when it is missing, not a regular file, a link at its end,
 *  outside `roots`, someone else's or too large. Close the fd (`fs.closeSync`) when done. */
export function openSafe(file, opts = {}) {
  let real
  try {
    real = fs.realpathSync(file)
  } catch {
    return null
  }
  let fd
  try {
    fd = fs.openSync(real, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)
  } catch {
    return null
  }
  let keep = false
  try {
    const st = fs.fstatSync(fd)
    if (!st.isFile()) return null
    if (opts.maxBytes !== undefined && st.size > opts.maxBytes) return null
    if (opts.uid !== undefined && st.uid !== opts.uid) return null
    // What was opened, not what the name points to now; only needed to check the roots (a process without /proc, such
    // as a hook in a sandbox, still reads a file anywhere).
    const opened = opts.roots && process.platform === 'linux' ? fs.readlinkSync(`/proc/self/fd/${fd}`) : real
    if (opts.roots && !opts.roots.some((r) => isInside(r, opened))) return null
    keep = true
    return { fd, real: opened, size: st.size, uid: st.uid }
  } catch {
    return null
  } finally {
    if (!keep) fs.closeSync(fd)
  }
}

/** The bytes of `file`, opened with `openSafe`; null when it may not be read. */
export function readSafe(file, opts = {}) {
  const o = openSafe(file, opts)
  if (!o) return null
  try {
    return fs.readFileSync(o.fd)
  } catch {
    return null
  } finally {
    fs.closeSync(o.fd)
  }
}

/** The text of `file` (utf8), opened with `openSafe`; null when it may not be read. */
export function readTextSafe(file, opts = {}) {
  return readSafe(file, opts)?.toString('utf8') ?? null
}

/** The start of `file` as text, at most `bytes` of it (a character the end cuts through is left out), opened with
 *  `openSafe`; null when it may not be read. For a text the reader cuts anyway, such as instructions. */
export function readTextHead(file, bytes, opts = {}) {
  const o = openSafe(file, opts)
  if (!o) return null
  try {
    const buf = Buffer.alloc(Math.min(o.size, bytes))
    let got = 0
    while (got < buf.length) {
      const n = fs.readSync(o.fd, buf, got, buf.length - got, got)
      if (!n) break
      got += n
    }
    return new TextDecoder().decode(buf.subarray(0, got), { stream: o.size > got })
  } catch {
    return null
  } finally {
    fs.closeSync(o.fd)
  }
}

const warned = new Set()
/** The text of a repository's small file (its settings, .mcp.json), opened with `openSafe`; null when it may not be
 *  read. One over REPO_FILE_MAX is left out, with one line in the log per file. */
export function readRepoFile(file) {
  const o = openSafe(file)
  if (!o) return null
  try {
    if (o.size <= REPO_FILE_MAX) return fs.readFileSync(o.fd, 'utf8')
    if (!warned.has(o.real)) {
      warned.add(o.real)
      console.warn(`[safefile] ${file} is left out: ${o.size} bytes, more than ${REPO_FILE_MAX} a settings file may have.`)
    }
    return null
  } catch {
    return null
  } finally {
    fs.closeSync(o.fd)
  }
}
