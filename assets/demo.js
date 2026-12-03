/**
 * 案例里的两个「试一试」演示。
 * 都是纯前端实现：阅读器用 CSS 多列排版，轨道用 canvas 二维投影。
 * 离开对话框时不跑动画，避免在后台空转。
 */
(function () {
  "use strict";

  /* ---------------- 阅读器 ---------------- */

  function initReader(root) {
    var page = root.querySelector(".reader-page");
    var text = root.querySelector(".reader-text");
    var num = root.querySelector("#reader-num");
    var prevBtn = root.querySelector("#reader-prev");
    var nextBtn = root.querySelector("#reader-next");
    var playBtn = root.querySelector("#reader-play");
    var skinBtns = root.querySelectorAll(".reader-skin");

    var GAP = 44;
    var STEP = 2600;
    var index = 0;
    var pages = 1;
    var spans = [];
    var cursor = -1;
    var timer = null;

    // 拆成段落 + 句子：段落首行缩进，句子包成 span 供跟读高亮
    function splitSentences() {
      var raw = text.textContent.replace(/\s+$/, "");
      var paragraphs = raw.split(/\n\s*\n/);
      var enders = "。！？…";
      text.textContent = "";

      paragraphs.forEach(function (paragraph) {
        var line = paragraph.replace(/\s+/g, " ").trim();
        if (!line) return;

        var node = document.createElement("p");
        node.className = "rd-p";

        var buffer = "";
        for (var i = 0; i < line.length; i++) {
          buffer += line[i];
          if (enders.indexOf(line[i]) > -1) {
            node.appendChild(makeSpan(buffer));
            buffer = "";
          }
        }
        if (buffer.trim()) node.appendChild(makeSpan(buffer));
        text.appendChild(node);
      });
    }

    function makeSpan(content) {
      var span = document.createElement("span");
      span.className = "rd-s";
      span.textContent = content;
      spans.push(span);
      return span;
    }

    function inner() {
      var cs = getComputedStyle(page);
      return {
        w: page.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        h: page.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      };
    }

    function layout() {
      var box = inner();
      if (box.w < 40 || box.h < 40) return;
      text.style.width = box.w + "px";
      text.style.height = box.h + "px";
      text.style.columnWidth = box.w + "px";
      text.style.columnGap = GAP + "px";
      // 列数按实际溢出宽度算，取整避免最后只多出一两像素也算一页
      pages = Math.max(1, Math.round((text.scrollWidth + GAP) / (box.w + GAP)));
      if (index > pages - 1) index = pages - 1;
      paint();
    }

    function paint() {
      var box = inner();
      text.style.transform = "translateX(" + -index * (box.w + GAP) + "px)";
      num.textContent = index + 1 + " / " + pages;
      prevBtn.disabled = index <= 0;
      nextBtn.disabled = index >= pages - 1;
    }

    function go(delta) {
      var next = index + delta;
      if (next < 0 || next > pages - 1) return;
      index = next;
      paint();
    }

    // 让被高亮的那句留在视野里：跨列时自动翻页
    function ensureVisible(span) {
      var rect = page.getBoundingClientRect();
      for (var guard = 0; guard < 4; guard++) {
        var box = span.getBoundingClientRect();
        if (box.left < rect.left - 6) {
          index = Math.max(0, index - 1);
          paint();
        } else if (box.right > rect.right + 6) {
          index = Math.min(pages - 1, index + 1);
          paint();
        } else {
          return;
        }
      }
    }

    function clearMarks() {
      spans.forEach(function (span) {
        span.classList.remove("is-on");
      });
    }

    function stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      playBtn.textContent = "播放跟读";
      playBtn.setAttribute("aria-pressed", "false");
    }

    function tick() {
      clearMarks();
      cursor += 1;
      if (cursor >= spans.length) {
        stop();
        return;
      }
      spans[cursor].classList.add("is-on");
      ensureVisible(spans[cursor]);
    }

    function start() {
      if (timer) {
        stop();
        return;
      }
      if (cursor >= spans.length - 1) {
        cursor = -1;
        index = 0;
        paint();
      }
      playBtn.textContent = "暂停";
      playBtn.setAttribute("aria-pressed", "true");
      timer = setInterval(tick, STEP);
      tick();
    }

    prevBtn.addEventListener("click", function () {
      go(-1);
    });
    nextBtn.addEventListener("click", function () {
      go(1);
    });
    playBtn.addEventListener("click", start);

    root.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      }
    });

    skinBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        root.dataset.skin = btn.dataset.skin;
        skinBtns.forEach(function (other) {
          other.classList.toggle("is-on", other === btn);
        });
      });
    });

    var dialog = root.closest("dialog");
    if (dialog) {
      dialog.addEventListener("close", function () {
        stop();
        clearMarks();
        cursor = -1;
        index = 0;
        paint();
      });
    }

    // 站点是夜间主题时，阅读器默认也开夜间皮肤，避免一块亮白跳出来
    if (document.documentElement.getAttribute("data-theme") === "dark") {
      root.dataset.skin = "night";
      skinBtns.forEach(function (btn) {
        btn.classList.toggle("is-on", btn.dataset.skin === "night");
      });
    }

    splitSentences();

    if ("ResizeObserver" in window) {
      // 对话框打开前尺寸是 0，用 ResizeObserver 等它有了宽度再排版
      new ResizeObserver(layout).observe(page);
    }
    window.addEventListener("resize", layout);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layout);
    }
    layout();
  }

  /* ---------------- 轨道接近 ---------------- */

  function initOrbit(cv) {
    var ctx = cv.getContext("2d");
    var range = document.getElementById("orbit-time");
    var playBtn = document.getElementById("orbit-play");
    var readout = document.getElementById("orbit-readout");

    var TOTAL = 600;
    var orbitA = { radius: 0.58, speed: 2.0, phase: 0.5 };
    var orbitB = { radius: 0.7, speed: 1.28, phase: 2.762 };

    var W = 0;
    var H = 0;
    var cx = 0;
    var cy = 0;
    var unit = 1;
    var kmPerPx = 12;
    var dists = [];
    var minAt = 0;
    var t = 0;
    var raf = null;
    var playing = false;
    var started = false;

    function position(time, orbit) {
      var angle = orbit.phase + (time / TOTAL) * Math.PI * 2 * orbit.speed;
      var rx = unit * orbit.radius;
      var ry = rx * 0.46;
      return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle), rx: rx, ry: ry, angle: angle };
    }

    function distanceAt(time) {
      var a = position(time, orbitA);
      var b = position(time, orbitB);
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function measure() {
      dists = [];
      var best = Infinity;
      for (var i = 0; i <= TOTAL; i++) {
        var d = distanceAt(i);
        dists.push(d);
        if (d < best) {
          best = d;
          minAt = i;
        }
      }
      // 把最近点折算成一个好看又不夸张的数字（约 40 公里）
      kmPerPx = 40 / Math.max(best, 0.001);
    }

    function resize() {
      var rect = cv.getBoundingClientRect();
      if (!rect.width) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.round(rect.width);
      H = Math.round(rect.height);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx = W / 2;
      cy = H / 2 - 6;
      unit = Math.min(W, H) / 2 - 14;
      measure();
      if (!started) {
        started = true;
        t = Math.max(0, minAt - 120);
        range.value = String(Math.round(t));
      }
      draw();
    }

    function strokeOrbit(orbit, color) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, unit * orbit.radius, unit * orbit.radius * 0.46, 0, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.stroke();
      ctx.restore();
    }

    function drawTrail(orbit, color) {
      var p = position(t, orbit);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, p.rx, p.ry, 0, p.angle - 0.75, p.angle);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#0a0c10";
      ctx.fillRect(0, 0, W, H);

      // 背景网格
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
      ctx.lineWidth = 1;
      for (var gx = 0; gx < W; gx += 44) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (var gy = 0; gy < H; gy += 44) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }
      ctx.restore();

      // 地球
      var earthR = unit * 0.2;
      var grad = ctx.createRadialGradient(cx - earthR * 0.45, cy - earthR * 0.45, earthR * 0.12, cx, cy, earthR);
      grad.addColorStop(0, "#33506a");
      grad.addColorStop(0.55, "#1a2a38");
      grad.addColorStop(1, "#0c1218");
      ctx.beginPath();
      ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(140, 190, 220, 0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();

      strokeOrbit(orbitA, "rgba(110, 190, 210, 0.35)");
      strokeOrbit(orbitB, "rgba(214, 158, 110, 0.35)");
      drawTrail(orbitA, "rgba(126, 214, 235, 0.85)");
      drawTrail(orbitB, "rgba(233, 176, 124, 0.85)");

      var a = position(t, orbitA);
      var b = position(t, orbitB);
      var px = Math.hypot(a.x - b.x, a.y - b.y);
      var km = px * kmPerPx;

      // 连线：越近越红
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = km < 60 ? "rgba(223, 63, 39, 0.95)" : km < 300 ? "rgba(226, 160, 74, 0.9)" : "rgba(126, 214, 235, 0.55)";
      ctx.lineWidth = km < 60 ? 2 : 1.4;
      ctx.setLineDash(km < 60 ? [] : [4, 4]);
      ctx.stroke();
      ctx.restore();

      var vx = b.x - a.x;
      var vy = b.y - a.y;
      var vlen = Math.hypot(vx, vy) || 1;
      var ux = vx / vlen;
      var uy = vy / vlen;

      // 近距离时给最近点加一圈提示环
      if (km < 60) {
        ctx.beginPath();
        ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 16 + (1 - km / 60) * 8, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(223, 63, 39, " + (0.25 + (1 - km / 60) * 0.5) + ")";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 目标点：标签沿「从地球指向目标」的方向往外让开，避免压住连线
      [
        { p: a, color: "#7ed6eb", label: "A" },
        { p: b, color: "#e9b07c", label: "B" }
      ].forEach(function (item) {
        ctx.beginPath();
        ctx.arc(item.p.x, item.p.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(item.p.x, item.p.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();

        // 标签沿连线方向朝各自外侧让开，避免和另一个目标的标签、距离数字叠在一起
        var away = item.label === "A" ? 1 : -1;
        // 越靠近，标签往外让越多，避免压住两个点
        var push = 14 + 16 * Math.max(0, 1 - km / 200);
        var lx = item.p.x + ux * push * away;
        var ly = item.p.y + uy * push * away;
        ctx.font = "10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var tw = ctx.measureText(item.label).width;
        ctx.fillStyle = "rgba(10, 12, 16, 0.8)";
        ctx.fillRect(lx - tw / 2 - 4, ly - 7, tw + 8, 14);
        ctx.fillStyle = item.color;
        ctx.fillText(item.label, lx, ly);
      });

      // 距离标签：放在连线中点的上方，带深色底衬
      var mx = (a.x + b.x) / 2;
      var my = (a.y + b.y) / 2;
      var label = Math.round(km) + " km";
      ctx.font = "11px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var labelY = my - 28;
      var labelW = ctx.measureText(label).width + 12;
      ctx.fillStyle = "rgba(10, 12, 16, 0.82)";
      ctx.fillRect(mx - labelW / 2, labelY - 9, labelW, 18);
      ctx.fillStyle = km < 60 ? "#ff8b74" : "#c8d2dc";
      ctx.fillText(label, mx, labelY);
      ctx.textAlign = "start";
      ctx.textBaseline = "alphabetic";

      // 底部距离曲线
      var baseY = H - 16;
      var topY = H - 52;
      var maxD = Math.max.apply(null, dists);
      ctx.save();
      ctx.beginPath();
      for (var i = 0; i <= TOTAL; i += 3) {
        var x = (i / TOTAL) * W;
        var y = baseY - (dists[i] / maxD) * (baseY - topY);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(150, 200, 230, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();

      var cur = Math.round(t);
      var dotX = (cur / TOTAL) * W;
      var dotY = baseY - (dists[cur] / maxD) * (baseY - topY);
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#df3f27";
      ctx.fill();

      // 最近点刻度
      var minX = (minAt / TOTAL) * W;
      ctx.beginPath();
      ctx.moveTo(minX, baseY);
      ctx.lineTo(minX, baseY - 8);
      ctx.strokeStyle = "rgba(223, 63, 39, 0.7)";
      ctx.stroke();
      ctx.restore();

      // 状态文字
      var level = km < 60 ? "近距离交会" : km < 300 ? "需要关注" : "可忽略";
      var levelColor = km < 60 ? "#ff8b74" : km < 300 ? "#e6b06a" : "#8fa6b6";
      if (readout) {
        readout.textContent = "距离 " + Math.round(km) + " km · " + level;
        readout.style.color = levelColor;
      }
    }

    function loop() {
      if (cv.offsetParent === null) {
        playing = false;
        playBtn.textContent = "播放";
        playBtn.setAttribute("aria-pressed", "false");
        raf = null;
        return;
      }
      t = (t + 0.8) % TOTAL;
      range.value = String(Math.round(t));
      draw();
      raf = requestAnimationFrame(loop);
    }

    function toggle() {
      if (playing) {
        playing = false;
        if (raf) cancelAnimationFrame(raf);
        raf = null;
        playBtn.textContent = "播放";
        playBtn.setAttribute("aria-pressed", "false");
      } else {
        playing = true;
        playBtn.textContent = "暂停";
        playBtn.setAttribute("aria-pressed", "true");
        raf = requestAnimationFrame(loop);
      }
    }

    playBtn.addEventListener("click", toggle);
    range.addEventListener("input", function () {
      t = Number(range.value);
      draw();
    });

    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(cv);
    }
    window.addEventListener("resize", resize);
    resize();
  }

  var reader = document.getElementById("reader");
  if (reader) initReader(reader);

  var canvas = document.getElementById("orbit-canvas");
  if (canvas) initOrbit(canvas);
})();
