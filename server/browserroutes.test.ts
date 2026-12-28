// Server browser site routes (POST /api/browser/routes): anyone and their agent may move a site to careful; every other
// move is an admin's own click. The list of sensitive sites (/api/browser/sensitive): only an admin of the server now
// changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'td-browserroutes-'));
process.env.TASKDESK_DATA = data;
process.env.TASKDESK_MODE = 'server';
process.env.TASKDESK_BROWSER = 'off';
delete process.env.TASKDESK_BROWSER_EXITS;
const person = (id: string, admin: boolean) => ({ id, name: id, logins: [`${id}@example.com`], linuxUser: `td-${id}`, admin, git: { name: id, email: `${id}@example.com` }, gateway: { port: 7400 }, accountOrder: [], allowAgentWake: 'no' });
fs.writeFileSync(path.join(data, 'people.json'), JSON.stringify({ people: [person('ann', true), person('bob', false)] }));

const { callApi } = await import('./tools.ts');
const { reloadPeople } = await import('./people.ts');
reloadPeople();

const ann = { person: 'ann', actor: { kind: 'person' as const, person: 'ann' } };
const annsAgent = { person: 'ann', actor: { kind: 'agent' as const, taskId: 't1', person: 'ann' } };
const bob = { person: 'bob', actor: { kind: 'person' as const, person: 'bob' } };
const bobsAgent = { person: 'bob', actor: { kind: 'agent' as const, taskId: 't2', person: 'bob' } };
const move = async (ctx: Parameters<typeof callApi>[0], exit: string) => (await callApi(ctx, 'POST', '/api/browser/routes', { site: 'bank.example', exit })).status;

test('site routes: careful for everyone, every other move only by an admin by hand', async () => {
  for (const who of [bob, bobsAgent, annsAgent]) assert.equal(await move(who, 'default'), 403);
  assert.equal(await move(bob, 'us'), 403);
  // No careful exit on this test server: the move gets past the rule and fails on the missing exit.
  assert.equal(await move(bobsAgent, 'careful'), 400);
  assert.equal(await move(ann, 'default'), 200);
});

test('sensitive sites: only an admin of the server now changes the list', async () => {
  const canEdit = async (ctx: Parameters<typeof callApi>[0]) => ((await callApi(ctx, 'GET', '/api/browser/sensitive')).body as { canEditSites: boolean }).canEditSites;
  const save = async (ctx: Parameters<typeof callApi>[0]) => {
    const sites = ((await callApi(ctx, 'GET', '/api/browser/sensitive')).body as { sites: string[] }).sites;
    return (await callApi(ctx, 'POST', '/api/browser/sensitive', { sites: [...sites, 'admin.example.com'] })).status;
  };
  assert.equal(await canEdit(ann), true);
  assert.equal(await canEdit(bob), false);
  assert.equal(await save(bob), 400);
  assert.equal(await save(bobsAgent), 400);
  assert.equal(await save(ann), 200);
  // Taken off the admins: ann can no longer change it, bob made an admin can.
  const people = path.join(data, 'people.json');
  const before = fs.readFileSync(people);
  fs.writeFileSync(people, JSON.stringify({ people: [person('ann', false), person('bob', true)] }));
  reloadPeople();
  try {
    assert.equal(await canEdit(ann), false);
    assert.equal(await save(ann), 400);
    assert.equal(await canEdit(bob), true);
  } finally {
    fs.writeFileSync(people, before);
    reloadPeople();
  }
});

test.after(() => fs.rmSync(data, { recursive: true, force: true }));
