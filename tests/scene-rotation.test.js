import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRotationScene, reconcileRotationPlaylist } from '../src/scene-rotation.js';

const scenes = ['lake', 'coast', 'suzhou-garden', 'guangzhou'];

test('首次迁移保留已有轮播选择，并默认允许以后自动加入新壁纸', () => {
  const catalog = [...scenes, 'upload-1'];
  const saved = { sceneRotationExcluded: ['coast', 'upload-1'] };
  assert.deepEqual(reconcileRotationPlaylist(catalog, saved), {
    sceneRotationAutoAdd: true,
    sceneRotationKnown: catalog,
    sceneRotationExcluded: ['coast', 'upload-1'],
  });
});

test('关闭自动加入时，新内置壁纸和新上传壁纸都在列表外', () => {
  const saved = {
    sceneRotationAutoAdd: false,
    sceneRotationKnown: [...scenes, 'upload-1'],
    sceneRotationExcluded: ['coast', 'upload-1'],
  };
  const catalog = [...scenes, 'paris', 'upload-2'];
  const updated = reconcileRotationPlaylist(catalog, saved);
  assert.deepEqual(updated.sceneRotationExcluded, ['coast', 'upload-1', 'paris', 'upload-2']);
  assert.deepEqual(updated.sceneRotationKnown, [...saved.sceneRotationKnown, 'paris', 'upload-2']);
  assert.deepEqual(reconcileRotationPlaylist(catalog, updated), updated);
});

test('重新开启自动加入只影响随后发现的壁纸，并保留暂时不可用壁纸的选择', () => {
  const saved = {
    sceneRotationAutoAdd: true,
    sceneRotationKnown: [...scenes, 'paris', 'upload-1'],
    sceneRotationExcluded: ['paris', 'upload-1'],
  };
  const updated = reconcileRotationPlaylist([...scenes, 'paris', 'tokyo', 'upload-2'], saved);
  assert.deepEqual(updated.sceneRotationExcluded, saved.sceneRotationExcluded);
  assert.deepEqual(updated.sceneRotationKnown, [...saved.sceneRotationKnown, 'tokyo', 'upload-2']);
});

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
