import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { heldText } from './held.ts';

const { cases } = JSON.parse(fs.readFileSync(new URL('./held.cases.json', import.meta.url), 'utf8'));

for (const c of cases) test(`heldText: ${c.name}`, () => assert.equal(heldText(c.answer), c.text));
