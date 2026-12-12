import {
  cacheIsUsable, cityTime, fetchForecast, locationForecastArea,
  readCachedForecast, readCachedLocationForecast, upcomingHours,
} from './weather.js';

export const refreshInterval = 15 * 60 * 1000;

export function createWeatherController({ settings, read, save, getCity, isLocation, render }) {
  let data = null;
  let savedAt;
  let status = 'loading';
  let lastRequest = 0;
  let request;
  let displayedHour;
  let requestDate;

  function localTime(now = new Date()) {
    const zone = data?.timezone || getCity()?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    return cityTime(now, zone);
  }

  function forecast() {
    if (!data) return null;
    const local = localTime();
    displayedHour = local.clock.slice(0, 2);
    const today = data.daily.findIndex((day) => day.date === local.date);
    return {
      ...data,
      daily: today < 0 ? [] : data.daily.slice(today),
      hourly: upcomingHours(data, local),
    };
  }

  function restore(target) {
    const now = new Date();
    const cached = isLocation()
      ? readCachedLocationForecast(read, now, target, settings.unit)
      : readCachedForecast(target.id, read, now, settings.unit);
    data = cached?.data ?? null;
    savedAt = cached?.savedAt;
  }

  async function load() {
    const target = getCity();
    if (!target) return;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const location = isLocation();
    const unit = settings.unit;
    lastRequest = Date.now();
    requestDate = localTime().date;
    if (!data) {
      restore(target);
      status = data ? 'refreshing' : 'loading';
      render();
    }

    let changed = false;
    try {
      const next = await fetchForecast(target, { signal, cache: location ? 'no-store' : 'no-cache', unit });
      if (signal.aborted) return;
      const now = new Date();
      // 午夜前发出的请求可能在午夜后才返回，不能把前一天标成今天。
      if (!cacheIsUsable(next, now.getTime(), now)) throw new Error('预报日期与当地日期不符');
      changed = JSON.stringify(data) !== JSON.stringify(next);
      data = next;
      requestDate = next.current.time.slice(0, 10);
      savedAt = now.getTime();
      status = 'ready';
      if (location) {
        save('forecast.location', { area: locationForecastArea(target), data, savedAt, unit });
      } else {
        save(`forecast.${target.id}`, { cityId: target.id, data, savedAt, unit });
      }
    } catch {
      if (signal.aborted) return;
      if (!cacheIsUsable(data, savedAt, new Date())) data = null;
      status = data ? 'cached' : 'error';
    } finally {
      if (!signal.aborted) request = null;
    }
    render(changed);
  }

  function reset(locationStatus) {
    request?.abort();
    request = null;
    data = null;
    savedAt = undefined;
    if (getCity()) {
      void load();
      return;
    }
    const locating = locationStatus === 'locating';
    if (locating || ['locationUnavailable', 'locationTimeout'].includes(locationStatus)) restore(null);
    status = locating ? (data ? 'refreshing' : 'loading') : (data ? 'cached' : 'error');
    render();
  }

  function refresh(waitingForLocation = false) {
    const now = new Date();
    // 即使定位超时、没有可请求的城市，也必须让页面上的旧数据到期。
    if (data && !cacheIsUsable(data, savedAt, now)) {
      if (waitingForLocation) {
        data = null;
        status = 'loading';
        render();
      } else {
        reset();
      }
      return;
    }
    const local = localTime(now);
    if (data && displayedHour !== local.clock.slice(0, 2)) render();
    if (waitingForLocation || !getCity()) return;
    // 初次请求失败或恰好在午夜前发出时也要重新请求。
    if ((!data && requestDate !== local.date) || (!request && now.getTime() - lastRequest >= refreshInterval)) {
      void load();
    }
  }

  return { forecast, localTime, load, reset, refresh, get status() { return status; }, get data() { return data; } };
}
