// The one list of key formats (lib/keyformats.mjs) and its three users: the mask's pattern, the memory store's
// refusal and the private scan. The fake keys are put together at run time, so this file stays clean for the scanner.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { keyIn, keyPattern } from '../lib/keyformats.mjs'
import { secretIn } from '../lib/memstore.mjs'
import { loadConfig, scanText } from '../lib/privatescan.mjs'

const config = loadConfig(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'))
const j = (...p) => p.join('')

const KEYS = [
  ['an API key', j('sk-ant-', 'api03-', 'A1b2'.repeat(10))],
  ['an API key', j('sk-or-', 'v1-', 'c3d4'.repeat(10))],
  ['an API key', j('sk-', 'e5F6'.repeat(10))],
  ['a Stripe key', j('sk_', 'live_', 'G7h8'.repeat(6))],
  ['a GitHub token', j('ghp', '_', 'i9J0'.repeat(9))],
  ['a GitHub token', j('github', '_pat_', 'k1L2'.repeat(14))],
  ['a GitLab token', j('glpat', '-', 'm3N4'.repeat(6))],
  ['a Slack token', j('xoxb', '-1234-5678-abcd')],
  ['a Slack token', j('xapp', '-1-A0B1C2D3E4')],
  ['an AWS key', j('AKIA', 'Q'.repeat(16))],
  ['a Google API key', j('AIza', 'x'.repeat(35))],
  ['a Google token', j('ya29', '.', 'z'.repeat(80))],
  ['a Google token', j('1/', '/0g', 'y'.repeat(80))],
  ['a token (JWT)', j('eyJ', 'a'.repeat(12), '.eyJ', 'b'.repeat(12), '.', 'c'.repeat(12))],
  ['a 1Password token', j('ops', '_', 'w'.repeat(44))],
  ['an npm token', j('npm', '_', 'N5o6'.repeat(9))],
]

test('a whole key of every format is masked, refused by the memory store and found by the private scan', () => {
  for (const [what, key] of KEYS) {
    const text = `push failed with ${key} today`
    assert.equal(text.replace(keyPattern('any'), '[hidden]'), 'push failed with [hidden] today', key)
    assert.equal(keyIn(text), what, key)
    assert.equal(secretIn(text), what, key)
    assert.deepEqual(scanText(text, { config }).map((f) => f.rule), ['token'], key)
  }
})

test('a key cut short is masked; the checks that refuse or report one let it and placeholders pass', () => {
  for (const cut of [j('sk-ant-', 'oat01-abc'), j('xoxp', '-99-zz'), j('ghp', '_', 'Q'.repeat(24)), j('ya29', '.', 'abcdefghijkl')]) {
    assert.equal(`key ${cut}`.replace(keyPattern('any'), '[hidden]'), 'key [hidden]', cut)
    assert.equal(keyIn(cut), null, cut)
    assert.deepEqual(scanText(`key ${cut}`, { config }), [], cut)
  }
  for (const text of ['sk-ant-…', 'xoxb-…', 'xapp-1-…', 'ghp_xxx', 'npm_config_user_agent', 'task-list-sync and desk-top', 'https://example.com/1//x']) {
    assert.equal(text.replace(keyPattern('any'), '[hidden]'), text, text)
  }
})
