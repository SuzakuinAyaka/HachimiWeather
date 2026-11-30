import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRotationScene } from '../src/scene-rotation.js';

const scenes = ['lake', 'coast', 'suzhou-garden', 'guangzhou'];

test('顺序轮播跳过排除项、到末尾循环，也能从被排除的当前壁纸继续', () => {
  const excluded = ['coast', 'guangzhou'];
  assert.equal(nextRotationScene(scenes, excluded, 'lake'), 'suzhou-garden');
  assert.equal(nextRotationScene(scenes, excluded, 'suzhou-garden'), 'lake');
  assert.equal(nextRotationScene(scenes, excluded, 'coast'), 'suzhou-garden');
});

test('随机轮播只从已选且不同于当前的壁纸中挑选', () => {
  const excluded = ['coast'];
  assert.equal(nextRotationScene(scenes, excluded, 'lake', true, () => 0), 'suzhou-garden');
  assert.equal(nextRotationScene(scenes, excluded, 'lake', true, () => .99), 'guangzhou');
});

test('全不选时保留当前壁纸，只选一张时切到该壁纸后保持', () => {
  assert.equal(nextRotationScene(scenes, scenes, 'coast'), 'coast');
  assert.equal(nextRotationScene(scenes, scenes, 'coast', true), 'coast');
  const excluded = ['lake', 'suzhou-garden', 'guangzhou'];
  assert.equal(nextRotationScene(scenes, excluded, 'lake'), 'coast');
  assert.equal(nextRotationScene(scenes, excluded, 'coast'), 'coast');
});
