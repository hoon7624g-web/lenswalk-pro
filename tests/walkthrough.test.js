import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS } from '../js/data/presets.js';
import { walkthroughFor } from '../js/ui/walkthrough.js';

// A replaced file gets a version in its address, so browsers do not show the cached one.
const file = (address) => address.replace(/\?v=\d+$/, '');

for (const preset of PRESETS) {
  test(preset.id + ' has a distinct playable tour and matching fallback screens', () => {
    const context = { presetId: preset.id, scenes: preset.scenes, agentA: { task: preset.defaultTask } };
    const clip = walkthroughFor(context, PRESETS);
    assert.ok(clip);
    for (const ext of ['mp4', 'webm']) {
      assert.equal(file(clip[ext]), './assets/tours/' + preset.id + '.' + ext);
      const buf = readFileSync(new URL('../' + file(clip[ext]), import.meta.url));
      assert.ok(buf.length > 10000);
      if (ext === 'mp4') assert.equal(buf.subarray(4, 8).toString(), 'ftyp');
      else assert.equal(buf.readUInt32BE(0), 0x1a45dfa3);
    }
    assert.equal(preset.scenes.length, 4);
    for (const [i, frame] of preset.scenes.entries()) {
      assert.equal(frame.index, i + 1);
      assert.equal(file(frame.image), './assets/scenes/' + preset.id + '_' + (i + 1) + '.jpg');
      assert.equal(readFileSync(new URL('../' + file(frame.image), import.meta.url)).readUInt16BE(0), 0xffd8);
      assert.ok(frame.items.length);
    }
    for (const patch of [
      { isLive: true },
      { agentA: { task: '다른 질문' } },
      { scenes: [{ captured: true }] },
    ]) {
      assert.equal(walkthroughFor({ ...context, ...patch }, PRESETS), null);
    }
  });
}
