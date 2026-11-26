const test = require('node:test');
const assert = require('node:assert/strict');
const WashState = require('./wash-state.js');

test('the three layers wash off in sequence and a steady rinse still clears a spot', () => {
  const s = new WashState(), center = 60 * s.width + 80;
  for (let i = 0; i < 5; i++) s.apply(.5, .5);
  assert.ok(s.mud[center] < .3);
  assert.equal(s.silt[center], 1);
  assert.equal(s.grime[center], 1);
  for (let i = 0; i < 2; i++) s.apply(.5, .5);
  assert.equal(s.mud[center], 0);
  assert.ok(s.silt[center] > 0 && s.silt[center] < 1);
  assert.equal(s.grime[center], 1);
  for (let i = 0; i < 6; i++) s.apply(.5, .5);
  assert.equal(s.silt[center], 0);
  assert.ok(s.grime[center] > 0 && s.grime[center] < 1, 'the weave is revealed gradually under the final film');
  for (let i = 0; i < 19; i++) s.apply(.5, .5);
  assert.equal(s.mud[center] + s.silt[center] + s.grime[center], 0);
  assert.ok(s.progress() < .15, 'holding the shower in one spot cannot clean the whole rug');
});

for (const fps of [30, 60, 120]) {
  test(`ordinary broad sweeps finish the rug in under 12 seconds at ${fps} fps`, () => {
    const s = new WashState();
    let frames = 0;
    outer: for (let pass = 0; pass < 2; pass++) {
      for (let row = 0; row <= 6; row++) {
        for (let n = 0; n <= fps; n++) {
          s.apply(row % 2 ? 1 - n / fps : n / fps, row / 6, 60 / fps);
          frames++;
          if (s.finishIfReady()) break outer;
        }
      }
    }
    assert.equal(s.complete, true);
    assert.equal(s.progress(), 1);
    assert.ok(frames / fps < 12);
  });
}

test('the final specks are forgiven, completion freezes washing, and replay starts dirty', () => {
  const s = new WashState();
  assert.equal(s.finishIfReady(), false);
  s.mud.fill(0); s.silt.fill(0); s.grime.fill(.08);
  assert.equal(s.finishIfReady(), true);
  assert.deepEqual(s.apply(.5, .5), { mass: 0, darkness: 0 });
  s.reset();
  assert.equal(s.progress(), 0);
  assert.equal(s.complete, false);
});

test('off-canvas input and invalid values cannot corrupt progress', () => {
  const s = new WashState();
  for (const args of [[-4, -4], [8, 8], [NaN, .5], [.5, Infinity], [.5, .5, -1], [.5, .5, Infinity]]) s.apply(...args);
  assert.equal(s.progress(), 0);
  s.apply(0, 0, 2);
  assert.ok(s.progress() > 0, 'the corners can be washed');
  assert.ok([...s.mud, ...s.silt, ...s.grime].every(v => Number.isFinite(v) && v >= 0 && v <= 1));
});

test('the untouched rug and lettering are completely hidden by opaque dirt', () => {
  assert.equal(WashState.opacity(1, 'mud'), 1);
  assert.equal(WashState.opacity(1, 'grime'), 1);
  assert.equal(WashState.opacity(1, 'silt'), 1);
  assert.equal(WashState.opacity(.8, 'grime'), 1);
  assert.ok(WashState.opacity(.6, 'grime') < 1);
  assert.ok(WashState.opacity(.2, 'grime') < WashState.opacity(.6, 'grime'));
  assert.equal(WashState.opacity(0, 'grime'), 0);
});

test('foam itself does not clean, but makes brushing more effective', () => {
  const soapy = new WashState(), dry = new WashState();
  for (let i = 0; i < 15; i++) soapy.apply(.5, .5, 1, .12, 'foam');
  assert.equal(soapy.progress(), 0);
  assert.ok(soapy.foamAmount() > 0);
  for (let i = 0; i < 8; i++) {
    soapy.apply(.5, .5, 1, .1, 'brush');
    dry.apply(.5, .5, 1, .1, 'brush');
  }
  assert.ok(soapy.progress() > dry.progress() * 1.5);
});

test('water rinses the foam before the victory and replay removes all foam', () => {
  const s = new WashState();
  s.mud.fill(0); s.silt.fill(0); s.grime.fill(0); s.foam.fill(.8);
  assert.equal(s.finishIfReady(), false);
  for (let row = 0; row <= 6; row++) {
    for (let n = 0; n <= 60; n++) s.apply(n / 60, row / 6);
  }
  assert.equal(s.finishIfReady(), true);
  assert.equal(s.foamAmount(), 0);
  s.reset();
  assert.equal(s.progress(), 0);
  assert.equal(s.foamAmount(), 0);
});
