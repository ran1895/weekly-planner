// 对 Capacitor 生成的 Android 工程做本地定制（可重复执行，幂等）
// 用法：node scripts/patch-android.mjs [versionCode] [versionName]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ANDROID = join(process.cwd(), 'android');
if (!existsSync(ANDROID)) {
  console.error('找不到 android/ 目录，先跑 pnpm exec cap add android');
  process.exit(1);
}

const versionCode = process.argv[2] || '2';
const versionName = process.argv[3] || '1.1';

// 1) 降 targetSdk 到 34：Android 15 只对 targetSdk ≥ 35 强制「边到边」，
//    降到 34 后系统会正常给状态栏留位置，工具栏不再被时间和刘海压住。
const varsPath = join(ANDROID, 'variables.gradle');
let vars = readFileSync(varsPath, 'utf8');
vars = vars.replace(/targetSdkVersion\s*=\s*\d+/g, 'targetSdkVersion = 34');
writeFileSync(varsPath, vars, 'utf8');
console.log('✓ variables.gradle  targetSdkVersion = 34');

// 2) 版本号
const gradlePath = join(ANDROID, 'app', 'build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
gradle = gradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
writeFileSync(gradlePath, gradle, 'utf8');
console.log(`✓ build.gradle      versionCode ${versionCode} / ${versionName}`);

// 3) 状态栏颜色跟随明暗模式，避免默认配色和页面打架
const res = join(ANDROID, 'app', 'src', 'main', 'res');
const write = (dir, name, content) => {
  const d = join(res, dir);
  if (!existsSync(d)) mkdirSync(d, { recursive: true });
  writeFileSync(join(d, name), content, 'utf8');
};

write('values', 'colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="appStatusBar">#FFFFFF</color>
</resources>
`);
write('values-night', 'colors.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="appStatusBar">#141920</color>
</resources>
`);
write('values', 'bools.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <bool name="lightStatusBar">true</bool>
</resources>
`);
write('values-night', 'bools.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <bool name="lightStatusBar">false</bool>
</resources>
`);

const stylesPath = join(res, 'values', 'styles.xml');
let styles = readFileSync(stylesPath, 'utf8');
const extra = `        <item name="android:statusBarColor">@color/appStatusBar</item>
        <item name="android:windowLightStatusBar">@bool/lightStatusBar</item>
`;
if (!styles.includes('appStatusBar')) {
  styles = styles.replace(
    /(<style name="AppTheme\.NoActionBar"[^>]*>)/,
    `$1\n${extra}`,
  );
  writeFileSync(stylesPath, styles, 'utf8');
  console.log('✓ styles.xml        状态栏颜色 + 深色图标');
} else {
  console.log('= styles.xml        已定制，跳过');
}
