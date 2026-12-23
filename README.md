# Prototype-Tuner · 原型微调台 2.0.1

给单文件 HTML 原型加上可视化编辑面板。可以修改文字和颜色、拖动元素、增删控件，以及让新按钮复用已有动作。

## 直接使用

1. 在 GitHub 打开 [原型微调台.html](./原型微调台.html)，点击 **Download raw file** 下载文件，再用浏览器打开。无需安装 Node.js 或启动服务器。
2. 选择可信的 UTF-8 单文件 HTML，打开下载的「可编辑」副本，点击「微调原型」。没有现成原型时可以下载 [预约示例](./微调台源码/fixtures/booking.html) 试用。
3. 用「保存副本」保留编辑面板，用「导出演示版」生成无面板版本。详见[使用说明](./原型微调台-使用说明.md)。

**工具和业务文件分开保存。** 仓库同步工具源码和发布文件。编辑记录保存在下载的 HTML 中，换电脑时请另行转移最新副本。升级时用新版工具重新导入该副本，核对改动后另存。原型自己的脚本仍会执行，导出不会自动脱敏。

## 换电脑继续开发

首次在新电脑打开终端执行以下命令。云端已有仓库时，直接进入已有目录。

```sh
git clone https://github.com/Chendh1999/Prototype-Tuner.git
cd Prototype-Tuner
```

在本地 main 分支开始工作前运行 `git pull --ff-only`。准备 Node.js 22 或 24 和 Chrome，进入仓库根目录执行以下命令。

```sh
npm ci
npm run build
npm test
```

测试默认使用已安装的 Chrome。使用其他 Chromium 浏览器时，将环境变量 `CHROME_PATH` 设为浏览器可执行文件的完整路径。测试在内存中加载本仓库的示例，拦截其他网络请求，无需业务原型或后台服务。

- 在 [template.html](./微调台源码/template.html) 修改工具首页和导入逻辑，在 [core.js](./微调台源码/core.js) 修改编辑器和导出逻辑。运行 `npm run build` 生成根目录的单文件工具。直接改生成文件会在构建时被覆盖。
- [core-v1.js](./微调台源码/core-v1.js) 用于生成旧版测试文件。保留它以验证升级时编辑记录仍然有效。
- `npm test` 先检查生成文件和源码是否同步，再运行浏览器回归测试。动态页面依靠 MutationObserver 在重绘后重新应用修改，真实业务原型仍需另行复测。
- 提交前用 `git status` 和 `git diff` 检查改动，将源码、生成文件及相关测试一并提交并推送到 GitHub。个人原型可放在已忽略的 `local/` 目录，避免误提交。

### 当前 Codex 云环境

当前 Linux 环境提供 `/usr/bin/chromium`，主目录写入及 Chromium 沙箱受限。仅在隔离的云环境中对可信的仓库测试文件使用以下命令，勿用于打开外部 HTML。测试会关闭 Chromium 自身的沙箱。

```sh
npm ci --cache=/tmp/tune-npm --no-audit --no-fund
CHROME_PATH=/usr/bin/chromium TUNE_NO_SANDBOX=1 XDG_CONFIG_HOME=/tmp/tune-config XDG_CACHE_HOME=/tmp/tune-cache npm test
```
