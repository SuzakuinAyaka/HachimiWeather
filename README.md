# Hachimi Weather

**随天气和昼夜变化的风景天气页，也可以用作全屏屏保。**

打开页面就能看当前城市的气温和未来几天的天气。想知道几点可能下雨，向下滚动就能看逐小时曲线。把页面留在副屏上时，可以切换到屏保，让风景、当地时间和天气一起显示。

[功能](#功能) · [本地运行](#本地运行) · [静态部署](#静态部署) · [数据与隐私](#数据与隐私)

![天气首页。山湖风景前显示北京当前气温和未来三天预报](docs/screenshots/weather.jpg)

## 界面预览

| 全屏屏保 | 壁纸选择 |
| --- | --- |
| [![深色屏保显示星空草原、当地时间和气温](docs/screenshots/screensaver.jpg)](docs/screenshots/screensaver.jpg) | [![背景面板中选中苏州园林并立即预览](docs/screenshots/wallpapers.jpg)](docs/screenshots/wallpapers.jpg) |

![天气详情。逐小时气温和降水概率图、七天预报、当前状况和日出日落](docs/screenshots/forecast.jpg)

截图取自实际页面，天气数值为演示数据。

## 功能

- **天气预报** · 首页显示当前气温和未来 3 天预报，可展开到 7 天。详情页提供未来 24 小时的气温与降水概率、体感温度、湿度、风向风速，以及日出日落。
- **城市管理** · 首次打开显示北京。点左下角城市名可搜索和保存常用城市，支持简体、繁体、拼音和英文。城市可拖动或用方向键排序，也可置顶。
- **全屏屏保** · 可单独选择是否显示当地时钟、日期、城市、气温和预报。工具栏会自动收起，移到右上角或轻触屏幕即可唤回。支持的浏览器会在屏保期间请求保持屏幕亮起。
- **动态背景** · 内置自然、园林、城市和画作主题，随天气与昼夜改变画面。可以上传自己的壁纸，调节亮度与模糊，也可以设置按顺序或随机轮播。
- **显示偏好** · 支持简体中文、繁體中文和 English，可选择明暗模式、温度单位和日期格式。偏好和自定义壁纸保存在当前浏览器。

## 本地运行

项目使用原生 HTML、CSS、JavaScript 和 SVG，站点可直接部署，无需安装项目依赖、启动后端或构建。使用 Node.js 22 或更新版本预览和运行测试。

```sh
npm start
```

打开 [http://127.0.0.1:43173/](http://127.0.0.1:43173/) 查看页面。运行 `npm test` 执行测试。

### 调试

查询参数只覆盖当前页面的场景效果，天气数据仍来自预报接口。参数可组合，也不会写入显示设置。

| 参数 | 可选值 |
| --- | --- |
| `theme` | `light`、`dark` |
| `weather` | `clear`、`partly`、`cloudy`、`fog`、`rain`、`storm`、`snow` |
| `period` | `day`、`night` |

启动本地预览后，可直接打开[深色雪夜示例](http://127.0.0.1:43173/?weather=snow&period=night&theme=dark)，或查看[全部场景组合](debug-urls.md)。

要添加界面语言，可参考 [现有翻译字典](src/locales/) 新建语言文件，再到 [src/i18n.js](src/i18n.js) 的 `catalogs` 中注册。

## 静态部署

在 GitHub 仓库的 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。推送默认分支后，[工作流](.github/workflows/pages.yml)会先跑测试，再部署到 Pages。也可以在 **Actions → 测试与部署 GitHub Pages** 中选默认分支手动运行。其他分支和拉取请求只运行测试。

部署到其他静态托管服务时，一起发布 `index.html`、`assets/` 和 `src/` 即可。页面支持部署在仓库子路径，访客的浏览器需要能访问 Open-Meteo。

## 数据与隐私

- 天气和城市搜索来自 Open-Meteo，城市地名数据来自 GeoNames。Open-Meteo 的免费接口适用于非商业用途。[Open-Meteo 接口与用量](https://open-meteo.com/en/pricing) · [GeoNames](https://www.geonames.org/)
- 浏览器按城市缓存最近一次预报。打开页面或切换城市时，如果缓存属于该城市的当地当天且在三小时内，会先显示缓存，同时请求最新数据。天气每 15 分钟更新，更新失败时会标记仍在使用的缓存。
- 定位默认关闭，需要 HTTPS 或本地预览。开启并获得浏览器授权后，设备坐标会发给 BigDataCloud 查询地名。选用当前位置查天气时，保留到小数点后三位的坐标会发给 Open-Meteo。定位缓存只保留最近一次预报和用于匹配的大致区域，关闭定位会清除这份缓存。[BigDataCloud 客户端接口说明](https://www.bigdatacloud.com/docs/article/why-is-reverse-geocoding-api-free)
- 简繁地名字符映射取自 OpenCC 1.4.2。[上游字表](https://github.com/BYVoid/OpenCC/tree/ver.1.4.2/data/dictionary) · [OpenCC 的 Apache-2.0 许可证](assets/opencc-license.txt)
