import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stopNote } from './stopnote.ts';

test('stopNote names the requests a Stop ended when a turn goes on with earlier work or follows a Stop', () => {
  const says = (text: string, stopped = false) => ({ kind: 'user', text, stopped });
  const resume = { kind: 'user', text: 'The service restarted. Check where you stopped and continue.', resume: true };
  const stop = { kind: 'activity', act: 'stop', text: 'Stopped' };
  const a = { kind: 'assistant' };
  const named = (...evs: Parameters<typeof stopNote>[0]) => stopNote(evs).match(/^- .*?(?=\)?$)/gm) ?? [];
  // Right after the Stop (#5785), and on a restart after later work (#7435).
  assert.deepEqual(named(says('Run A', true), stop, says('Run B')), ['- Run A']);
  assert.deepEqual(named(says('Run\n  A', true), stop, says('Run B'), a, resume), ['- Run A']);
  // Any other turn, nothing ended, or the mark rewound away: no note.
  assert.equal(stopNote([says('Run A', true), stop, says('Run B'), a, says('Run C')]), '');
  assert.equal(stopNote([says('Run B'), a, resume]), '');
  assert.equal(stopNote([says('Run A', true), stop, says('Run B'), a, { kind: 'activity', act: 'stop', text: 'Sent now: the current step was stopped' }, says('Only the server')]), '');
  assert.equal(stopNote([{ ...says('Run A', true), hidden: 'rewound' }, stop, says('Run B')]), '');
  // The last three, each one line.
  const many = named(...['a', 'b', 'c', 'd'.repeat(500)].flatMap((t) => [says(t, true), stop]), says('Lint'), a, resume);
  assert.deepEqual(many.slice(0, 2), ['- b', '- c']);
  assert.ok(many.length === 3 && many[2].length <= 202, many[2]);
});
