import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import axios from 'axios';
import { createServer } from 'vite';

process.env.VITE_APP_BASE_URL = 'https://example.invalid';
const token = 'e30.eyJpZCI6Im93bmVyIn0.signature';
globalThis.localStorage = { getItem: () => token };
globalThis.window = {
  location: { origin: 'https://example.invalid' },
  setInterval, clearInterval, setTimeout, clearTimeout,
  confirm: () => true,
};
const vite = await createServer({
  server: { middlewareMode: true },
  ssr: { noExternal: ['react-router-dom'] },
  plugins: [{
    name: 'test-router',
    enforce: 'pre',
    resolveId: (source) => source === 'react-router-dom' ? '\0test-router' : undefined,
    load: (id) => id === '\0test-router'
      ? 'export function Link() {} export function useNavigate() { return (path) => { globalThis.testNavigation = path; }; }'
      : undefined,
  }],
  appType: 'custom',
  logLevel: 'silent',
});
after(() => vite.close());
const { default: DiscoveryPreferences } = await vite.ssrLoadModule('/src/pages/DiscoveryPreferences.jsx');
const { default: Messages } = await vite.ssrLoadModule('/src/pages/Messages.jsx');

const label = (root, text) => root.findAllByType('label').find(
    (element) => element.props.children[0] === text,
);
const change = async (control, value) => act(async () => control.props.onChange({ target: { value } }));

test('discovery setup submits required answers and explicit unrestricted preferences', async (t) => {
  t.mock.method(axios, 'get', async () => ({ data: { profile: null } }));
  let submitted;
  t.mock.method(axios, 'put', async (url, body) => { submitted = { url, body }; return { data: {} }; });
  let renderer;
  await act(async () => { renderer = create(React.createElement(DiscoveryPreferences)); });
  const root = renderer.root;
  const ownHeight = root.findAllByType('fieldset').find((element) => element.findByType('legend').props.children === 'Your Height');
  await change(ownHeight.findAllByType('input')[0], '5');
  await change(ownHeight.findAllByType('input')[1], '7');
  for (const [field, value] of [
    ['Smoking', 'never'], ['Marijuana', 'sometimes'], ['Drinking', 'never'], ['Religion', 'other'],
    ['Have Pets', 'yes'], ['Open to Pets in the Future', 'yes'],
    ['Have Children', 'no'], ['Want Children in the Future', 'no'],
    ['Open to Dating Someone With Children', 'yes'],
  ]) await change(label(root, field).findByType('select'), value);
  const connection = root.findAllByType('fieldset').find((element) => element.findByType('legend').props.children === 'Connection Type');
  await act(async () => connection.findAllByType('input')[0].props.onChange());
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.equal(submitted, undefined);
  const anyHeight = root.findAllByType('label').find(
      (element) => Array.isArray(element.props.children) && element.props.children.includes('No Height Preference'),
  );
  await act(async () => anyHeight.findByType('input').props.onChange({ target: { checked: true } }));
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.equal(submitted, undefined);
  for (const fieldset of root.findAllByType('fieldset').filter((element) => element.props.className === 'discovery-preference')) {
    const unrestricted = fieldset.findAllByType('input')[0];
    await act(async () => unrestricted.props.onChange({ target: { checked: true } }));
  }
  const smoking = root.findAllByType('fieldset').find((element) => element.findByType('legend').props.children === 'Smoking');
  await act(async () => smoking.findAllByType('input')[1].props.onChange());
  const smokingChoices = smoking.findAllByType('label');
  assert.equal(smokingChoices[0].findByType('input').props.checked, false);
  assert.equal(smokingChoices[1].findByType('input').props.checked, true);
  assert.equal(smokingChoices[1].findByProps({ className: 'discovery-choice-indicator' }).props.children, '✓');
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.match(submitted.url, /\/api\/members\/discovery\/profile$/);
  assert.equal(submitted.body.answers.heightCm, 170);
  assert.equal(submitted.body.answers.religion, 'other');
  assert.deepEqual(submitted.body.preferences.intents, ['date']);
  assert.deepEqual(submitted.body.preferences.smoking, ['never']);
  assert.equal(submitted.body.preferences.marijuana, null);
  assert.equal(submitted.body.preferences.heightCm, null);
  assert.deepEqual(submitted.body.preferences.age, { min: 21, max: 120 });
  assert.equal(submitted.body.preferences.openToDatingParent, true);
  assert.equal(globalThis.testNavigation, '/dashboard');
  renderer.unmount();
});

test('saved heights round-trip and edited height limits do not widen the range', async (t) => {
  const profile = {
    answers: {
      heightCm: 170, smoking: 'never', marijuana: 'never', drinking: 'never',
      religion: 'other', hasPets: 'no', wantsPets: 'no', hasChildren: 'no', wantsChildren: 'no',
    },
    preferences: {
      intents: ['date'], age: { min: 21, max: 120 }, heightCm: { min: 170, max: 180 },
      gender: null, smoking: null, marijuana: null, drinking: null, religion: null,
      hasPets: null, wantsPets: null, hasChildren: null, wantsChildren: null, openToDatingParent: true,
    },
  };
  t.mock.method(axios, 'get', async () => ({ data: { profile } }));
  const submissions = [];
  t.mock.method(axios, 'put', async (url, body) => { submissions.push(body); return { data: {} }; });
  let renderer;
  await act(async () => { renderer = create(React.createElement(DiscoveryPreferences)); });
  const root = renderer.root;
  const group = (name) => root.findAllByType('fieldset').find(
      (element) => element.findByType('legend').props.children === name,
  );
  const own = group('Your Height').findAllByType('input');
  assert.deepEqual(own.map((input) => input.props.value), [5, 6.93]);
  const minimum = group('Minimum Height').findAllByType('input');
  const maximum = group('Maximum Height').findAllByType('input');
  assert.deepEqual(minimum.map((input) => input.props.value), [5, 6.93]);
  assert.deepEqual(maximum.map((input) => input.props.value), [5, 10.87]);
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.equal(submissions[0].answers.heightCm, 170);
  assert.deepEqual(submissions[0].preferences.heightCm, { min: 170, max: 180 });

  await change(minimum[1], '7');
  await change(maximum[0], '6');
  await change(maximum[1], '0');
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.deepEqual(submissions[1].preferences.heightCm, { min: 171, max: 182 });
  await change(maximum[0], '5');
  await change(maximum[1], '7');
  await act(async () => root.findByType('form').props.onSubmit({ preventDefault() {} }));
  assert.equal(submissions.length, 2);
  assert.match(root.findByProps({ role: 'alert' }).props.children, /valid height range/i);
  renderer.unmount();
});

test('message retry reuses its client identifier after a failed send', async (t) => {
  class FakeSocket {
    constructor() { FakeSocket.instance = this; }
    send(message) { this.sent = JSON.parse(message); }
    close() {}
  }
  globalThis.WebSocket = FakeSocket;
  t.mock.method(console, 'error', () => {});
  t.mock.method(axios, 'get', async (url) => {
    if (url.endsWith('/safety/blocks')) return { data: { blocks: [] } };
    if (url.endsWith('/messages')) return { data: { conversations: [
      { peerId: 'target', name: 'Member', intent: 'friend', active: true },
    ] } };
    return { data: { peer: { id: 'target', name: 'Member' }, active: true, messages: [], hasMore: false } };
  });
  const attempts = [];
  t.mock.method(axios, 'post', async (url, body) => {
    attempts.push({ url, body });
    if (attempts.length === 1) throw new Error('Connection lost');
    return { data: {} };
  });
  let renderer;
  await act(async () => { renderer = create(React.createElement(Messages)); });
  await act(async () => FakeSocket.instance.onopen());
  assert.equal(FakeSocket.instance.sent.token, token);
  const choose = renderer.root.findAllByType('button').find((button) => button.props.className === 'conversation-choice');
  await act(async () => choose.props.onClick());
  await change(renderer.root.findByType('textarea'), 'Hello');
  const form = renderer.root.findByType('form');
  await act(async () => form.props.onSubmit({ preventDefault() {} }));
  assert.ok(renderer.root.findByProps({ role: 'alert' }));
  await act(async () => form.props.onSubmit({ preventDefault() {} }));
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].body.clientId, attempts[1].body.clientId);
  assert.equal(attempts[1].body.content, 'Hello');
  assert.equal(renderer.root.findByType('textarea').props.value, '');
  await act(async () => renderer.unmount());
});
