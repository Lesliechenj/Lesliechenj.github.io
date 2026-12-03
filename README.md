# 陈俊豪 / 个人作品集

一个为 2027 届校招准备的单页作品集，现部署在 GitHub Pages：

**https://lesliechenj.github.io/**

网站用原生 HTML、CSS 和 JavaScript 手写，没有使用模板或前端框架。个人信息来自简历，项目内容来自本人的 GitHub 与 Gitee 仓库，团队项目单独标注了实际负责的部分。项目截图全部来自实际运行界面，没有使用设计稿或合成图。

## 页面结构

- 首屏：一句话定位、可切换的作品样本、当前状态与联系方式
- 作品索引：DiskLens、碎银集 CoinDiary、教师智能助手、医院排队叫号
- 案例详情：问题、我做了什么、两个取舍、结果数据、技术栈、仓库链接
- 做法：三条工作原则，每条都对应真实项目里的具体决定
- 能力矩阵：只列项目里真正用过的技术
- 关于与联系：真实姓名、学校、邮箱一键复制、GitHub、Gitee

## 交互与实现

- 作品样本支持按钮、进度条、左右方向键和触摸滑动切换
- 作品索引在桌面端悬停或聚焦时切换预览
- 案例使用原生 `<dialog>`，支持 ESC、点击遮罩关闭、深链接 `#work-disklens`
- 支持日间 / 夜间主题，主题选择写入 `localStorage`
- 支持 `prefers-reduced-motion`，无 JS 时内容仍然可见
- 全站键盘可操作，焦点环、跳过导航、屏幕阅读器标签齐全
- 中文字体按实际用字子集化，两个 WOFF2 共约 390KB
- 截图转为 WebP，首屏图片带尺寸，避免布局抖动
- 教师项目截图由本地 MySQL 数据驱动，医院项目截图来自仓库中的 Vue 版本实际运行界面

## 本地预览

```bash
cd leslie-portfolio
python -m http.server 4173
```

打开 `http://127.0.0.1:4173/`。

## 免费部署

### GitHub Pages（当前线上地址）

1. 新建仓库 `Lesliechenj.github.io`。
2. 把本目录推送到 `main` 分支。
3. 在仓库 Settings → Pages 里选择 `Deploy from a branch`，分支选 `main`，目录选 `/ (root)`。
4. 等待 Pages 构建完成，访问 `https://lesliechenj.github.io/`。

`.nojekyll` 已包含，避免静态资源被 Jekyll 忽略。

### Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Lesliechenj/Lesliechenj.github.io)

仓库里的 `render.yaml` 已配置为静态站点：

1. 在 Render 新建 Static Site，连接 GitHub 仓库。
2. Build Command 留空，Publish Directory 填 `.`。
3. 或者直接 New → Blueprint，选择仓库，Render 会读取 `render.yaml`。
4. 绑定免费域名后即可访问。

静态站点不需要 Python，也不会冷启动。若想用 Web Service 方式部署，可使用：

```bash
pip install -r requirements.txt
gunicorn flask_app:app
```

### PythonAnywhere

1. 把整个目录上传到 PythonAnywhere，或从 Git 仓库克隆。
2. 新建一个 Flask Web App，Python 版本选 3.10。
3. 把 Web 标签页里的 Source code 指向本目录。
4. 编辑 WSGI 配置文件，确保能导入本项目：

```python
import sys

path = "/home/你的用户名/leslie-portfolio"
if path not in sys.path:
    sys.path.insert(0, path)

from flask_app import app as application
```

5. Reload 后访问 `https://你的用户名.pythonanywhere.com/`。

`flask_app.py` 只暴露 `index.html`、`404.html`、`robots.txt`、`sitemap.xml` 和 `assets/`，不会把源码当静态文件发出去。

## 修改内容

- 文案和项目详情：`index.html`
- 颜色、字体、响应式：`assets/styles.css`
- 作品切换、预览、弹窗、主题、复制邮箱：`assets/app.js`
- 项目截图：`assets/img/`
- 字体子集：`assets/fonts/`
- 字体子集脚本：`tools/build-fonts.py`

改了中文文案之后，跑一条命令就能重新裁剪字体，不会再出现方框：

```bash
pip install fonttools brotli   # 只需装一次
python tools/build-fonts.py
```

脚本会自己扫 `index.html`、`404.html`、`assets/app.js`、`assets/styles.css` 里出现的所有字，
重写 `assets/fonts/glyphs.txt`，再重新生成两个 WOFF2，最后打印体积变化。
只想看会新增哪些字、不动文件，就加 `--check`：

```bash
python tools/build-fonts.py --check
```

字体源文件默认读 `C:\Windows\Fonts\NotoSansSC-VF.ttf` 和 `NotoSerifSC-VF.ttf`；
换电脑时用环境变量 `NOTO_SANS_SC` / `NOTO_SERIF_SC` 指向新路径即可。

## 访问统计（可选）

统计默认关闭，页面在没配置时一个请求都不会发出。

1. 到 [Umami](https://umami.is) 注册（有免费额度），添加站点 `lesliechenj.github.io`。
2. 复制拿到的 Website ID，填进 `index.html` 里的这一行：

```html
<meta name="umami-website-id" content="这里填 Website ID">
```

3. 推上去就生效。

除了访问量，页面还会上报两个自定义事件：`case-open`（打开某个项目案例）和
`case-close`（带停留秒数）。在 Umami 后台能直接看出哪个项目被看得最久。

## 一个部署前提

`404.html` 里的样式和图标用的是绝对路径（`/assets/...`），因为 404 可能在任意层级被触发，
相对路径会指错地方。这也意味着站点必须部署在域名根目录（当前 `lesliechenj.github.io/` 就是）。
如果以后改成子路径部署（比如 `lesliechenj.github.io/portfolio/`），这几处路径要一起改。

## 项目数据来源

- [DiskLens](https://github.com/Lesliechenj/DiskLens)：个人项目，Electron + React + TypeScript
- [CoinDiary / 碎银集](https://github.com/Lesliechenj/CoinDiary)：个人项目，Kotlin + Jetpack Compose
- [教师智能助手](https://gitee.com/sink-into-the-sea/teacher-intelligent-assistant)：4 人团队，94 次提交，本人 25 次
- [医院排队叫号系统](https://gitee.com/li-haoandilxy/hospital-queuing-and-calling)：团队项目，主仓库 133 次提交，本人 46 次
- [医院系统 Vue 版本](https://gitee.com/li-haoandilxy/hospital-vue)：本人另有 6 次提交

页面里的数字来自仓库 README、代码统计和 `git log`，没有使用占位数据。

## 参考与借鉴

做之前看了几类成熟作品，主要借鉴信息层级和交互策略，没有复制代码或视觉：

- [bchiang7/v4](https://github.com/bchiang7/v4)：单页叙事、克制的动效、键盘焦点处理
- [soumyajit4419/Portfolio](https://github.com/soumyajit4419/Portfolio)：项目卡片的信息密度与响应式布局
- [codewithsadee/vcard-personal-portfolio](https://github.com/codewithsadee/vcard-personal-portfolio)：小屏下的内容折叠和锚点导航
- [adrianhajdin/project_3D_developer_portfolio](https://github.com/adrianhajdin/project_3D_developer_portfolio)：评估过 3D 方案，最终放弃，因为首屏加载和内容清晰度不划算
- [Evavic44/portfolio-ideas](https://github.com/Evavic44/portfolio-ideas)：作品集结构的索引

## 许可

页面代码以 MIT 许可使用。项目截图、文字和作品内容归陈俊豪所有。
