# 周计划 · Week Planner

半小时为最小粒度的个人周计划工具。周视图排程，日视图执行，数据全部存在本地。

![周视图](assets/screenshot.png)

## 快速开始

**方式一：直接用（零依赖）**

双击 `dist/index.html`，浏览器打开即用。整个应用（JS + CSS）都内联在这一个文件里，可以随便复制到别处。

> 数据存在浏览器里，跟**浏览器**走而不是跟文件走。Chromium 系（Chrome/Edge）的 `file://` 共用一个存储域，所以同一个浏览器里移动文件通常还在；但换浏览器、换电脑、清缓存就没了，Safari 则直接禁用本地存储。这只适合尝鲜，长期用建议走方式二或部署成网页。

**方式二：开发模式**

需要 Node.js ≥ 20：

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # 重新生成 dist/
```

想先看看装满任务的效果，打开 `?demo=1`，例如 `http://localhost:5173/?demo=1`。示例数据不会写进本地存储。

**方式三：装到手机桌面（PWA）**

部署到 https 地址后（见下一节），手机浏览器打开 → 分享/菜单 → **添加到主屏幕**。之后从桌面图标启动，全屏无地址栏，断网也能用。

双击本地文件打开时没有这个能力（service worker 不支持 `file://`），除此之外功能完全一样。

## 源码与发布

- **源码**在 `source` 分支（从本地 `main` 推送：`git push origin main:source`）
- **网页**目前仍由 `main` 分支根目录的构建产物提供（早期用网页上传的方式），切换成 Actions 自动部署是后续的事
- **APK** 走 GitHub Releases：Releases → 新建 `v1.1` → 上传 `release/week-planner-v1.1.apk`，手机点链接即可下载

## 打包成 Android APK

网页版可以直接打成真正的 APK，用 **Capacitor** 把 `dist` 整个塞进安装包——装完之后**完全离线**，不需要你的 GitHub Pages 在跑。

**前提**：JDK 21、Android SDK（含 platform-35 与 build-tools）

```bash
# 1. 先构建网页
pnpm build

# 2. 生成/更新 Android 工程（第一次才需要 cap add android）
cd mobile
pnpm install
pnpm exec cap add android          # 只需一次
cp -r ../dist/* www/               # 把最新构建同步进去
pnpm exec cap sync android

# 3. 编译
set JAVA_HOME=<你的 JDK 21 路径>
set ANDROID_HOME=<你的 Android SDK 路径>
cd android && gradlew assembleDebug
```

产物：`mobile/android/app/build/outputs/apk/debug/app-debug.apk`（约 4.4 MB）

**生成工程后必须跑一次这个**（`cap add android` 的模板是 `targetSdk 35`，而 Android 15 对 35+ 强制 edge-to-edge，状态栏会压住工具栏）：

```bash
cd mobile
node scripts/patch-android.mjs 2 1.1    # 参数：versionCode / versionName
```

它做三件事：把 `targetSdkVersion` 降到 34、设置版本号、配好状态栏颜色（含深色模式）。脚本是幂等的，重复跑没问题。

**三个要注意的**

1. **这是 debug 签名**，只适合自己装，不能上架应用商店。装的时候要允许「安装未知来源应用」。
2. **APK 里的数据和浏览器里的数据是两套**。想让手机 App 用上现有安排：浏览器里 `⋯ → 导出备份`，App 里 `⋯ → 导入备份`。
3. **升级要保证签名一致**。debug 签名用的是本机 `~/.android/debug.keystore`，换电脑重新打包会导致签名不同、无法覆盖安装（只能卸载重装，数据会丢）。想长期维护，就固定用同一台机器打包，或者生成一个正式的 release keystore。

包名是 `com.ran1895.weekplanner`，桌面显示名「周计划」。

## 部署到 GitHub Pages（推荐）

仓库已配好 `.github/workflows/deploy.yml`，推送到 `main` 即自动构建发布。

- 仓库：<https://github.com/ran1895/weekly-planner>
- 站点：<https://ran1895.github.io/weekly-planner/>

**首次部署**

工作流里的 `configure-pages` 带了 `enablement: true`，第一次运行会尝试自动为仓库开启 Pages。如果它没成功，就去仓库 **Settings → Pages → Build and deployment → Source 选「GitHub Actions」**，然后 Actions 页里 **Re-run all jobs**。

**以后更新**

```bash
git add -A && git commit -m "改了什么" && git push
```

推送后自动重新构建发布，不用管 dist。

**不会用 Actions 的话**：`pnpm build` 之后把 `dist/index.html` 复制成仓库里的 `docs/index.html` 一起提交，然后 Pages 里选「Deploy from a branch → main / docs」即可，不需要任何 CI。

### 三点要注意

1. **数据不会跟着代码过去。** 服务器只托管程序，你的任务数据仍然存在各自浏览器里。之前用 `file://` 打开存的数据也搬不过去——换了域名就是换了一个存储域。要迁移得靠导出/导入 JSON（尚未实现）。
2. **免费版仓库必须公开。** 公开的是代码，不是你的任务数据，所以没有隐私问题；介意的话可以买 GitHub Pro 用私有仓库发 Pages。
3. **以后要是绑自定义域名，origin 会再变一次**，届时浏览器里的旧数据会「看起来消失」（其实还在旧域下）。

## 已实现

- **周视图**：7 × 48 半小时网格，今天高亮、当前时间线、周末淡色区分
- **日视图**：单日大图 + 右侧统计（已安排时长、完成数、完成度、分类用时分布）
- **回顾**：第三个视图。区间可选本周 / 上周 / 本月 / 全部，看总时长时间、完成率、分类占比、近 8 周或近 12 个月趋势、月历热力图（每格深浅＝当天排得多满），点任意一天或任何一根柱子直接跳到对应的日/周
- **新建**：**双击**空白格子 → 就地输入标题，回车提交；默认 1 小时（单击不响应，防滑动误触）
- **待办池**：底部常驻。想到什么先扔进去（不排期），按住拖到格子上即安排；格子里的事也能拖回池子
- **复制上周**：工具栏按钮或 `⋯` 菜单，把上一周整周搬到当前这一周；已占用的时段自动跳过，可撤销
- **移动**：拖动块体，跨天跨周，半小时吸附
- **改时长**：拖块的上/下边缘
- **编辑面板**：双击 / 右击 / 长按 500ms 打开，可改标题、日期、开始时间、时长、分类、完成状态、备注，支持复制与删除
- **撤销 / 重做**：50 步，一次拖拽只算一步
- **时间感知**：每次打开/刷新都落在当前周；今天高亮与当前时间线每 30 秒自动刷新
- **持久化**：改动后 250ms 自动存 localStorage
- **备份**：右上角 `⋯` → 导出 / 导入 JSON，导入可撤销
- **PWA**：部署到 https 后可添加到主屏幕，离线可用
- **响应式**：窄屏下工具栏收窄、日视图侧栏隐藏、周视图横向滚动
- **行高切换**：紧凑 / 宽松（窄屏放不下按钮，去 `⋯` 菜单里切）
- **深色模式**：跟随系统

## 备份与迁移

右上角 `⋯` 菜单：

- **导出备份 (.json)** —— 下载 `week-planner-2026-11-26.json`，内含 `{format, version, exportedAt, blocks}`。
- **导入备份…** —— **整体替换**当前数据（不是合并）。导入后按 `Ctrl+Z` 可完整回退，所以不必先备份再导。
- **载入示例数据** —— 塞一份演示数据，同样可 `Ctrl+Z` 撤销。

导入做了容错：日期不合法、槽位越界的条目会被跳过；`id` 重复的会重新生成；但如果一条都认不出来，会提示失败且不动现有数据。

菜单底部有一行**版本时间戳**（构建时间）。刷新后看这个时间对不对，就知道手机/浏览器有没有真的拿到新版——比猜缓存靠谱。

跨设备搬数据的标准姿势：电脑上导出 → 传到手机 → 手机上导入（反过来同理）。注意这是**覆盖**，两边都改过的话后导入的会赢。

## 快捷键

| 键 | 作用 |
|---|---|
| `Ctrl/Cmd + Z` | 撤销 |
| `Ctrl/Cmd + Shift + Z` 或 `Ctrl + Y` | 重做 |
| `Tab` | 选中时间块（键盘操作入口） |
| `↑ / ↓` | 选中块上下移动半小时 |
| `← / →` | 选中块前后移动一天 |
| `Enter` | 打开选中块的编辑面板 |
| `D` | 标记完成 / 取消完成 |
| `Ctrl/Cmd + D` | 复制一份 |
| `Delete` / `Backspace` | 删除选中块 |
| `Esc` | 关闭面板 / 取消选中 |

## 手势说明

- **单击**：什么都不发生。这是故意的——滑动列表时的手抖不会误建任务、也不会误选中。
- **双击空白格子**：新建任务并就地输入标题
- **待办池**：底部输入框回车即入池；池子里的卡片按住拖到格子上 = 安排时间，拖回池子 = 取消排期；`↓` 按钮一键排到当天第一个空档
- **双击块**：打开编辑面板
- **右击块**：打开编辑面板
- **长按块**（触屏 500ms）：打开编辑面板
- **按住拖动**：移动。触屏上「先动就是拖拽，不动满 500ms 才是编辑」，两者不打架
- **Tab 聚焦块**：键盘选中，之后可用方向键微调

## 目录结构

```
src/
  lib/
    types.ts     Block / 分类定义
    time.ts      槽位 ↔ 时间、日期计算
    layout.ts    同日重叠块的并排布局
    stats.ts     分类用时统计
    storage.ts   localStorage 读写
    backup.ts    备份导出与导入校验
  state/store.ts 状态与撤销栈（zustand）
  components/
    Toolbar.tsx    工具栏：翻页、周/日切换、行高、撤销
    TimeGrid.tsx   时间网格（周视图与日视图共用）
    BlockChip.tsx  时间块与全部指针手势
    EditPanel.tsx  编辑面板
    TaskPool.tsx   底部待办池：录入、拖拽排期、收回
    DataMenu.tsx   数据菜单：导出 / 导入 / 示例
    DaySidebar.tsx 日视图统计侧栏
    Toast.tsx      轻提示
public/
  manifest.webmanifest  PWA 清单
  sw.js                 service worker（页面网络优先）
  icons/                图标，由 scripts/make-icons.py 生成
scripts/
  smoke.mjs            无头浏览器交互冒烟测试
  make-icons.py        生成 PWA 图标
```

## 测试

`scripts/smoke.mjs` 通过 CDP 驱动无头 Edge，真实地双击、拖拽、打字、撤销、下载文件、上传文件，跑 40 项断言：

```bash
# 先 pnpm build，再起 preview
node node_modules/vite/bin/vite.js preview --port 4173
# 另开一个终端
node scripts/smoke.mjs "http://127.0.0.1:4173/?demo=1" ".shots"
```

需要浏览器以 `--remote-debugging-port=9222` 启动。

## 数据模型

```ts
interface Block {
  id: string;
  date: string;   // 'YYYY-MM-DD'，本地日期；空字符串 '' = 还在待办池里、未排期
  start: number;  // 槽位 0..47，半小时一格
  span: number;   // 占几格，>= 1
  title: string;
  color: 'work' | 'study' | 'health' | 'rest' | 'misc';
  done?: boolean;
  note?: string;
}
```

时间用**整数槽位**而不是时间戳：冲突检测、排序、时长统计全是整数运算，不涉及时区；块不跨天，`start + span ≤ 48`。

待办池没有单独的数组——**池子里的任务就是 `date === ''` 的 Block**。这样撤销快照、localStorage、JSON 导入导出全都不用改，拖进拖出只是一次字段赋值。

## 下一步（尚未实现）

- 重复规则（「每周三 14:00 固定」）
- 计划 vs 实际用时、周回顾
- iCal 导出
- 云同步（多设备一份数据，需要后端）
- 桌面打包（Tauri）
