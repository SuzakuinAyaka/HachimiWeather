import { cityTime, defaultCity, degrees, fetchCityRanges, isCity, localizeCity, searchCities } from './weather.js';
import { refreshInterval } from './weather-controller.js';
import { byId, element, icon, renderCity } from './render.js';
import { locale, t } from './i18n.js';
import { cityNameInLocale, loadCityCharacters } from './city-names.js';
import { lookupLocationName, readBrowserPosition } from './location.js';
import { bindCityOrderDrag } from './city-order-drag.js';

export function createCityManager({ settings, weather, read, save, hero, isSaver, motionAllowed, revealLoadedData }) {
  const cityDialog = byId('city-dialog');
  const savedCitiesList = byId('saved-cities');
  const cityAddToggle = byId('city-add-toggle');
  const cityListStatus = byId('city-list-status');
  const cancelCityDrag = bindCityOrderDrag(savedCitiesList, cityDialog, moveSavedCity, () => {
    cityListStatus.textContent = t('reorderCancelled');
  });
  const locationOption = byId('location-choice');
  const searchPanel = byId('search-panel');
  const searchForm = byId('city-form');
  const cityQuery = byId('city-query');
  const searchHint = byId('search-hint');
  const searchMessage = byId('search-message');
  const cityResults = byId('city-results');

  const savedCityList = read('city-list');
  const legacyCity = read('city');
  const cities = Array.isArray(savedCityList?.cities)
    ? [...new Map(savedCityList.cities.filter(isCity).map((place) => [place.id, place])).values()]
    : [];
  let city = cities.find((place) => place.id === savedCityList?.activeId) ?? cities[0] ??
    (isCity(legacyCity) ? legacyCity : defaultCity);
  if (!cities.length) cities.push(city);
  const pinnedCityIds = new Set(Array.isArray(savedCityList?.pinnedIds)
    ? cities.filter(({ id }) => savedCityList.pinnedIds.includes(id)).map(({ id }) => id)
    : []);
  cities.sort((a, b) => Number(pinnedCityIds.has(b.id)) - Number(pinnedCityIds.has(a.id)));
  let followsLocation = settings.location && savedCityList?.followsLocation === true;
  let locationCity = null;
  let locationStatus = settings.location ? 'locating' : '';
  let locationRequest;
  let locationNeedsFocus = false;
  let searchRequest;
  let displayedSearchResults = [];
  const cityRanges = new Map();
  let cityRangeRequest;
  const cityNames = new Map();
  const cityNameRequests = new Map();

  function weatherCity() {
    return followsLocation ? locationCity : city;
  }

  function renderWeatherCity() {
    const target = weatherCity();
    const display = target?.name ? cityForDisplay(target) : { name: t(!target && weather.data ? 'lastLocation' : 'currentLocation') };
    const cityLabel = byId(isSaver() ? 'saver-city' : 'city-label');
    const revealedName = followsLocation && target?.name && cityLabel.textContent !== display.name;
    renderCity(display);
    if (revealedName) revealLoadedData(cityLabel);
  }

  function saveCities() {
    save('city-list', { cities, activeId: city.id, followsLocation, pinnedIds: [...pinnedCityIds] });
  }

  function cityForDisplay(place) {
    const language = locale();
    const translated = cityNames.get(`${language}.${place.id}`);
    if (translated) return translated;
    if (place.locale === language || !language.startsWith('zh') || (place.locale && !place.locale.startsWith('zh'))) return place;
    return { ...place, name: cityNameInLocale(place.name, language), region: cityNameInLocale(place.region ?? '', language) };
  }

  function refreshCityName(place) {
    const language = locale();
    const key = `${language}.${place.id}`;
    if (place.locale === language || cityNames.has(key) || cityNameRequests.has(key)) return;
    function updateName() {
      if (language !== locale()) return;
      const display = cityForDisplay(place);
      if (!followsLocation && city.id === place.id) renderCity(display);
      if (!cityDialog.open) return;
      const row = savedCitiesList.querySelector(`[data-city-id="${place.id}"]`);
      if (row) {
        row.querySelector('.city-location').replaceWith(cityLocation(display));
        labelCityActions(row, display);
      }
    }
    if (place.id !== defaultCity.id && language.startsWith('zh') && (!place.locale || place.locale.startsWith('zh'))) {
      void loadCityCharacters(place.name, place.region).then(updateName);
    }
    const request = localizeCity(place, language).then((translated) => {
      cityNames.set(key, translated);
      updateName();
    }).catch(() => {
      // 无法取得翻译时保留已有地名和天气。
    }).finally(() => cityNameRequests.delete(key));
    cityNameRequests.set(key, request);
  }

  function changeWeatherTarget(previous) {
    const target = weatherCity();
    if (target && previous?.id === target.id) {
      renderWeatherCity();
      return;
    }
    weather.reset(locationStatus);
  }

  function renderLocation() {
    const message = locationStatus ? t(locationStatus) : '';
    const locating = ['locating', 'namingLocation'].includes(locationStatus);
    const locationPending = followsLocation && locating;
    hero.toggleAttribute('data-location-pending', locationPending);
    byId('saver-location-pin').toggleAttribute('hidden', !locationPending);
    byId('location-detail').inert = !settings.location;
    const name = locationCity?.name ? cityForDisplay(locationCity).name : '';
    // 定位与查询城市名进行中，城市名位置直接显示占位提示；失败等原因仍走状态行。
    const placeholder = locating ? message : '';
    const nameNode = byId('location-name');
    if (nameNode.textContent !== (name || placeholder)) {
      nameNode.textContent = name || placeholder;
      if (name && cityDialog.open) revealLoadedData(nameNode);
    }
    nameNode.toggleAttribute('data-loading', Boolean(placeholder));
    locationOption.toggleAttribute('data-loading', locating);
    if (followsLocation) locationOption.setAttribute('aria-current', 'true');
    else locationOption.removeAttribute('aria-current');
    byId('location-choice-active').hidden = !followsLocation;

    const activeMessage = followsLocation && (!isSaver() || settings.city) ? message : '';
    const temperatureBlock = byId('temperature-block');
    const loadingWeather = followsLocation && !weather.data && weather.status === 'loading';
    temperatureBlock.toggleAttribute('data-location-loading', loadingWeather);
    byId('current-condition').toggleAttribute('data-loading', loadingWeather && !locating);
    const weatherStatus = byId('location-weather-status');
    weatherStatus.classList.toggle('visually-hidden', locating);
    weatherStatus.hidden = !activeMessage;
    for (const [node, text] of [
      [weatherStatus, activeMessage],
      [byId('location-city-status'), locating ? '' : message],
    ]) {
      if (node.textContent !== text) node.textContent = text;
      node.toggleAttribute('data-loading', node !== weatherStatus && Boolean(text) && locating);
    }
  }

  function locationFailed(issue) {
    const previous = weatherCity();
    locationCity = null;
    locationStatus = issue;
    if (issue === 'locationDenied') save('forecast.location', null);
    if (followsLocation) changeWeatherTarget(previous);
    renderLocation();
  }

  async function refreshLocation() {
    if (!settings.location || locationRequest) return;
    if (!isSecureContext || !navigator.geolocation) {
      locationFailed('locationUnsupported');
      return;
    }
    const request = new AbortController();
    locationRequest = request;
    locationStatus = 'locating';
    if (followsLocation && !locationCity) changeWeatherTarget(null);
    renderLocation();

    try {
      const coords = await readBrowserPosition(navigator.geolocation);
      request.signal.throwIfAborted();

      // 天气预报不需要设备级精度，位置只在本页内保留。
      const latitude = Number(coords.latitude.toFixed(3));
      const longitude = Number(coords.longitude.toFixed(3));
      const id = `location:${latitude},${longitude}`;
      const previous = weatherCity();
      if (locationCity?.id !== id) locationCity = { id, latitude, longitude, name: '' };
      const language = locale();
      const needsName = !locationCity.name || locationCity.locale !== language;
      locationStatus = needsName ? 'namingLocation' : '';
      if (followsLocation) {
        changeWeatherTarget(previous);
        weather.refresh();
      }
      renderLocation();

      if (needsName) {
        const name = await lookupLocationName(coords, language, { signal: request.signal }).catch(() => null);
        request.signal.throwIfAborted();
        if (name) locationCity = { ...locationCity, ...name };
      }
      locationStatus = locationCity.name ? '' : 'locationNameUnavailable';
      if (followsLocation) renderWeatherCity();
      renderLocation();
    } catch (error) {
      if (request.signal.aborted) return;
      locationFailed({ 1: 'locationDenied', 3: 'locationTimeout' }[error?.code] ?? 'locationUnavailable');
    } finally {
      if (locationRequest === request) locationRequest = null;
    }
  }

  function updateLocationSetting() {
    if (settings.location) {
      void refreshLocation();
      return;
    }
    const previous = weatherCity();
    locationRequest?.abort();
    locationRequest = null;
    locationCity = null;
    locationStatus = '';
    followsLocation = false;
    save('forecast.location', null);
    saveCities();
    changeWeatherTarget(previous);
    refreshCityName(city);
    renderLocation();
  }

  function refreshLocationOnFocus() {
    // 切回标签页可能同时触发可见性与焦点事件，只消耗一次离开标记。
    if (!locationNeedsFocus || document.hidden || !document.hasFocus()) return;
    locationNeedsFocus = false;
    void refreshLocation();
  }

  function updateUnitSetting() {
    cityRangeRequest?.abort();
    cityRanges.clear();
    weather.reset(locationStatus);
  }

  function selectCity(nextCity) {
    const previous = weatherCity();
    const saved = cities.find(({ id }) => id === nextCity.id);
    if (!saved) cities.push(nextCity);
    else if (nextCity.locale === locale()) cityNames.set(`${locale()}.${nextCity.id}`, nextCity);
    city = saved ?? nextCity;
    followsLocation = false;
    saveCities();
    refreshCityName(city);
    changeWeatherTarget(previous);
    cityDialog.close();
  }

  function cityLocation(place) {
    const location = element('span', 'city-location', place.name);
    if (place.region) location.append(element('small', null, place.region));
    return location;
  }

  function placeLabel(place) {
    return [place.name, place.region].filter(Boolean).join(' · ');
  }

  function labelCityActions(row, place) {
    for (const button of row.querySelectorAll('[data-city-action]')) {
      button.setAttribute('aria-label', t(button.dataset.cityAction, { place: placeLabel(place) }));
    }
  }

  function currentCityRange(id) {
    const range = cityRanges.get(id);
    const now = new Date();
    return range && now.getTime() - range.savedAt < refreshInterval && range.date === cityTime(now, range.timezone).date
      ? range
      : null;
  }

  function renderCityRange(node, id) {
    const range = currentCityRange(id);
    const wasLoading = node.hasAttribute('data-loading');
    const loading = !range && Boolean(cityRangeRequest);
    node.toggleAttribute('data-loading', loading);
    if (!range || (!Number.isFinite(range.high) && !Number.isFinite(range.low))) {
      node.textContent = t(loading ? 'loadingCityRange' : 'noCityRange');
      return;
    }
    const high = degrees(range.high);
    const low = degrees(range.low);
    const values = element('span', 'city-card-range-values');
    values.setAttribute('aria-hidden', 'true');
    values.append(element('strong', null, high), ' / ', element('span', 'low', low));
    node.replaceChildren(values, element('span', 'visually-hidden', t('range', { high, low })));
    if (wasLoading) revealLoadedData(node);
  }

  function renderCityRanges() {
    for (const row of savedCitiesList.children) {
      renderCityRange(row.querySelector('.city-card-range'), Number(row.dataset.cityId));
    }
  }

  async function loadCityRanges() {
    cityRangeRequest?.abort();
    const missing = cities.filter(({ id }) => !currentCityRange(id));
    if (!missing.length) return;
    const request = new AbortController();
    cityRangeRequest = request;
    renderCityRanges();
    try {
      for (let offset = 0; offset < missing.length; offset += 24) {
        const batch = missing.slice(offset, offset + 24);
        try {
          const ranges = await fetchCityRanges(batch, { signal: request.signal, unit: settings.unit });
          request.signal.throwIfAborted();
          for (const [id, range] of ranges) {
            if (cities.some((place) => place.id === id)) cityRanges.set(id, { ...range, savedAt: Date.now() });
          }
          renderCityRanges();
        } catch {
          if (request.signal.aborted) return;
          // 其余批次仍可加载，失败项收尾时显示暂不可用。
        }
      }
    } finally {
      if (cityRangeRequest === request) {
        cityRangeRequest = null;
        if (cityDialog.open) renderCityRanges();
      }
    }
  }

  function settleRow(row, releasedRect) {
    if (!motionAllowed.matches || settings.performance || !releasedRect) return;
    const finish = row.getBoundingClientRect();
    const x = releasedRect.left - finish.left;
    const y = releasedRect.top - finish.top;
    if (x || y) row.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
  }

  function moveSavedCity(row, before, button, releasedRect, committed = false) {
    const rows = [...savedCitiesList.children];
    const index = rows.indexOf(row);
    let place;
    let next;
    if (committed) {
      // 拖拽期间卡片已实时插入最终位置，这里只需同步数据顺序。
      place = cities.find((item) => String(item.id) === row.dataset.cityId);
      next = index;
      if (!place) return false;
      if (cities[next] === place) {
        // 放回了原位置：只让卡片落回槽位，不改动数据。
        settleRow(row, releasedRect);
        return false;
      }
    } else {
      if (before === row || before === row.nextElementSibling) return false;
      const destination = before ? rows.indexOf(before) : rows.length;
      next = destination > index ? destination - 1 : destination;
      place = cities[index];
    }
    const hadFocus = button === document.activeElement;
    const positions = motionAllowed.matches && !settings.performance && !committed ? rows.map((item) => item.getBoundingClientRect()) : [];
    if (!committed) for (const item of rows) item.getAnimations().forEach((animation) => animation.cancel());

    if (committed) {
      cities.splice(cities.indexOf(place), 1);
      cities.splice(next, 0, place);
      settleRow(row, releasedRect);
    } else {
      cities.splice(index, 1);
      cities.splice(next, 0, place);
      if (typeof savedCitiesList.moveBefore === 'function') savedCitiesList.moveBefore(row, before);
      else savedCitiesList.insertBefore(row, before);
    }
    row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (hadFocus) button.focus({ preventScroll: true });
    updateCityOrderButtons();
    saveCities();
    cityListStatus.textContent = t('movedPlace', { place: cityForDisplay(place).name, position: next + 1, count: cities.length });
    positions.forEach((rect, oldIndex) => {
      const item = rows[oldIndex];
      const start = item === row && releasedRect ? releasedRect : rect;
      const finish = item.getBoundingClientRect();
      const x = start.left - finish.left;
      const y = start.top - finish.top;
      if (x || y) item.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 150, easing: 'ease-out' });
    });
    return true;
  }

  function setPinButton(row, button, pinned) {
    row.toggleAttribute('data-pinned', pinned);
    button.setAttribute('aria-pressed', String(pinned));
    button.title = t(pinned ? 'unpinCity' : 'pinCity');
  }

  function toggleCityPin(place, row, button) {
    cancelCityDrag();
    const pinned = !pinnedCityIds.has(place.id);
    const before = pinned ? savedCitiesList.firstElementChild :
      [...savedCitiesList.children].find((item) => item !== row && !item.hasAttribute('data-pinned')) ?? null;
    if (pinned) pinnedCityIds.add(place.id);
    else pinnedCityIds.delete(place.id);
    setPinButton(row, button, pinned);
    if (!moveSavedCity(row, before, button)) {
      updateCityOrderButtons();
      saveCities();
    }
    cityListStatus.textContent = t(pinned ? 'pinnedPlace' : 'unpinnedPlace', { place: cityForDisplay(place).name });
  }

  function cityOrderNeighbor(row, backwards) {
    const neighbor = backwards ? row.previousElementSibling : row.nextElementSibling;
    return neighbor?.hasAttribute('data-pinned') === row.hasAttribute('data-pinned') ? neighbor : null;
  }

  function updateCityOrderButtons() {
    for (const row of savedCitiesList.children) {
      const handle = row.querySelector('.city-drag-handle');
      const controls = row.querySelector('.city-order-buttons');
      const [up, down] = controls.children;
      const focused = controls.contains(document.activeElement) ? document.activeElement : null;
      up.disabled = !cityOrderNeighbor(row, true);
      down.disabled = !cityOrderNeighbor(row, false);
      handle.disabled = up.disabled && down.disabled;
      if (handle.disabled) {
        controls.hidden = true;
        handle.setAttribute('aria-expanded', 'false');
      }
      if (focused?.disabled) {
        const fallback = handle.disabled ? row.querySelector('.city-card-select') : up.disabled ? down : up;
        fallback.focus({ preventScroll: true });
      }
    }
  }

  function showSavedCities() {
    cancelCityDrag();
    savedCitiesList.replaceChildren(...cities.map((place) => {
      const row = element('li');
      row.dataset.cityId = place.id;
      const display = cityForDisplay(place);
      const choice = element('button', 'city-card-select');
      choice.type = 'button';
      choice.append(cityLocation(display));
      if (!followsLocation && place.id === city.id) choice.setAttribute('aria-current', 'true');
      const range = element('span', 'city-card-range');
      renderCityRange(range, place.id);
      choice.append(range);
      choice.addEventListener('click', () => selectCity(place));

      const actions = element('div', 'city-card-actions');
      const handle = element('button', 'city-drag-handle');
      handle.type = 'button';
      handle.dataset.cityAction = 'reorderPlace';
      handle.title = t('reorderPlace', { place: display.name });
      handle.setAttribute('aria-describedby', 'city-order-help');
      handle.setAttribute('aria-controls', `city-order-${place.id}`);
      handle.setAttribute('aria-expanded', 'false');
      handle.append(icon('grip'));
      const orderButtons = element('div', 'city-order-buttons');
      orderButtons.id = `city-order-${place.id}`;
      orderButtons.hidden = true;
      const moveByOne = (backward, button) => {
        cancelCityDrag();
        const neighbor = cityOrderNeighbor(row, backward);
        if (neighbor) moveSavedCity(row, backward ? neighbor : neighbor.nextElementSibling, button);
      };
      for (const [backward, label] of [[true, 'moveCityUp'], [false, 'moveCityDown']]) {
        const step = element('button', '', t(label));
        step.type = 'button';
        step.dataset.i18n = label;
        step.addEventListener('click', () => moveByOne(backward, step));
        orderButtons.append(step);
      }
      handle.addEventListener('click', () => {
        const open = orderButtons.hidden;
        for (const other of savedCitiesList.querySelectorAll('.city-order-buttons:not([hidden])')) {
          other.hidden = true;
          other.previousElementSibling.querySelector('.city-drag-handle').setAttribute('aria-expanded', 'false');
        }
        orderButtons.hidden = !open;
        handle.setAttribute('aria-expanded', String(open));
      });
      handle.addEventListener('keydown', (event) => {
        const backward = ['ArrowUp', 'ArrowLeft'].includes(event.key);
        if (!backward && !['ArrowDown', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        moveByOne(backward, handle);
      });
      const pin = element('button', 'city-pin');
      pin.type = 'button';
      pin.dataset.cityAction = 'pinPlace';
      pin.append(icon('pushpin'));
      setPinButton(row, pin, pinnedCityIds.has(place.id));
      pin.addEventListener('click', () => toggleCityPin(place, row, pin));

      const remove = element('button', 'city-remove');
      remove.type = 'button';
      remove.dataset.cityAction = 'removePlace';
      remove.title = t('removeCity');
      remove.disabled = cities.length === 1;
      remove.append(icon('close'));
      remove.addEventListener('click', () => {
        const previous = weatherCity();
        const index = cities.indexOf(place);
        cities.splice(index, 1);
        pinnedCityIds.delete(place.id);
        cityRanges.delete(place.id);
        if (place.id === city.id) city = cities[0];
        saveCities();
        if (!followsLocation) {
          refreshCityName(city);
          changeWeatherTarget(previous);
        }
        showSavedCities();
        showSearchResults(displayedSearchResults);
        savedCitiesList.children[Math.min(index, cities.length - 1)].querySelector('.city-card-select').focus();
        cityListStatus.textContent = t('removedPlace', { place: cityForDisplay(place).name });
      });
      actions.append(handle, pin, remove);
      row.append(choice, actions, orderButtons);
      labelCityActions(row, display);
      return row;
    }));
    updateCityOrderButtons();
  }

  function setSearchPanelOpen(open) {
    if (open) cancelCityDrag();
    cityAddToggle.setAttribute('aria-expanded', String(open));
    const label = cityAddToggle.querySelector('[data-i18n]');
    label.dataset.i18n = open ? 'closeCitySearch' : 'addCityTitle';
    label.textContent = t(label.dataset.i18n);
    searchPanel.inert = !open;
    searchPanel.hidden = !open;
    if (open) {
      searchForm.reset();
      resetSearch();
    } else {
      searchRequest?.abort();
    }
  }

  function showSearchResults(results) {
    displayedSearchResults = results;
    const rows = results.map((result) => {
      const row = element('li');
      const button = element('button');
      button.type = 'button';
      const action = t(cities.some(({ id }) => id === result.id) ? 'switchCity' : 'addCity');
      button.append(cityLocation(result), element('span', 'city-action-label', action));
      button.addEventListener('click', () => selectCity(result));
      row.append(button);
      return row;
    });
    cityResults.replaceChildren(...rows);
    cityResults.hidden = !rows.length;
  }

  function updateSearchMessage(message = '') {
    searchHint.hidden = Boolean(message);
    searchMessage.textContent = message;
  }

  function resetSearch() {
    searchRequest?.abort();
    showSearchResults([]);
    cityQuery.removeAttribute('aria-invalid');
    updateSearchMessage();
  }

  async function handleSearch(event) {
    event.preventDefault();
    if (searchPanel.hidden) return;
    resetSearch();
    const query = cityQuery.value.trim();
    if (Array.from(query).length < 2) {
      cityQuery.setAttribute('aria-invalid', 'true');
      updateSearchMessage(t('searchTooShort'));
      return;
    }
    const request = new AbortController();
    searchRequest = request;
    updateSearchMessage(t('searching'));
    try {
      const results = await searchCities(query, { locale: locale(), signal: request.signal });
      if (request.signal.aborted) return;
      showSearchResults(results);
      updateSearchMessage(results.length
        ? t(results.length === 1 ? 'foundOne' : 'foundMany', { count: results.length })
        : t('searchNoResults', { query }));
    } catch {
      if (!request.signal.aborted) updateSearchMessage(t('searchError'));
    }
  }

  byId('city-button').addEventListener('click', () => {
    setSearchPanelOpen(false);
    cityListStatus.textContent = '';
    showSavedCities();
    cityDialog.showModal();
    cities.forEach(refreshCityName);
    void loadCityRanges();
  });
  cityAddToggle.addEventListener('click', () => {
    const open = searchPanel.hidden;
    setSearchPanelOpen(open);
    cityDialog.querySelector('.dialog-scroll').scrollTop = 0;
    (open ? cityQuery : cityAddToggle).focus({ preventScroll: true });
  });
  locationOption.addEventListener('click', () => {
    const previous = weatherCity();
    if (!followsLocation) {
      followsLocation = true;
      saveCities();
    }
    // 尚无定位结果时，选择定位城市即触发一次检测，成功后自动加载对应天气。
    if (locationCity || locationRequest) changeWeatherTarget(previous);
    else void refreshLocation();
    renderLocation();
    cityDialog.close();
  });
  searchForm.addEventListener('submit', handleSearch);
  cityQuery.addEventListener('input', resetSearch);
  cityDialog.addEventListener('close', () => {
    if (cityDialog.open) return;
    searchRequest?.abort();
    cityRangeRequest?.abort();
    cityRangeRequest = null;
  });

  byId('retry-weather').addEventListener('click', () => {
    if (followsLocation && !locationCity) void refreshLocation();
    else void weather.load();
  });

  window.addEventListener('blur', () => { locationNeedsFocus = true; });
  window.addEventListener('focus', refreshLocationOnFocus);
  function onVisibilityChange() {
    if (document.hidden) locationNeedsFocus = true;
    else refreshLocationOnFocus();
  }

  function refreshNames() {
    if (!followsLocation) refreshCityName(city);
    else if (locationCity && locale().startsWith('zh')) {
      void loadCityCharacters(locationCity.name, locationCity.region).then(() => {
        renderWeatherCity();
        renderLocation();
      });
    }
  }

  function start() {
    if (!followsLocation) {
      refreshCityName(city);
      void weather.load();
    }
    void refreshLocation();
  }

  return {
    start, weatherCity, renderWeatherCity, renderLocation, refreshNames, updateUnitSetting, updateLocationSetting,
    onVisibilityChange,
    get followsLocation() { return followsLocation; },
    get locating() { return followsLocation && locationStatus === 'locating'; },
  };
}
