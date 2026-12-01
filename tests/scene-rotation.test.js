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

test('顺序轮播向前切换时跳过排除项，并从开头循环到末尾', () => {
  const options = { direction: -1 };
  const excluded = ['coast'];
  assert.equal(nextRotationScene(scenes, excluded, 'lake', options), 'guangzhou');
  assert.equal(nextRotationScene(scenes, excluded, 'suzhou-garden', options), 'lake');
  assert.equal(nextRotationScene(scenes, excluded, 'coast', options), 'lake');
  assert.equal(nextRotationScene(scenes, scenes, 'coast', options), 'coast');
});

test('随机播放同时跳过排除项和最近出现的三张壁纸', () => {
  const options = [...scenes, 'paris', 'sydney'];
  const shuffle = { shuffle: true, previous: ['coast', 'suzhou-garden'] };
  assert.equal(nextRotationScene(options, ['paris'], 'lake', { ...shuffle, sample: () => 0 }), 'guangzhou');
  assert.equal(nextRotationScene(options, ['paris'], 'lake', { ...shuffle, sample: () => .99 }), 'sydney');
  assert.equal(nextRotationScene(scenes, [], 'lake', { ...shuffle, previous: ['coast', 'coast'], sample: () => 0 }), 'suzhou-garden');
});

test('乱序候选耗尽时保持当前壁纸，顺序播放不受最近记录影响', () => {
  const previous = ['coast', 'suzhou-garden'];
  assert.equal(nextRotationScene(scenes, ['guangzhou'], 'lake', { shuffle: true, previous }), 'lake');
  assert.equal(nextRotationScene(scenes, ['guangzhou'], 'lake', { previous }), 'coast');
});

test('全不选时保留当前壁纸，只选一张时切到该壁纸后保持', () => {
  assert.equal(nextRotationScene(scenes, scenes, 'coast'), 'coast');
  assert.equal(nextRotationScene(scenes, scenes, 'coast', { shuffle: true }), 'coast');
  const excluded = ['lake', 'suzhou-garden', 'guangzhou'];
  assert.equal(nextRotationScene(scenes, excluded, 'lake'), 'coast');
  assert.equal(nextRotationScene(scenes, excluded, 'coast'), 'coast');
});
