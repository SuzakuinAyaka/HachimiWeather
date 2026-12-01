const storeName = 'wallpapers';
let database;

export function createWallpaperPreloader(createImage = () => new Image()) {
  const recent = new Map();
  const limit = 3;

  function prepare(url, priority = 'high') {
    let entry = recent.get(url);
    if (entry) {
      if (priority === 'high') entry.image.fetchPriority = priority;
      recent.delete(url);
    } else {
      const image = createImage();
      image.fetchPriority = priority;
      image.src = url;
      entry = { image, ready: image.decode().catch((error) => {
        if (recent.get(url)?.image === image) recent.delete(url);
        throw error;
      }) };
    }
    recent.set(url, entry);
    if (recent.size > limit) recent.delete(recent.keys().next().value);
    return entry.ready;
  }

  return { prepare, forget: (url) => recent.delete(url) };
}

export const defaultWallpaperEffects = Object.freeze({ brightness: 75, blur: 0 });

export function normalizeWallpaperEffects(effects) {
  const clamp = (value, min, max, fallback) => Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;
  return {
    brightness: clamp(effects?.brightness, 10, 150, defaultWallpaperEffects.brightness),
    blur: clamp(effects?.blur, 0, 24, defaultWallpaperEffects.blur),
  };
}

export async function wallpaperMimeType(file) {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const textAt = (start, length) => String.fromCharCode(...bytes.subarray(start, start + length));
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngSignature.every((byte, index) => bytes[index] === byte)) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (['GIF87a', 'GIF89a'].includes(textAt(0, 6))) return 'image/gif';
  if (textAt(0, 4) === 'RIFF' && textAt(8, 4) === 'WEBP') return 'image/webp';
  if (textAt(0, 2) === 'BM') return 'image/bmp';
  if (bytes.length >= 16 && textAt(4, 4) === 'ftyp') {
    const boxSize = new DataView(bytes.buffer).getUint32(0);
    const avifBrands = ['avif', 'avis'];
    if (avifBrands.includes(textAt(8, 4))) return 'image/avif';
    for (let i = 16; i + 4 <= Math.min(boxSize, bytes.length); i += 4) {
      if (avifBrands.includes(textAt(i, 4))) return 'image/avif';
    }
  }
  return null;
}

function openCache() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hachimi-wallpapers', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function cacheRequest(mode, action) {
  const db = await (database ??= openCache().catch((error) => {
    database = undefined;
    throw error;
  }));
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    let request;
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onabort = () => reject(transaction.error);
    try {
      request = action(transaction.objectStore(storeName));
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function loadWallpapers() {
  return cacheRequest('readonly', (store) => store.getAll());
}

export function saveWallpaper(blob, name) {
  return cacheRequest('readwrite', (store) => store.add({ blob, name }));
}

export function removeWallpapers(ids) {
  return cacheRequest('readwrite', (store) => {
    for (const id of ids) store.delete(id);
  });
}
