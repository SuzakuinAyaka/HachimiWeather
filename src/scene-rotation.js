export function nextRotationScene(scenes, excluded, current, random = false, sample = Math.random) {
  if (random) {
    const candidates = scenes.filter((scene) => scene !== current && !excluded.includes(scene));
    return candidates[Math.floor(sample() * candidates.length)] ?? current;
  }

  const split = scenes.indexOf(current) + 1;
  const ordered = [...scenes.slice(split), ...scenes.slice(0, split)];
  return ordered.find((scene) => scene !== current && !excluded.includes(scene)) ?? current;
}
