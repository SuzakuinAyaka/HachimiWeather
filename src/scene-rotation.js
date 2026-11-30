export function rotationCandidates(scenes, excluded, current, previous = []) {
  return scenes.filter((scene) => scene !== current && !previous.includes(scene) && !excluded.includes(scene));
}

export function nextRotationScene(scenes, excluded, current, { shuffle = false, previous = [], sample = Math.random } = {}) {
  if (shuffle) {
    const choices = rotationCandidates(scenes, excluded, current, previous);
    return choices[Math.floor(sample() * choices.length)] ?? current;
  }
  const split = scenes.indexOf(current) + 1;
  const ordered = [...scenes.slice(split), ...scenes.slice(0, split)];
  return ordered.find((scene) => scene !== current && !excluded.includes(scene)) ?? current;
}
