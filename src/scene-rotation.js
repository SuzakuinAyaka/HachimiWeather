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
