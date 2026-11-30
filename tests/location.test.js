import assert from 'node:assert/strict';
import test from 'node:test';

test('请求一次新定位，拒绝无效坐标并传递浏览器权限错误', async () => {
  const { readBrowserPosition } = await import('../src/location.js');
  const coords = { latitude: 31.812345, longitude: 119.976543 };
  const preview = (value) => ({
    getCurrentPosition(success, failure, options) {
      assert.equal(options.maximumAge, 0);
      assert.ok(options.timeout > 0);
      success({ coords: value });
    },
  });
  assert.deepEqual(await readBrowserPosition(preview(coords)), coords);
  await assert.rejects(readBrowserPosition(preview({ ...coords, latitude: 91 })));
  const denied = { code: 1 };
  await assert.rejects(readBrowserPosition({
    getCurrentPosition(success, failure) { failure(denied); },
  }), (error) => error === denied);
});

test('用设备坐标查询地名，繁体界面优先显示城市而不是区县', async () => {
  const { lookupLocationName } = await import('../src/location.js');
  const coords = { latitude: 31.812345, longitude: 119.976543 };
  const place = await lookupLocationName(coords, 'zh-TW', { fetcher: async (url, options) => {
    assert.equal(url.origin, 'https://api.bigdatacloud.net');
    assert.equal(url.searchParams.get('latitude'), String(coords.latitude));
    assert.equal(url.searchParams.get('longitude'), String(coords.longitude));
    assert.equal(url.searchParams.get('localityLanguage'), 'zh');
    assert.equal(options.referrerPolicy, 'no-referrer');
    return { ok: true, json: async () => ({ city: '常州', locality: '新北区', principalSubdivision: '江苏', countryName: '中国' }) };
  } });
  assert.deepEqual(place, { name: '常州', region: '江蘇 · 中國', locale: 'zh-TW' });
});

test('没有有效坐标时不调用反向查询，地名缺失时可单独处理', async () => {
  const { lookupLocationName } = await import('../src/location.js');
  await assert.rejects(lookupLocationName(null, 'en', {
    fetcher: () => assert.fail('不得发起无坐标请求'),
  }));
  const failed = await lookupLocationName({ latitude: 0, longitude: 0 }, 'en', {
    fetcher: async () => ({ ok: true, json: async () => ({ principalSubdivision: 'Example Province', countryName: 'Unknown' }) }),
  });
  assert.equal(failed, null);
});
