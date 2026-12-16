import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isImageKey } from './media-orphans.ts';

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
