import { cityNameInLocale, loadCityCharacters } from './city-names.js';

function validCoordinates(coords) {
  return Number.isFinite(coords?.latitude) && Math.abs(coords.latitude) <= 90 &&
    Number.isFinite(coords.longitude) && Math.abs(coords.longitude) <= 180;
}

export function readBrowserPosition(geolocation) {
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(({ coords }) => {
      if (!validCoordinates(coords)) {
        reject(new Error('定位返回了无效坐标'));
        return;
      }
      resolve({ latitude: coords.latitude, longitude: coords.longitude });
    }, reject, { maximumAge: 0, timeout: 12_000 });
  });
}

export async function lookupLocationName(coords, locale, { signal, fetcher = fetch } = {}) {
  if (!validCoordinates(coords)) throw new Error('地名查询需要设备的有效定位坐标');
  const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
  url.search = new URLSearchParams({
    latitude: coords.latitude,
    longitude: coords.longitude,
    localityLanguage: locale.split('-')[0],
  });
  const timeout = AbortSignal.timeout(8_000);
  const response = await fetcher(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`BigDataCloud HTTP ${response.status}`);
  const { city, locality, principalSubdivision, countryName } = await response.json();
  const place = [city, locality].find((part) => typeof part === 'string' && part.trim());
  if (!place) return null;
  if (locale.startsWith('zh')) await loadCityCharacters(place, principalSubdivision, countryName);
  const name = cityNameInLocale(place.trim(), locale);
  const region = [principalSubdivision, countryName]
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => cityNameInLocale(part.trim(), locale));
  return { name, region: [...new Set(region)].filter((part) => part !== name).join(' · '), locale };
}
