import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureRum } from '../scripts/cloudflare-rum.mjs';
const other = { ruleset: { zone_name: 'other.example' }, auto_install: false };
const portfolio = { rules: [{ host: 'calenirwin.com' }], auto_install: false, site_token: 'a'.repeat(32) };
const list = (result, total_pages = 1) => ({result, result_info:{total_pages}});
test('read-only by default and creates only explicitly after a complete listing', async () => {
  const calls = [];
  const request = async (path, options) => { calls.push([path, options]); return options ? {result:portfolio} : list([other]); };
  assert.equal((await ensureRum({request})).status, 'missing');
  assert.equal(calls.length, 1);
  assert.equal((await ensureRum({request,apply:true})).status, 'created');
  assert.deepEqual(JSON.parse(calls.at(-1)[1].body), {host:'calenirwin.com',auto_install:false});
});
test('checks every page before reuse; existing auto install or duplicates stop', async () => {
  let calls = 0;
  const request = async path => { calls++; return path.includes('page=1&') ? list([other],2) : list([portfolio],2); };
  assert.equal((await ensureRum({request,apply:true})).status, 'existing');
  assert.equal(calls, 2);
  await assert.rejects(ensureRum({request: async()=>list([{...portfolio,auto_install:true}]),apply:true}), /auto-inject/);
  await assert.rejects(ensureRum({request: async()=>list([portfolio,portfolio]),apply:true}), /ambiguous/);
  await assert.rejects(ensureRum({request: async()=>list([{}]),apply:true}), /no identifiable/);
});
