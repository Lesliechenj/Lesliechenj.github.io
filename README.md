# 陈俊豪 / 个人作品集

一个为 2027 届校招准备的单页作品集，现部署在 GitHub Pages：

**https://lesliechenj.github.io/**

网站用原生 HTML、CSS 和 JavaScript 手写，没有使用模板或前端框架。个人信息来自简历，项目内容来自本人的仓库与提交记录，团队项目单独标注了实际负责的部分。项目截图全部来自实际运行界面，没有使用设计稿或合成图。

## 页面结构

- 首屏：一句话定位、可切换的作品样本、当前状态与联系方式
- 作品索引：AIGC 有声书系统、空间态势感知与碰撞预警系统、碎银集 CoinDiary
- 案例详情：问题、我做了什么、可在页面里直接操作的「试一试」、两个取舍、结果数据、技术栈、仓库链接
- 做法：三条工作原则，每条都对应真实项目里的具体决定
- 能力矩阵：只列项目里真正用过的技术
- 留言板：访客提交建议，公开显示，带管理页可以查看联系方式和下架
- 关于与联系：真实姓名、学校、邮箱一键复制、GitHub、Gitee

## 交互与实现

- 作品样本支持按钮、进度条、左右方向键和触摸滑动切换
- 作品索引在桌面端悬停或聚焦时切换预览
- 案例使用原生 `<dialog>`，支持 ESC、点击遮罩关闭、深链接 `#work-aigc`
- 支持日间 / 夜间主题，主题选择写入 `localStorage`
- 支持 `prefers-reduced-motion`，无 JS 时内容仍然可见
- 全站键盘可操作，焦点环、跳过导航、屏幕阅读器标签齐全
- 作品预览统一套设备外框：桌面项目是浏览器窗口，手机项目是手机外框，截图底部渐隐到页面底色，避免大块裁切
- 两个案例内嵌可操作的演示：有声书是 CSS 多列翻页 + 逐句跟读高亮 + 三套皮肤；卫星是 canvas 二维轨道接近，拖时间轴即可看到擦过过程
- AIGC 另有独立的 [design.html](design.html) 前端设计页：五款播放器皮肤、十套主题、迷你条折叠，全部是真实样式而非静态截图
- 演示在对话框关闭后自动停止动画，不占用后台资源
- GitHub Pages 上留言板直接读仓库 Issues，零后端也能公开留言；访客发布时打开 GitHub 新建 Issue，点 Create 后刷新可见
- 想匿名留言时，配一个 Flask 后端即可切回 SQLite 模式；本地开发也默认走这个模式
- 留言板有骨架屏、相对时间（刚刚 / 12 分钟前）、提交后置顶并高亮、失败可重试；`⌘/Ctrl + Enter` 直接发送
- 中文字体按实际用字子集化，两个 WOFF2 共约 400KB
- 截图转为 WebP，首屏图片带尺寸，避免布局抖动
- 案例截图来自项目实际运行：两个项目都在本机真实启动后截取

## 本地预览

只看页面：

```bash
python -m http.server 4173
```

打开 `http://127.0.0.1:4173/`。

需要留言板时（本地跑后端）：

```bash
pip install -r requirements.txt
python flask_app.py        # http://127.0.0.1:5000
```

然后访问 `http://127.0.0.1:5000/`，静态页和接口同源，直接可用。

## 留言板

线上 GitHub Pages 是纯静态托管，没有可写的服务器，所以默认用仓库 **GitHub Issues** 做公开留言板：

- 页面通过 GitHub API 读取标题以 `[留言]` 开头的 open issue。
- 访客填写后打开 GitHub 新建 issue 页面，点 Create 后刷新即可看到。需要 GitHub 账号。
- 联系方式输入框在这个模式下自动隐藏，公开 issue 里不会带联系方式；想私下说可点“发邮件”。
- 想下架某条留言，在 GitHub 里关闭对应 issue 即可。
- 想改成匿名留言，再部署下面的 Flask 后端，把 `WALL_CONFIG.api` 填上即可切回 SQLite 模式。

Flask 模式的数据存在 `instance/messages.db`（SQLite），表结构在 `flask_app.py` 里自动创建。

| 接口 | 说明 |
|---|---|
| `GET /api/messages?limit=30` | 最近的公开留言 |
| `POST /api/messages` | 提交留言（称呼 / 联系方式 / 内容） |
| `POST /api/messages/<id>/hide` | 下架一条留言，需要管理口令 |
| `GET /admin?token=…` | 管理页：全部留言、联系方式、IP、下架、导出 |
| `GET /admin/export.csv?token=…` | 导出 CSV，带 BOM，Excel 打开不乱码 |

Flask 模式的防滥用：同一 IP 20 秒只能发一条，蜜罐字段拦机器人，内容去标签、限 400 字、链接超过 2 个拒收，联系方式只入库不公开。跨域只允许 `lesliechenj.github.io` 和本机调试地址。

### 管理口令

`/admin` 要口令才进得去，按顺序读：

1. 环境变量 `WALL_ADMIN_TOKEN`
2. 文件 `instance/admin_token.txt`（一行口令）

本地试：

```bash
echo "换成你自己的口令" > instance/admin_token.txt
python flask_app.py
# 打开 http://127.0.0.1:5000/admin
```

`instance/` 在 `.gitignore` 里，口令和留言都不会被提交。

### 接上后端

前端在 `index.html` 底部读一个配置对象：

```html
<script>
  window.WALL_CONFIG = { api: "" };
</script>
```

- 整站跑在 Flask 上（本机、PythonAnywhere）：留空，自动走同源 `/api/messages`。
- GitHub Pages 静态托管：留空，自动切到仓库 Issues 模式。
- 只有静态页、但另开了 Flask 后端：填后端的绝对地址。

```js
window.WALL_CONFIG = { api: "https://你的用户名.pythonanywhere.com/api/messages" };
```

三种情况都不用改 `assets/wall.js`。GitHub Issues 模式需要仓库公开且开启 Issues；默认仓库是 `Lesliechenj/Lesliechenj.github.io`，换仓库时可在 `WALL_CONFIG` 里加 `github: "owner/repo"`。

## 免费部署

### GitHub Pages（当前线上地址）

1. 新建仓库 `Lesliechenj.github.io`。
2. 把本目录推送到 `main` 分支。
3. 在仓库 Settings → Pages 里选择 `Deploy from a branch`，分支选 `main`，目录选 `/ (root)`。
4. 等待 Pages 构建完成，访问 `https://lesliechenj.github.io/`。

`.nojekyll` 已包含，避免静态资源被 Jekyll 忽略。

### PythonAnywhere（放留言后端）

免费版磁盘是持久的，SQLite 不会因为重启丢掉，比 Render 的免费实例合适。

1. 注册后进 **Web** → **Add a new web app** → **Flask** → Python 3.10（或更新版本）。
2. 上传代码，二选一：
   - 在 **Consoles → Bash** 里克隆：`git clone https://github.com/Lesliechenj/Lesliechenj.github.io.git leslie-portfolio`
   - 或在 **Files** 里把项目打包成 zip 上传，再用 `unzip` 解开
3. 装依赖：

```bash
cd ~/leslie-portfolio
pip3 install --user -r requirements.txt   # 提示找不到 pip3 就用 pip3.10
```

4. 编辑 Web 页面上的 WSGI 配置文件：

```python
import sys

path = "/home/你的用户名/leslie-portfolio"
if path not in sys.path:
    sys.path.insert(0, path)

from flask_app import app as application
```

5. 建管理口令：在 **Files** 里打开 `leslie-portfolio/instance/`，新建 `admin_token.txt`，写一行口令。没有它进不去 `/admin`。
6. 点 **Reload**，访问 `https://你的用户名.pythonanywhere.com/`，页面和留言板同时可用。
7. 如果站点继续留在 GitHub Pages：把 `index.html` 里的 `api` 填成 `https://你的用户名.pythonanywhere.com/api/messages`，推一次，GitHub 上的留言板就通了。

免费账号每三个月要去点一次续期，否则 web app 会被停掉。

### Render

`render.yaml` 已改成 Python Web Service，可以直接部署。但它免费实例的磁盘是临时的，重新部署会清空 SQLite；要长期留着留言，还是用 PythonAnywhere。

## 修改内容

- 文案和项目详情：`index.html`
- 颜色、字体、响应式：`assets/styles.css`
- 作品切换、预览、弹窗、主题、复制邮箱：`assets/app.js`
- 留言板：`assets/wall.js`
- 案例里的可操作演示：`assets/demo.js`
- 留言接口与管理页：`flask_app.py`
- 项目截图：`assets/img/`
- 字体子集：`assets/fonts/`
- 字体子集脚本：`tools/build-fonts.py`

改了中文文案之后，跑一条命令就能重新裁剪字体，不会再出现方框：

```bash
pip install fonttools brotli   # 只需装一次
python tools/build-fonts.py
```

脚本会自己扫 `index.html`、`404.html`、`assets/*.js`、`assets/styles.css` 里出现的所有字，
重写 `assets/fonts/glyphs.txt`，再重新生成两个 WOFF2，最后打印体积变化。
只想看会新增哪些字、不动文件，就加 `--check`。

## 项目数据来源

- [AIGC 有声书系统](https://gitee.com/zfz2005/Aigc)：团队项目，全仓 111 次提交，本人 38 次，全部在 Web 前端
- [空间态势感知与碰撞预警系统](https://gitee.com/sink-into-the-sea/ssa-conjunction-warning)：团队项目，43 次提交，本人 40 次，负责前端与三维场景
- [CoinDiary / 碎银集](https://github.com/Lesliechenj/CoinDiary)：个人项目，Kotlin + Jetpack Compose

页面里的数字来自仓库 README、代码统计和 `git log`，没有使用占位数据。

## 一个部署前提

`404.html` 里的样式和图标用的是绝对路径（`/assets/...`），因为 404 可能在任意层级被触发，
相对路径会指错地方。这也意味着站点必须部署在域名根目录（当前 `lesliechenj.github.io/` 就是）。
如果以后改成子路径部署（比如 `lesliechenj.github.io/portfolio/`），这几处路径要一起改。

## 许可

页面代码以 MIT 许可使用。项目截图、文字和作品内容归陈俊豪所有。
