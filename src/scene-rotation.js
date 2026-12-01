export function reconcileRotationPlaylist(scenes, saved) {
  const autoAdd = saved?.sceneRotationAutoAdd !== false;
  // 旧版只存排除项。首次迁移时，当前目录中的壁纸都已见过。
  const known = new Set(Array.isArray(saved?.sceneRotationKnown) ? saved.sceneRotationKnown : scenes);
  const excluded = new Set(Array.isArray(saved?.sceneRotationExcluded) ? saved.sceneRotationExcluded : []);
  for (const scene of scenes) {
    if (!autoAdd && !known.has(scene)) excluded.add(scene);
    known.add(scene);
  }
  return {
    sceneRotationAutoAdd: autoAdd,
    sceneRotationKnown: [...known],
    sceneRotationExcluded: [...excluded],
  };
}

export function rotationCandidates(scenes, excluded, current, previous = []) {
  return scenes.filter((scene) => scene !== current && !previous.includes(scene) && !excluded.includes(scene));
}

export function nextRotationScene(scenes, excluded, current, { direction = 1, shuffle = false, previous = [], sample = Math.random } = {}) {
  if (shuffle) {
    const choices = rotationCandidates(scenes, excluded, current, previous);
    return choices[Math.floor(sample() * choices.length)] ?? current;
  }
  const sequence = direction < 0 ? [...scenes].reverse() : scenes;
  const split = sequence.indexOf(current) + 1;
  const ordered = [...sequence.slice(split), ...sequence.slice(0, split)];
  return ordered.find((scene) => scene !== current && !excluded.includes(scene)) ?? current;
}
