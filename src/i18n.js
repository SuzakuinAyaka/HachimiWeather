const messages = {
  title: ['Hachimi Weather · 天气', 'Hachimi Weather · 天氣', 'Hachimi Weather'],
  description: ['随天气变化的山水屏保，以及你所在城市的逐小时和七天预报。', '隨天氣變化的山水螢幕保護程式，以及所在城市的逐小時和七天預報。', 'A landscape screensaver that changes with the weather, with hourly and seven-day forecasts for your city.'],
  settings: ['显示设置', '顯示設定', 'Display settings'],
  language: ['语言', '語言', 'Language'],
  screensaver: ['屏保', '螢幕保護', 'Screensaver'],
  exitSaver: ['退出屏保', '離開螢幕保護', 'Exit screensaver'],
  exit: ['退出', '離開', 'Exit'],
  editSaver: ['编辑屏保', '編輯螢幕保護', 'Edit screensaver'],
  done: ['完成', '完成', 'Done'],
  saverWidgets: ['屏保组件', '螢幕保護元件', 'Screensaver widgets'],
  time: ['时间', '時間', 'Time'],
  date: ['日期', '日期', 'Date'],
  city: ['城市', '城市', 'City'],
  temperatureWeather: ['气温和天气', '氣溫與天氣', 'Temperature & weather'],
  upcoming: ['未来预报', '未來預報', 'Forecast'],
  loadingWeather: ['正在获取天气', '正在取得天氣資料', 'Loading weather…'],
  weatherUnavailable: ['暂时无法获取天气', '暫時無法取得天氣資料', 'Weather is temporarily unavailable'],
  cachedWeather: ['暂时无法更新，正在显示缓存天气', '暫時無法更新，正在顯示快取天氣', 'Couldn’t update. Showing cached weather.'],
  retry: ['重新获取', '重新取得', 'Try again'],
  details: ['天气详情', '天氣詳情', 'Weather details'],
  next3: ['未来 3 天', '未來 3 天', 'Next 3 days'],
  next7: ['未来 7 天', '未來 7 天', 'Next 7 days'],
  show7: ['展开 7 天', '展開 7 天', 'Show 7 days'],
  collapse: ['收起', '收合', 'Show less'],
  next24: ['未来 24 小时', '未來 24 小時', 'Next 24 hours'],
  temperature: ['气温', '氣溫', 'Temperature'],
  precipitation: ['降水概率', '降水機率', 'Precipitation chance'],
  peakPrecipitation: ['最高降水概率', '最高降水機率', 'Peak precipitation chance'],
  loadingHourly: ['正在获取逐小时预报', '正在取得逐小時預報', 'Loading hourly forecast…'],
  noHourly: ['逐小时预报暂不可用', '逐小時預報暫時無法使用', 'Hourly forecast unavailable'],
  days7: ['7 天预报', '7 天預報', '7-day forecast'],
  loadingDaily: ['正在获取每日预报', '正在取得每日預報', 'Loading daily forecast…'],
  noDaily: ['每日预报暂不可用', '每日預報暫時無法使用', 'Daily forecast unavailable'],
  conditions: ['当前状况', '目前天氣', 'Current conditions'],
  feelsLike: ['体感温度', '體感溫度', 'Feels like'],
  humidity: ['相对湿度', '相對濕度', 'Relative humidity'],
  wind: ['风速', '風速', 'Wind speed'],
  daylight: ['日出与日落', '日出與日落', 'Sunrise & sunset'],
  sunrise: ['日出', '日出', 'Sunrise'],
  sunset: ['日落', '日落', 'Sunset'],
  daylightProgress: ['当地 {time}，白昼已过 {percent}%', '當地 {time}，白晝已過 {percent}%', '{time} local time, {percent}% of daylight elapsed'],
  weatherSource: ['天气数据', '天氣資料', 'Weather data'],
  citySource: ['地名数据', '地名資料', 'Place names'],
  toTop: ['回到顶部', '回到頂端', 'Back to top'],
  manageCities: ['城市管理', '城市管理', 'Manage cities'],
  close: ['关闭', '關閉', 'Close'],
  searchCities: ['搜索城市', '搜尋城市', 'Search cities'],
  cityName: ['城市名称', '城市名稱', 'City name'],
  search: ['搜索', '搜尋', 'Search'],
  searchExample: ['例如：北京、London', '例如：臺北、London', 'e.g. London, 北京'],
  searchHint: ['输入至少 2 个字符开始搜索。支持简体、繁体、拼音和英文地名。', '輸入至少 2 個字元開始搜尋。支援繁體、簡體、拼音和英文地名。', 'Enter at least 2 characters to start. Search in English, pinyin, or simplified or traditional Chinese.'],
  searchTooShort: ['请输入至少 2 个字符再搜索。', '請輸入至少 2 個字元再搜尋。', 'Enter at least 2 characters to search.'],
  searching: ['正在搜索…', '正在搜尋…', 'Searching…'],
  searchNoResults: ['未找到“{query}”。试试另一种写法、拼音或英文名，或在逗号后加上省份或国家。', '找不到「{query}」。試試另一種寫法、拼音或英文名稱，也可在逗號後加上省份或國家。', 'No matches for “{query}”. Try another spelling, pinyin or the English name, or add a comma followed by the region or country.'],
  searchError: ['暂时无法搜索城市。请检查网络连接后重试。', '暫時無法搜尋城市。請檢查網路連線後再試一次。', 'City search is temporarily unavailable. Check your connection and try again.'],
  foundOne: ['找到 {count} 个地点', '找到 {count} 個地點', 'Found {count} location'],
  foundMany: ['找到 {count} 个地点', '找到 {count} 個地點', 'Found {count} locations'],
  savedCities: ['常用城市', '常用城市', 'Saved cities'],
  location: ['定位', '定位', 'Location'],
  enableLocation: ['启用定位', '啟用定位', 'Enable location'],
  locationPrivacy: ['开启后，浏览器会请求定位权限。坐标会发送给 BigDataCloud 查询地名。选用当前位置后，Open-Meteo 会用坐标提供天气。', '開啟後，瀏覽器會要求定位權限。座標會傳送給 BigDataCloud 查詢地名。選用目前位置後，Open-Meteo 會用座標提供天氣。', 'Your browser will ask for location permission. Coordinates are sent to BigDataCloud for the place name and to Open-Meteo for weather when you select your current location.'],
  currentLocation: ['当前位置', '目前位置', 'Current location'],
  locating: ['正在定位…', '正在定位…', 'Finding your location…'],
  namingLocation: ['正在查询城市名称…', '正在查詢城市名稱…', 'Looking up the city name…'],
  locationUnsupported: ['定位需要 HTTPS 或本地预览，以及支持定位的浏览器。', '定位需要 HTTPS 或本機預覽，以及支援定位的瀏覽器。', 'Location requires HTTPS or a local preview and a browser that supports geolocation.'],
  locationDenied: ['浏览器未允许定位。请检查此站点的定位权限。', '瀏覽器未允許定位。請檢查此網站的定位權限。', 'Location permission was denied. Check this site’s location permissions.'],
  locationUnavailable: ['暂时无法取得设备位置。', '暫時無法取得裝置位置。', 'Your device’s location is temporarily unavailable.'],
  locationTimeout: ['定位超时，请重试。', '定位逾時，請再試一次。', 'Finding your location timed out. Try again.'],
  locationNameUnavailable: ['已定位，暂时无法取得城市名称。', '已定位，暫時無法取得城市名稱。', 'Location found. The city name is temporarily unavailable.'],
  addCityTitle: ['添加城市', '新增城市', 'Add city'],
  pinCity: ['固定置顶', '固定置頂', 'Pin to top'],
  unpinCity: ['取消置顶', '取消置頂', 'Unpin'],
  pinPlace: ['固定置顶 {place}', '固定置頂 {place}', 'Pin {place} to top'],
  pinnedPlace: ['已置顶 {place}', '已置頂 {place}', 'Pinned {place}'],
  unpinnedPlace: ['已取消置顶 {place}', '已取消置頂 {place}', 'Unpinned {place}'],
  dragToReorder: ['拖动调整顺序', '拖曳調整順序', 'Drag to reorder'],
  reorderPlace: ['调整 {place} 的顺序', '調整 {place} 的順序', 'Reorder {place}'],
  cityOrderHelp: ['在拖拽把柄上按方向键调整顺序。', '在拖曳把手上按方向鍵調整順序。', 'Use the arrow keys on the drag handle to reorder.'],
  loadingCityRange: ['加载气温…', '載入氣溫…', 'Loading temps…'],
  noCityRange: ['气温暂不可用', '氣溫暫時無法使用', 'Temperatures unavailable'],
  movedPlace: ['{place} 已移到第 {position} 位，共 {count} 个城市', '{place} 已移到第 {position} 位，共 {count} 個城市', '{place} moved to position {position} of {count}'],
  reorderCancelled: ['已取消拖拽排序', '已取消拖曳排序', 'Drag reordering cancelled'],
  results: ['搜索结果', '搜尋結果', 'Search results'],
  active: ['当前', '目前', 'Active'],
  switchCity: ['切换', '切換', 'Switch'],
  addCity: ['添加并切换', '新增並切換', 'Add & switch'],
  removeCity: ['移除城市', '移除城市', 'Remove city'],
  removePlace: ['移除 {place}', '移除 {place}', 'Remove {place}'],
  removedPlace: ['已移除 {place}', '已移除 {place}', 'Removed {place}'],
  appearance: ['外观', '外觀', 'Appearance'],
  theme: ['主题', '主題', 'Theme'],
  system: ['跟随系统', '跟隨系統', 'System'],
  light: ['浅色', '淺色', 'Light'],
  dark: ['深色', '深色', 'Dark'],
  weatherDisplay: ['天气显示', '天氣顯示', 'Weather display'],
  compactRange: ['简化今日高低温', '簡化今日高低溫', 'Compact high and low'],
  expandedForecast: ['默认展开 7 天预报', '預設展開 7 天預報', 'Show 7 days by default'],
  motionPerformance: ['动效与性能', '動畫與效能', 'Motion & performance'],
  motion: ['背景动效', '背景動畫', 'Background animation'],
  performance: ['性能兼容模式', '效能相容模式', 'Performance mode'],
  performanceHint: ['使用原有配色面板，关闭磨砂模糊。', '使用原有配色面板，關閉毛玻璃模糊效果。', 'Uses the original panel colors and turns off frosted blur.'],
  today: ['今天', '今天', 'Today'],
  tomorrow: ['明天', '明天', 'Tomorrow'],
  afterTomorrow: ['后天', '後天', null],
  fallbackDay: ['第 {count} 天', '第 {count} 天', 'Day {count}'],
  high: ['最高', '最高', 'High'],
  low: ['最低', '最低', 'Low'],
  both: ['最高／最低', '最高／最低', 'High / low'],
  range: ['最高 {high}，最低 {low}', '最高 {high}，最低 {low}', 'High {high}, low {low}'],
  localTime: ['当地时间', '當地時間', 'Local time'],
  hourlyValues: ['逐小时数值，可横向滚动', '逐小時數值，可水平捲動', 'Hourly values, scroll horizontally'],
  hourlyData: ['逐小时数据', '逐小時資料', 'Hourly data'],
  updatedAt: ['数据时间 {time}（当地）', '資料時間 {time}（當地）', 'Updated {time} local time'],
  cachedAt: ['缓存天气 {time}（当地）', '快取天氣 {time}（當地）', 'Cached at {time} local time'],
  windDirections: [
    ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'],
    ['北風', '東北風', '東風', '東南風', '南風', '西南風', '西風', '西北風'],
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  ],
};

const locales = ['zh-CN', 'zh-TW', 'en'];
let currentLocale = locales[0];
const dateFormatters = new Map();

export function resolveLocale(preferred, browserLanguages = []) {
  if (locales.includes(preferred)) return preferred;
  for (const language of browserLanguages) {
    const tag = language.toLowerCase().split('-');
    if (tag[0] === 'en') return 'en';
    if (tag[0] === 'zh') {
      if (tag.includes('hans')) return 'zh-CN';
      return tag.some((part) => ['hant', 'tw', 'hk', 'mo'].includes(part)) ? 'zh-TW' : 'zh-CN';
    }
  }
  return locales[0];
}

export function locale() {
  return currentLocale;
}

export function setLocale(value) {
  currentLocale = resolveLocale(value);
}

export function localized(variants, language = currentLocale) {
  const index = locales.indexOf(language);
  return variants[index < 0 ? 0 : index];
}

export function t(key, values) {
  const message = localized(messages[key]);
  return values ? message.replace(/\{(\w+)\}/g, (_, name) => values[name]) : message;
}

export function formatDate(date, style) {
  const key = `${currentLocale}.${style}`;
  if (!dateFormatters.has(key)) {
    const options = {
      full: { month: 'long', day: 'numeric', weekday: 'long' },
      short: { month: 'numeric', day: 'numeric' },
      weekday: { weekday: 'short' },
    };
    // API 日期已是城市当地日期，按 UTC 格式化可避免浏览器时区改变日期。
    dateFormatters.set(key, new Intl.DateTimeFormat(currentLocale, { ...options[style], timeZone: 'UTC' }));
  }
  return dateFormatters.get(key).format(new Date(`${date}T12:00:00Z`));
}

export function translatePage(document) {
  document.documentElement.lang = currentLocale;
  document.title = t('title');
  document.querySelector('meta[name="description"]').content = t('description');
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.dataset.i18n);
  }
  for (const node of document.querySelectorAll('[data-i18n-label]')) {
    node.setAttribute('aria-label', t(node.dataset.i18nLabel));
  }
  const query = document.getElementById('city-query');
  query.placeholder = t('searchExample');
}
