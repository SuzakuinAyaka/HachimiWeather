import assert from 'node:assert/strict';
import test from 'node:test';

test('独立语言文件包含相同的文案键、天气代码和占位参数', async () => {
  const { default: simplified } = await import('../src/locales/zh-cn.js');
  const { default: traditional } = await import('../src/locales/zh-tw.js');
  const { default: english } = await import('../src/locales/en.js');
  const placeholders = (value) => [...(typeof value === 'string' ? value.matchAll(/\{(\w+)\}/g) : [])]
    .map((match) => match[1]).sort();
  for (const dictionary of [traditional, english]) {
    assert.deepEqual(Object.keys(dictionary).sort(), Object.keys(simplified).sort());
    assert.deepEqual(Object.keys(dictionary.weatherConditions).sort(), Object.keys(simplified.weatherConditions).sort());
    for (const [key, value] of Object.entries(simplified)) {
      assert.deepEqual(placeholders(dictionary[key]), placeholders(value), key);
    }
  }
});

test('翻译使用所选字典，保留占位替换和英文的星期回退', async () => {
  const { setLocale, t } = await import('../src/i18n.js');
  setLocale('zh-TW');
  try {
    assert.equal(t('language'), '語言');
    assert.equal(t('movedPlace', { place: 'London', position: 2, count: 4 }, 'en'), 'London moved to position 2 of 4');
    assert.equal(t('afterTomorrow', undefined, 'en'), null);
    assert.equal(t('weatherConditions', undefined, 'en')[63], 'Moderate rain');
  } finally {
    setLocale('zh-CN');
  }
});

test('屏保日期在星期前补空格，已有分隔符的格式不重复添加', async () => {
  const { setLocale, formatDate } = await import('../src/i18n.js');
  setLocale('zh-CN');
  try {
    assert.equal(formatDate('2026-12-01', 'full'), '12月1日 星期二');
    // 单独星期样式在 Node 与浏览器的 ICU 数据中宽窄形式不同，只验证没有误加空格。
    assert.doesNotMatch(formatDate('2026-12-01', 'weekday'), /^\s/);
    assert.equal(formatDate('2026-12-01', 'short'), '12/1');
    setLocale('en');
    assert.equal(formatDate('2026-12-01', 'full'), 'Tuesday, December 1');
  } finally {
    setLocale('zh-CN');
  }
});
