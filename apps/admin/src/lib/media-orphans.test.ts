import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildDeleteRequests,
  isImageKey,
  MAX_DELETE_KEYS,
  mergeDeleteResults,
  pruneSelection,
  selectAllKeys,
  selectedBytes,
  selectionState,
  toggleKey,
} from './media-orphans.ts';

describe('isImageKey', () => {
  it('recognises stored images regardless of case', () => {
    assert.equal(isImageKey('products/p1/photo.webp'), true);
    assert.equal(isImageKey('categories/icon.SVG'), true);
    assert.equal(isImageKey('products/p1/photo.JPEG'), true);
  });

  it('rejects documents and extension-less keys', () => {
    assert.equal(isImageKey('products/p1/manual.pdf'), false);
    assert.equal(isImageKey('products/p1/clip.mp4'), false);
    assert.equal(isImageKey('products/p1/no-extension'), false);
  });
});

const orphan = (key: string, size?: number) => ({
  key,
  lastModified: '2026-01-01T00:00:00Z',
  size,
});
const LIST = [orphan('a', 100), orphan('b', 200), orphan('c')];

describe('selection helpers', () => {
  it('toggles without mutating the old set', () => {
    const first = new Set<string>();
    const second = toggleKey(first, 'a');
    assert.equal(first.size, 0);
    assert.deepEqual([...second], ['a']);
    assert.equal(toggleKey(second, 'a').size, 0);
  });

  it('reports none, some and all', () => {
    assert.equal(selectionState(new Set(), LIST), 'none');
    assert.equal(selectionState(new Set(['a']), LIST), 'some');
    assert.equal(selectionState(selectAllKeys(LIST), LIST), 'all');
    assert.equal(selectionState(new Set(), []), 'none');
  });

  it('prunes keys that are no longer listed', () => {
    const selected = new Set(['a', 'gone']);
    assert.deepEqual([...pruneSelection(selected, LIST)], ['a']);
    assert.equal(pruneSelection(new Set(['a']), LIST).size, 1);
  });

  it('sums selected sizes, counting a missing size as 0', () => {
    assert.equal(selectedBytes(new Set(['a', 'c']), LIST), 100);
    assert.equal(selectedBytes(new Set(['zzz']), LIST), 0);
  });
});

describe('delete requests', () => {
  it('adds force only when asked', () => {
    assert.deepEqual(buildDeleteRequests(new Set(['a']), false), [{ keys: ['a'] }]);
    assert.deepEqual(buildDeleteRequests(new Set(['a']), true), [{ keys: ['a'], force: true }]);
    assert.deepEqual(buildDeleteRequests(new Set(), false), []);
  });

  it('splits at the server cap', () => {
    const keys = Array.from({ length: MAX_DELETE_KEYS + 1 }, (_, i) => `k${i}`);
    const requests = buildDeleteRequests(new Set(keys), false);
    assert.deepEqual(
      requests.map((request) => request.keys.length),
      [MAX_DELETE_KEYS, 1],
    );
  });

  it('merges chunk results', () => {
    const merged = mergeDeleteResults([
      { deleted: ['a'], kept: [], failed: ['x'] },
      { deleted: ['b'], kept: ['k'], failed: [] },
    ]);
    assert.deepEqual(merged, { deleted: ['a', 'b'], kept: ['k'], failed: ['x'] });
  });
});
