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
- 留言板：访客提交建议，公开显示，我这边能收到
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
- 演示在对话框关闭后自动停止动画，不占用后台资源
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

留言走一个很小的 Flask 后端，数据存在 `instance/messages.db`（SQLite），表结构在 `flask_app.py` 里自动创建。接口只有三个：

| 接口 | 说明 |
|---|---|
| `GET /api/messages?limit=30` | 最近的公开留言 |
| `POST /api/messages` | 提交留言（称呼 / 联系方式 / 内容） |
| `POST /api/messages/<id>/hide` | 下架一条留言，需要 `WALL_ADMIN_TOKEN` |

带了基本防滥用：同一 IP 20 秒只能发一条，内容去标签、限长 400 字，联系方式只入库不公开。跨域只允许 `lesliechenj.github.io` 和本机调试地址。

### 接上后端的两步

1. 找一台能跑 Python 的免费主机（推荐 PythonAnywhere，磁盘持久；Render 的免费实例重启会丢 SQLite 文件）。
2. 把地址填进 `assets/app.js` 里的 `WALL_API`：

```js
var WALL_API = "https://你的用户名.pythonanywhere.com/api/messages";
```

没填的时候不会报错：点提交会自动打开邮件客户端，把留言发到我的邮箱。

## 免费部署

### GitHub Pages（当前线上地址）

1. 新建仓库 `Lesliechenj.github.io`。
2. 把本目录推送到 `main` 分支。
3. 在仓库 Settings → Pages 里选择 `Deploy from a branch`，分支选 `main`，目录选 `/ (root)`。
4. 等待 Pages 构建完成，访问 `https://lesliechenj.github.io/`。

`.nojekyll` 已包含，避免静态资源被 Jekyll 忽略。

### PythonAnywhere（放留言后端）

1. 注册后开一个 Flask Web App，Python 版本选 3.10。
2. 把整个目录上传（或从 Git 克隆），Source code 指向这个目录。
3. 编辑 WSGI 配置文件：

```python
import sys

path = "/home/你的用户名/leslie-portfolio"
if path not in sys.path:
    sys.path.insert(0, path)

from flask_app import app as application
```

4. 在 Web 页面的 Environment variables 里可以加 `WALL_ADMIN_TOKEN`（下架留言用）。
5. Reload 后访问 `https://你的用户名.pythonanywhere.com/`，页面和接口一起可用；再把 `WALL_API` 指向它，GitHub Pages 上的留言板就通了。

### Render

仓库里的 `render.yaml` 已配置为静态站点。若要跑留言后端，需要改成 Web Service 并挂持久磁盘（免费实例的磁盘是临时的，重启会丢 SQLite）。

## 修改内容

- 文案和项目详情：`index.html`
- 颜色、字体、响应式：`assets/styles.css`
- 作品切换、预览、弹窗、主题、复制邮箱、留言板：`assets/app.js`
- 留言接口：`flask_app.py`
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
