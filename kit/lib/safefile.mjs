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
    // What was opened, not what the name points to now.
    const opened = process.platform === 'linux' ? fs.readlinkSync(`/proc/self/fd/${fd}`) : real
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
