import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { openSafe, readRepoFile, readSafe, readTextHead, readTextSafe, REPO_FILE_MAX } from './safefile.ts';

const tmp = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'safefile-')));

test('reads a plain file inside its root', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'README.md'), 'hello');
  assert.equal(readTextSafe(path.join(root, 'README.md'), { roots: [root] }), 'hello');
});

test('a symlink at the end that leaves the root is refused', () => {
  const root = tmp();
  const outside = tmp();
  fs.writeFileSync(path.join(outside, 'secret'), 'token');
  fs.symlinkSync(path.join(outside, 'secret'), path.join(root, 'README.md'));
  assert.equal(readTextSafe(path.join(root, 'README.md'), { roots: [root] }), null);
});

test('a symlinked folder on the way that leaves the root is refused', () => {
  const root = tmp();
  const outside = tmp();
  fs.writeFileSync(path.join(outside, 'secret'), 'token');
  fs.symlinkSync(outside, path.join(root, 'docs'));
  assert.equal(readTextSafe(path.join(root, 'docs', 'secret'), { roots: [root] }), null);
});

test('a link inside the root is fine', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'real.md'), 'inside');
  fs.symlinkSync(path.join(root, 'real.md'), path.join(root, 'README.md'));
  assert.equal(readTextSafe(path.join(root, 'README.md'), { roots: [root] }), 'inside');
});

test('a FIFO never blocks and is refused', { skip: process.platform === 'win32' }, () => {
  const root = tmp();
  const fifo = path.join(root, 'README.md');
  execFileSync('mkfifo', [fifo]);
  const started = Date.now();
  assert.equal(readTextSafe(fifo, { roots: [root] }), null);
  assert.ok(Date.now() - started < 2000);
});

test('folders, missing files and too large files are refused', () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'dir'));
  fs.writeFileSync(path.join(root, 'big'), Buffer.alloc(2048));
  assert.equal(readSafe(path.join(root, 'dir')), null);
  assert.equal(readSafe(path.join(root, 'missing')), null);
  assert.equal(readSafe(path.join(root, 'big'), { maxBytes: 1024 }), null);
  assert.equal(readSafe(path.join(root, 'big'), { maxBytes: 4096 })?.length, 2048);
});

test("someone else's file is refused when a uid is asked for", () => {
  const root = tmp();
  const f = path.join(root, 'a');
  fs.writeFileSync(f, 'x');
  const uid = fs.statSync(f).uid;
  assert.equal(readTextSafe(f, { uid }), 'x');
  assert.equal(readTextSafe(f, { uid: uid + 1 }), null);
});

test('openSafe gives the real path of what it opened and closes nothing it returns', () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, 'real.md'), 'abc');
  fs.symlinkSync(path.join(root, 'real.md'), path.join(root, 'link.md'));
  const o = openSafe(path.join(root, 'link.md'), { roots: [root] });
  assert.ok(o);
  assert.equal(o.real, path.join(root, 'real.md'));
  assert.equal(o.size, 3);
  assert.equal(fs.readFileSync(o.fd, 'utf8'), 'abc');
  fs.closeSync(o.fd);
});

test('readTextHead: the start of a big file, without a character its end cuts through', () => {
  const root = tmp();
  const f = path.join(root, 'CLAUDE.md');
  fs.writeFileSync(f, 'ab€cd'); // € is 3 bytes: a cut after 4 bytes goes through it
  assert.equal(readTextHead(f, 4), 'ab');
  assert.equal(readTextHead(f, 100), 'ab€cd');
  assert.equal(readTextHead(path.join(root, 'missing'), 4), null);
});

test('readRepoFile: a settings file over REPO_FILE_MAX is left out with one log line per file', (t) => {
  const root = tmp();
  const f = path.join(root, 'settings.json');
  fs.writeFileSync(f, '{}');
  fs.truncateSync(f, REPO_FILE_MAX + 1);
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(readRepoFile(f), null);
  assert.equal(readRepoFile(f), null);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(String(warn.mock.calls[0].arguments[0]), /settings\.json is left out/);
  fs.truncateSync(f, 2);
  assert.equal(readRepoFile(f), '{}');
});
