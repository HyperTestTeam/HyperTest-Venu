import test from 'node:test';
import assert from 'node:assert/strict';
import { constrainInspection } from '../src/Pages/Dashboard/product-catalog/components/useImageInspection.js';

test('inspection stays centered at fit and clamps portrait, landscape and square pan bounds', () => {
  for (const [imageWidth, imageHeight] of [[400, 600], [800, 400], [600, 600]]) {
    const dimensions = { width: 800, height: 600, imageWidth, imageHeight };
    const fit = constrainInspection({ scale: 1, x: 9999, y: -9999 }, dimensions);
    assert.equal(Math.abs(fit.x), 0);
    assert.equal(Math.abs(fit.y), 0);
    const zoom = constrainInspection({ scale: 2.5, x: 9999, y: -9999 }, dimensions);
    assert.equal(zoom.x, Math.max(0, (imageWidth * 2.5 - 800) / 2));
    assert.equal(zoom.y, -Math.max(0, (imageHeight * 2.5 - 600) / 2));
  }
});

test('inspection caps pinch scaling and reclamps after viewport changes', () => {
  const dimensions = { width: 390, height: 600, imageWidth: 360, imageHeight: 540 };
  assert.equal(constrainInspection({ scale: 20, x: 0, y: 0 }, dimensions).scale, 4);
  assert.equal(constrainInspection({ scale: .2, x: 0, y: 0 }, dimensions).scale, 1);
  const resized = constrainInspection({ scale: 2, x: 500, y: 500 }, { ...dimensions, width: 800, height: 1200 });
  assert.equal(Math.abs(resized.x), 0);
  assert.equal(Math.abs(resized.y), 0);
});
