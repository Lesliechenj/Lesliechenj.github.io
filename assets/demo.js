/**
 * 案例里的卫星「试一试」演示。
 * 纯前端实现：轨道用 canvas 二维投影。
 * 离开对话框时不跑动画，避免在后台空转。
 */
(function () {
  "use strict";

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

  var canvas = document.getElementById("orbit-canvas");
  if (canvas) initOrbit(canvas);
})();
