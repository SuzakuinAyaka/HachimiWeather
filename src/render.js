import { condition, daylightProgress, nightProgress, dayNumber, degrees, temperatureExtremes } from './weather.js';
import { formatDate, locale, t } from './i18n.js';

export const byId = (id) => document.getElementById(id);
const svgNamespace = 'http://www.w3.org/2000/svg';
// 调试用：`?weather=clear|partly|cloudy|fog|rain|storm|snow` 与 `?period=day|night`
// 强制首页天气场景，便于直接查看各种场景画面，不影响真实天气数据。
const urlScenes = new URLSearchParams(location.search);
const forcedWeather = ['clear', 'partly', 'cloudy', 'fog', 'rain', 'storm', 'snow'].includes(urlScenes.get('weather')) ? urlScenes.get('weather') : null;
const forcedPeriod = ['day', 'night'].includes(urlScenes.get('period')) ? urlScenes.get('period') : null;

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// 近景雨滴：每滴随机位置、长度、透明度、粗细、下落时长与起始相位，
// 由 CSS 动画按各自的 --d / --dl 循环，避免整块雨幕的规律感。
export function createRainDrops(count = 170) {
  const layer = byId('rain-drops');
  if (!layer) return;
  for (let i = 0; i < count; i += 1) {
    const drop = document.createElementNS(svgNamespace, 'line');
    const x = Math.random() * 2100 - 450;
    const len = 14 + Math.random() * 26;
    const angle = (18.8 + (Math.random() - .5) * 5) * Math.PI / 180;
    drop.setAttribute('x1', x.toFixed(1));
    drop.setAttribute('y1', '0');
    drop.setAttribute('x2', (x - Math.sin(angle) * len).toFixed(1));
    drop.setAttribute('y2', (Math.cos(angle) * len).toFixed(1));
    drop.setAttribute('stroke', '#dcf2f1');
    drop.setAttribute('stroke-width', (1 + Math.random()).toFixed(2));
    drop.setAttribute('stroke-opacity', (.22 + Math.random() * .45).toFixed(2));
    drop.setAttribute('stroke-linecap', 'round');
    drop.style.setProperty('--d', `${(.55 + Math.random() * .5).toFixed(2)}s`);
    drop.style.setProperty('--dl', `-${Math.random().toFixed(2)}s`);
    drop.style.setProperty('--dx', `${(-1280 * Math.tan(angle)).toFixed(0)}px`);
    layer.append(drop);
  }
}

function svgNode(tag, attributes) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export function icon(name) {
  const svg = svgNode('svg', { class: 'icon', 'aria-hidden': 'true' });
  svg.append(svgNode('use', { href: `#i-${name}` }));
  return svg;
}

const percent = (value) => Number.isFinite(value) ? `${Math.round(value)}%` : '—';
const clock = (time) => time?.slice(11, 16) ?? '—';

function dayName(date) {
  return formatDate(date, 'weekday');
}

function dayLabel(date, fallback, dateStyle) {
  const name = element('span', 'day-name', fallback);
  const number = dayNumber(date, dateStyle?.format, dateStyle?.separator, dateStyle?.pad);
  if (number) name.append(element('small', 'day-number', number));
  return name;
}

function quickForecast(days, dateStyle) {
  const rows = Array.from({ length: 7 }, (_, index) => {
    const day = days[index + 1];
    const weather = condition(day?.code, false, locale());
    const row = element('li', 'quick-day');
    const range = element('span', 'range');
    range.append(element('span', null, degrees(day?.high)), ' / ', element('span', 'low', degrees(day?.low)));
    const label = [t('tomorrow'), t('afterTomorrow')][index] ??
      (day ? dayName(day.date) : t('fallbackDay', { count: index + 1 }));
    row.append(dayLabel(day?.date, label, dateStyle), icon(weather.icon), range);
    if (day) {
      row.title = weather.label;
      row.append(element('span', 'visually-hidden', weather.label));
      range.setAttribute('aria-label', t('range', { high: degrees(day.high), low: degrees(day.low) }));
    }
    return row;
  });
  byId('quick-days').replaceChildren(...rows.slice(0, 3));
  byId('quick-extra-days').replaceChildren(...rows.slice(3));
}

function dailyForecast(days, message, dateStyle) {
  const list = byId('daily-list');
  const empty = byId('daily-empty');
  list.hidden = !days.length;
  empty.hidden = Boolean(days.length);
  empty.textContent = message;

  const lows = days.map((day) => day.low).filter(Number.isFinite);
  const highs = days.map((day) => day.high).filter(Number.isFinite);
  const start = lows.length ? Math.min(...lows) : 0;
  const span = highs.length ? Math.max(1, Math.max(...highs) - start) : 1;
  list.replaceChildren(...days.map((day, index) => {
    const weather = condition(day.code, false, locale());
    const wrapper = element('li');
    const bar = element('span', 'daily-range');
    bar.setAttribute('aria-hidden', 'true');
    if (Number.isFinite(day.low) && Number.isFinite(day.high)) {
      const fill = element('span');
      fill.style.setProperty('--range-start', `${(day.low - start) / span * 100}%`);
      fill.style.setProperty('--range-end', `${(day.high - start) / span * 100}%`);
      bar.append(fill);
    }
    const chance = element('span', 'chance', percent(day.rain));
    chance.title = t('peakPrecipitation');
    chance.prepend(element('span', 'visually-hidden', `${chance.title} `));
    wrapper.append(dayLabel(day.date, index === 0 ? t('today') : dayName(day.date), dateStyle), icon(weather.icon),
      element('span', 'daily-condition', weather.label), chance, element('span', 'low', degrees(day.low)), bar,
      element('span', 'high', degrees(day.high)));
    return wrapper;
  }));
}

function hourlyExtremes(hours) {
  const { low, high } = temperatureExtremes(hours);
  if (low === -1) return new Map();
  if (low === high) return new Map([[low, 'both']]);
  return new Map([[high, 'high'], [low, 'low']]);
}

let hourlyScrollResize;

function bindHourlyScroll(scroller, headings, rows) {
  const hours = Array.from(headings.cells).slice(1);
  let columns = [];
  let stickyWidth = 0;
  let visibleWidth = 0;
  let scrollWidth = 0;
  let clipped = -1;
  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (!scroller.isConnected) return;
      const { scrollLeft } = scroller;
      const edge = scrollLeft + stickyWidth;
      const next = columns.findIndex(({ left, right }) => left < edge - .5 && right > edge + .5);
      scroller.toggleAttribute('data-more-right', visibleWidth > 0 && scrollLeft + visibleWidth < scrollWidth - 1);
      if (next === clipped) return;
      for (const row of rows) {
        if (clipped !== -1) row.cells[clipped + 1].removeAttribute('data-hour-clipped');
        if (next !== -1) row.cells[next + 1].setAttribute('data-hour-clipped', '');
      }
      clipped = next;
    });
  };
  scroller.addEventListener('scroll', schedule, { passive: true });
  // 列的边界只在尺寸变化时读取，横向滚动只使用缓存。
  hourlyScrollResize = new ResizeObserver(() => {
    visibleWidth = scroller.clientWidth;
    scrollWidth = scroller.scrollWidth;
    stickyWidth = headings.cells[0].offsetWidth;
    columns = hours.map(({ offsetLeft, offsetWidth }) => ({ left: offsetLeft, right: offsetLeft + offsetWidth }));
    schedule();
  });
  hourlyScrollResize.observe(scroller);
  for (const cell of headings.cells) hourlyScrollResize.observe(cell);
}

function hourlyTable(hours, extremes) {
  const details = element('details', 'hourly-table');
  const scroller = element('div', 'hourly-scroll');
  scroller.tabIndex = 0;
  scroller.setAttribute('role', 'region');
  scroller.setAttribute('aria-label', t('hourlyValues'));
  const table = element('table');
  const heading = table.createTHead().insertRow();
  heading.append(element('th', null, t('localTime')));
  const body = table.createTBody();
  const temperature = body.insertRow();
  const rain = body.insertRow();
  for (const [row, label] of [[temperature, t('temperature')], [rain, t('precipitation')]]) {
    const cell = element('th', null, label);
    cell.scope = 'row';
    row.append(cell);
  }
  let previousDate = '';
  for (const [index, hour] of hours.entries()) {
    const date = hour.time.slice(0, 10);
    const cell = element('th');
    cell.scope = 'col';
    const time = element('time');
    time.dateTime = hour.time;
    const dayLabel = formatDate(date, 'short');
    time.append(element('span', date === previousDate ? 'visually-hidden' : 'hourly-date', `${dayLabel} `), clock(hour.time));
    cell.append(time);
    heading.append(cell);
    const value = element('span', 'hourly-value', degrees(hour.temperature));
    const extreme = extremes.get(index);
    if (extreme) {
      value.dataset.extreme = extreme;
      value.append(element('small', null, t(extreme)));
    }
    temperature.insertCell().append(value);
    rain.insertCell().append(element('span', 'hourly-value', percent(hour.rain)));
    previousDate = date;
  }
  scroller.append(table);
  bindHourlyScroll(scroller, heading, [heading, temperature, rain]);
  details.append(element('summary', null, t('hourlyData')), scroller);
  return details;
}

function hourlyPlot(hours, extremes) {
  const width = 576;
  const height = 120;
  const gap = width / hours.length;
  const values = hours.map((hour) => hour.temperature).filter(Number.isFinite);
  const low = values.length ? Math.floor(Math.min(...values)) - 1 : 0;
  const high = values.length ? Math.ceil(Math.max(...values)) + 1 : 1;
  const timeLabels = element('div', 'plot-times');
  const left = element('div', 'plot-scale');
  const right = element('div', 'plot-scale');
  left.append(...[high, (high + low) / 2, low].map((value) => element('span', null, values.length ? degrees(value) : '')));
  right.append(...['100%', '50%', '0%'].map((value) => element('span', null, value)));

  const svg = svgNode('svg', { class: 'hourly-chart', viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none' });
  const canvas = element('div', 'plot-canvas');
  canvas.append(svg);
  for (const y of [0, 60, 120]) svg.append(svgNode('path', { class: 'chart-grid', d: `M0 ${y}H${width}`, 'vector-effect': 'non-scaling-stroke' }));
  let line = '';
  let continues = false;
  const dots = [];
  for (const [index, hour] of hours.entries()) {
    const x = (index + .5) * gap;
    if (Number.isFinite(hour.rain)) {
      const rainHeight = height * hour.rain / 100;
      svg.append(svgNode('rect', { class: 'chart-rain', x: x - gap * .3, y: height - rainHeight, width: gap * .6, height: rainHeight, rx: 3 }));
    }
    if (Number.isFinite(hour.temperature)) {
      const y = height * (high - hour.temperature) / (high - low);
      line += `${continues ? 'L' : 'M'}${x} ${y} `;
      const extreme = extremes.get(index);
      const dot = svgNode('circle', { class: 'chart-dot', cx: x, cy: y, r: extreme ? 6 : 2.2 });
      if (extreme) {
        dot.dataset.extreme = extreme;
        dot.setAttribute('vector-effect', 'non-scaling-stroke');
        const label = element('span', 'chart-point-label', `${degrees(hour.temperature)}C`);
        label.dataset.extreme = extreme;
        label.style.setProperty('--point-x', `${x / width * 100}%`);
        label.style.setProperty('--point-y', `${y / height * 100}%`);
        canvas.append(label);
      }
      dots.push(dot);
    }
    continues = Number.isFinite(hour.temperature);
  }
  svg.append(svgNode('path', { class: 'chart-temperature', d: line, 'vector-effect': 'non-scaling-stroke' }), ...dots);
  for (const multiple of [0, .25, .5, .75, 1]) {
    const index = Math.round((hours.length - 1) * multiple);
    timeLabels.append(element('span', null, clock(hours[index].time)));
  }

  const plot = element('div', 'hourly-plot');
  plot.setAttribute('aria-hidden', 'true');
  plot.append(left, canvas, right, timeLabels);
  return plot;
}

function hourlyExtremeKey(hours, extremes) {
  const key = element('p', 'hourly-extreme-key');
  for (const [index, type] of extremes) {
    const item = element('span', null, t(type));
    item.dataset.extreme = type;
    item.append(element('span', 'visually-hidden', ` ${degrees(hours[index].temperature)}C`));
    key.append(item);
  }
  return key;
}

function hourlyForecast(hours, message) {
  const figure = byId('hourly-figure');
  const empty = byId('hourly-empty');
  figure.hidden = !hours.length;
  empty.hidden = Boolean(hours.length);
  empty.textContent = message;
  const wasOpen = figure.querySelector('details')?.open;
  hourlyScrollResize?.disconnect();
  if (!hours.length) {
    figure.replaceChildren();
    return;
  }
  const extremes = hourlyExtremes(hours);
  const table = hourlyTable(hours, extremes);
  table.open = Boolean(wasOpen);
  const items = [hourlyPlot(hours, extremes)];
  if (extremes.size) items.push(hourlyExtremeKey(hours, extremes));
  figure.replaceChildren(...items, table);
}

export function renderDaylight(days, local) {
  const day = days?.find(({ date }) => date === local?.date);
  const progress = daylightProgress(day, local?.clock);
  const night = progress === null ? nightProgress(day, local?.clock) : null;
  byId('sunrise').textContent = day?.sunrise || '—';
  byId('sunset').textContent = day?.sunset || '—';
  const sun = byId('daylight-sun');
  const moon = byId('daylight-moon');
  sun.toggleAttribute('hidden', progress === null);
  moon.toggleAttribute('hidden', night === null);
  byId('daylight-status').textContent = progress === null ? '' :
    t('daylightProgress', { time: local.clock, percent: Math.round(progress * 100) });
  if (progress === null && night === null) return;
  // 白天由太阳走弧线，夜间换成月亮从日落位置走到次日日出位置。
  // 弧线底为虚线，实线叠加层只显示已走过的部分。
  const arc = byId('daylight-path');
  const drawn = byId('daylight-progress');
  const total = arc.getTotalLength();
  const body = progress ?? night;
  const point = arc.getPointAtLength(total * body);
  drawn.setAttribute('stroke-dasharray', `${total * body} ${total}`);
  if (progress === null) {
    moon.setAttribute('transform', `translate(${point.x} ${point.y})`);
    return;
  }
  sun.setAttribute('cx', point.x);
  sun.setAttribute('cy', point.y);
}

function windValue(current) {
  if (!Number.isFinite(current?.wind)) return '—';
  const directions = t('windDirections');
  const direction = Number.isFinite(current.windDirection) ? `${directions[Math.round(current.windDirection / 45) % 8]} ` : '';
  return `${direction}${current.wind.toLocaleString(locale(), { maximumFractionDigits: 1 })} m/s`;
}

export function renderCity(city) {
  byId('city-label').textContent = city.name;
  byId('saver-city').textContent = city.name;
  byId('detail-location').textContent = [city.name, city.region].filter(Boolean).join(' · ');
}

export function renderForecast({ data, status, unit = '°C', dateStyle }) {
  const current = data?.current;
  const today = data?.daily[0];
  const { label, scene } = condition(current?.code, current?.night, locale());
  byId('top').dataset.weather = forcedWeather ?? scene;
  byId('top').dataset.period = forcedPeriod ?? (current?.night ? 'night' : 'day');
  byId('current-temperature').textContent = Number.isFinite(current?.temperature) ? Math.round(current.temperature) : '—';
  byId('current-unit').textContent = unit;
  byId('current-unit').hidden = !Number.isFinite(current?.temperature);
  byId('current-condition').textContent = current ? label : t(status === 'loading' ? 'loadingWeather' : 'weatherUnavailable');
  byId('today-range').hidden = !Number.isFinite(today?.high) && !Number.isFinite(today?.low);
  const high = degrees(today?.high);
  const low = degrees(today?.low);
  byId('today-range-full').textContent = t('range', { high, low });
  byId('today-range-compact').textContent = `${high.replace('°', '')}/${low.replace('°', '')}`;
  byId('weather-message').textContent = status === 'cached' ? t('cachedWeather') : '';
  byId('retry-weather').hidden = status !== 'error' && status !== 'cached';
  byId('detail-update').textContent = current ? t(['cached', 'refreshing'].includes(status) ? 'cachedAt' : 'updatedAt', { time: clock(current.time) }) : '';
  byId('feels-like').textContent = degrees(current?.feelsLike);
  byId('humidity').textContent = percent(current?.humidity);
  byId('wind').textContent = windValue(current);
  quickForecast(data?.daily ?? [], dateStyle);
  hourlyForecast(data?.hourly ?? [], t(status === 'loading' ? 'loadingHourly' : 'noHourly'));
  dailyForecast(data?.daily.slice(0, 7) ?? [], t(status === 'loading' ? 'loadingDaily' : 'noDaily'), dateStyle);
}
