import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import axios from 'axios';
import { createServer } from 'vite';

process.env.VITE_APP_BASE_URL = 'https://example.invalid';
globalThis.localStorage = { getItem: () => 'test-token' };
const vite = await createServer({
  server: { middlewareMode: true },
  ssr: { noExternal: ['react-router-dom'] },
  plugins: [{
    name: 'test-router-link',
    enforce: 'pre',
    resolveId: (source) => source === 'react-router-dom' ? '\0test-router-link' : undefined,
    load: (id) => id === '\0test-router-link' ? 'export function Link() {}' : undefined,
  }],
  appType: 'custom',
  logLevel: 'silent',
});
after(() => vite.close());
const { default: ProfileCards } = await vite.ssrLoadModule('/src/components/ProfileCard/ProfileCards.jsx');
const { fetchMemberReactions } = await vite.ssrLoadModule('/src/utils/memberReactions.js');

const findReactionActions = (node) => {
  if (Array.isArray(node)) return node.map(findReactionActions).find(Boolean);
  if (!node || typeof node !== 'object') return undefined;
  if (node.type?.name === 'ReactionActions') return node;
  if (node.type?.name === 'ProfileDirectory') return findReactionActions(node.type(node.props));
  return findReactionActions(node.props?.children);
};

test('card and directory actions select one intent and toggle it off', () => {
  for (const view of ['cards', 'directory']) {
    for (const selected of ['date', 'friend', 'pass']) {
      const calls = [];
      const tree = ProfileCards({
        profiles: [{ _id: 'target', name: 'Test Member' }],
        currentMemberId: 'owner',
        layout: 'current',
        view,
        reactionMap: { target: selected },
        busyTargetId: null,
        isReactionLoading: false,
        onReactionChange: (...args) => calls.push(args),
      });
      const component = findReactionActions(tree);
      assert.ok(component);
      const buttons = component.type(component.props).props.children;
      assert.deepEqual(buttons.map((button) => button.props.children), ['Date', 'Friend', 'Pass']);
      assert.deepEqual(buttons.map((button) => button.props['aria-pressed']),
          ['date', 'friend', 'pass'].map((value) => value === selected));
      for (const button of buttons) button.props.onClick();
      assert.deepEqual(calls, ['date', 'friend', 'pass'].map((value) => [
        'target', value === selected ? null : value,
      ]));
    }
  }
});

test('reaction loading rejects an outdated backend response', async (t) => {
  t.mock.method(axios, 'get', async () => ({ data: { likes: [], dislikes: [] } }));
  await assert.rejects(fetchMemberReactions(), /reaction service needs an update/i);
});

test('reaction loading preserves all three decks', async (t) => {
  const data = { dates: [{ _id: 'one' }], friends: [{ _id: 'two' }], passes: [{ _id: 'three' }] };
  t.mock.method(axios, 'get', async () => ({ data }));
  assert.deepEqual(await fetchMemberReactions(), data);
});
