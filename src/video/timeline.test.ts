import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXACT_SCREEN_TEXT,
  SCENES,
  TOTAL_DURATION,
  formatTimecode,
  getCalloutStates,
  getSceneAtTime,
  mapMasterTimeToClipTime,
} from './timeline';

test('total duration and scene boundaries span 0 to 40 seconds cleanly', () => {
  assert.equal(TOTAL_DURATION, 40);
  assert.equal(SCENES.length, 5);
  assert.equal(SCENES[0].start, 0);
  assert.equal(SCENES[SCENES.length - 1].end, 40);

  for (let i = 1; i < SCENES.length; i++) {
    assert.equal(SCENES[i].start, SCENES[i - 1].end);
  }
});

test('getSceneAtTime resolves every scene boundary accurately', () => {
  assert.equal(getSceneAtTime(0).scene.id, 1);
  assert.equal(getSceneAtTime(8.99).scene.id, 1);
  assert.equal(getSceneAtTime(9).scene.id, 2);
  assert.equal(getSceneAtTime(11).scene.id, 3);
  assert.equal(getSceneAtTime(27.99).scene.id, 3);
  assert.equal(getSceneAtTime(28).scene.id, 4);
  assert.equal(getSceneAtTime(36).scene.id, 5);
  assert.equal(getSceneAtTime(40).scene.id, 5);
});

test('mapMasterTimeToClipTime activates only in Scene 3 and tracks speed phases', () => {
  assert.equal(mapMasterTimeToClipTime(5).isActive, false);
  assert.equal(mapMasterTimeToClipTime(10.5).isActive, false);

  const startPhase = mapMasterTimeToClipTime(12);
  assert.equal(startPhase.isActive, true);
  assert.equal(startPhase.phase, 'typing-1x');

  const fastPhase = mapMasterTimeToClipTime(15);
  assert.equal(fastPhase.isActive, true);
  assert.equal(fastPhase.phase, 'typing-loading-3x');

  const resultsPhase = mapMasterTimeToClipTime(20);
  assert.equal(resultsPhase.isActive, true);
  assert.equal(resultsPhase.phase, 'results-1x');

  assert.equal(mapMasterTimeToClipTime(28.1).isActive, false);
});

test('getCalloutStates shows Bangla callouts at exact catalog check and results windows', () => {
  const before = getCalloutStates(14);
  assert.equal(before.liveCatalogVisible, false);
  assert.equal(before.priceStockVisible, false);

  const duringCatalog = getCalloutStates(16.6);
  assert.equal(duringCatalog.liveCatalogVisible, true);
  assert.ok(duringCatalog.liveCatalogProgress > 0.5);

  const duringResults = getCalloutStates(19.0);
  assert.equal(duringResults.liveCatalogVisible, false);
  assert.equal(duringResults.priceStockVisible, true);
  assert.ok(duringResults.priceStockProgress > 0.5);
});

test('Bangla on-screen strings match exact required spelling', () => {
  assert.equal(EXACT_SCREEN_TEXT.calloutCatalog, 'লাইভ ক্যাটালগ');
  assert.equal(EXACT_SCREEN_TEXT.calloutPriceStock, 'দাম + স্টক');
  assert.equal(EXACT_SCREEN_TEXT.ctaHeadline, 'আজই যোগাযোগ করুন');
});

test('formatTimecode formats mm:ss cleanly', () => {
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(9), '00:09');
  assert.equal(formatTimecode(40), '00:40');
});
