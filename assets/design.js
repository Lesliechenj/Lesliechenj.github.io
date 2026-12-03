/* AIGC 有声书 · 前端设计展示页的交互
   播放是模拟的：没有音频文件，时间轴推进 + 歌词按段落切，用来演示交互本身。 */
(function () {
  "use strict";

  var player = document.getElementById("player");
  if (!player) return;

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  /* ---------------- 数据 ---------------- */

  var LYRICS = [
    "夜里十一点，海面像一块没有上漆的木板。",
    "我把飞行帽挂在仪表盘上，风从左边进来，很轻。",
    "那时候没有人相信，一个人可以这样一直飞下去。",
    "仪表盘的灯是绿的，指针一直在轻微颤动。",
    "我听见自己的呼吸，比发动机还要响。",
    "到站了。我说。没有人回答，也不需要回答。"
  ];
  var TOTAL = 222;
  var SEG = TOTAL / LYRICS.length;

  var SKIN_NOTES = {
    aurora: "<b>流光</b>：封面作为底图，<code>blur(110px)</code> 压暗后让色相 14 秒转一圈，前景三个光斑各自漂移。整块没有一张背景图。",
    starfield: "<b>星野</b>：42 颗星按 <code>(i × 37.7) % 100</code> 落位，看着散，其实每次渲染都一样；闪烁和漂移是两条独立动画，时长错峰。",
    plain: "<b>纯粹</b>：删掉所有叠加层，只留底图。前面四套的效果全是额外的 div，关掉就回到干净状态，所以切换不闪、不重排。",
    matrix: "<b>矩阵</b>：字符雨按容器实际尺寸铺 <code>ceil(宽/40) × ceil(高/40)</code> 个格子，窗口变化去抖 200ms 再重建；上面盖一层暗幕，保证歌词读得清。",
    kitty: "<b>HelloKitty</b>：红白格纹是两组正交的 <code>linear-gradient</code> 拼的，50px 一格；纯格纹会压住文字，所以又盖了一层从白到粉的柔光纱。"
  };

  /* 主题色板来自 app/web/src/themes.ts，bg/ink/accent 是为了做预览卡另外定的 */
  var THEMES = [
    { id: "mono", name: "墨白素笺", colors: ["#111111", "#666666", "#d6606f"], bg: "#fbfaf6", ink: "#111111", accent: "#d6606f" },
    { id: "snow", name: "初雪微光", colors: ["#fdfeff", "#dbe4f0", "#64748b"], bg: "#fdfeff", ink: "#334155", accent: "#64748b" },
    { id: "peach", name: "桃雾晚霞", colors: ["#ff7aa2", "#ff9e7a", "#ffd6a5"], bg: "#fff4ee", ink: "#7a3b2e", accent: "#ff7aa2" },
    { id: "berry", name: "冰莓奶昔", colors: ["#ff5da2", "#ff99c8", "#cdb4d8"], bg: "#fff1f7", ink: "#7a2b52", accent: "#ff5da2" },
    { id: "lime", name: "青柠气泡", colors: ["#aacc00", "#80ed99", "#57cc99"], bg: "#f7ffe9", ink: "#3f4d12", accent: "#7a9b00" },
    { id: "mint", name: "海盐薄荷", colors: ["#06d6a0", "#4cc9f0", "#bde0fe"], bg: "#eefcf8", ink: "#12554a", accent: "#0aa67c" },
    { id: "deepsea", name: "深海冷光", colors: ["#0f172a", "#38bdf8", "#f8fafc"], bg: "#0f172a", ink: "#eef4ff", accent: "#38bdf8" },
    { id: "aurora", name: "极光深海", colors: ["#00c2ff", "#3a86ff", "#7b2cbf"], bg: "#071426", ink: "#e8f4ff", accent: "#00c2ff" },
    { id: "nebula", name: "梦境星云", colors: ["#4361ee", "#7209b7", "#f72585"], bg: "#170a2b", ink: "#f3e8ff", accent: "#b06bff" },
    { id: "sunset", name: "日落流光", colors: ["#ff6b6b", "#ff8e53", "#ffc75f"], bg: "#fff4ec", ink: "#7a2f1a", accent: "#ff6b6b" }
  ];

  /* ---------------- 播放状态 ---------------- */

  var state = { playing: true, time: 0, rate: 1, volume: 0.8, skin: "aurora" };

  var cover = $("#pf-cover");
  var lyricBox = $("#pf-lyrics");
  var seek = $("#seek");
  var tNow = $("#t-now");
  var rangeWrap = $("#pf-range");
  var tip = $("#pf-tip");
  var toggle = $("#toggle");
  var iconPlay = $("#toggle-play");
  var iconPause = $("#toggle-pause");
  var skinNote = $("#skin-note");

  function fmt(sec) {
    if (!Number.isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + String(s).padStart(2, "0");
  }

  /* 歌词段落只建一次，之后只改 class 和两段文字 */
  var lineNodes = LYRICS.map(function (text, i) {
    var p = document.createElement("p");
    p.className = "pf-line";
    p.textContent = text;
    p.addEventListener("click", function () {
      state.time = i * SEG;
      paint();
    });
    lyricBox.appendChild(p);
    return p;
  });

  var lastIdx = -1;
  var lastInner = -1;

  function paint() {
    var idx = Math.min(LYRICS.length - 1, Math.floor(state.time / SEG));
    var inner = Math.min(1, (state.time - idx * SEG) / SEG);

    seek.value = String(state.time);
    tNow.textContent = fmt(state.time);
    rangeWrap.style.setProperty("--played", (state.time / TOTAL) * 100 + "%");

    if (idx !== lastIdx) {
      lineNodes.forEach(function (p, i) {
        p.className = "pf-line" + (i === idx ? " active" : i < idx ? " done" : "");
        if (i !== idx) p.textContent = LYRICS[i];
      });
      lastIdx = idx;
      lastInner = -1;
    }

    if (Math.abs(inner - lastInner) > 0.01) {
      var cut = Math.round(inner * LYRICS[idx].length);
      var p = lineNodes[idx];
      p.textContent = "";
      var done = document.createElement("span");
      done.className = "lyric-done";
      done.textContent = LYRICS[idx].slice(0, cut);
      var todo = document.createElement("span");
      todo.className = "lyric-todo";
      todo.textContent = LYRICS[idx].slice(cut);
      p.appendChild(done);
      p.appendChild(todo);
      lastInner = inner;
    }
  }

  function setPlaying(on) {
    state.playing = on;
    iconPlay.hidden = on;
    iconPause.hidden = !on;
    toggle.title = on ? "暂停" : "播放";
    cover.classList.toggle("is-paused", !on);
  }

  toggle.addEventListener("click", function () { setPlaying(!state.playing); });

  seek.addEventListener("input", function () {
    state.time = Number(seek.value);
    lastIdx = -1;
    paint();
  });

  rangeWrap.addEventListener("mousemove", function (event) {
    var rect = rangeWrap.getBoundingClientRect();
    var ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    tip.hidden = false;
    tip.style.left = ratio * rect.width + "px";
    tip.textContent = fmt(ratio * TOTAL);
  });

  rangeWrap.addEventListener("mouseleave", function () { tip.hidden = true; });

  /* ---------------- 上拉浮层 ---------------- */

  function bindPanel(btnId, panelId) {
    var btn = document.getElementById(btnId);
    var panel = document.getElementById(panelId);
    if (!btn || !panel) return;
    btn.addEventListener("click", function (event) {
      event.stopPropagation();
      var open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    panel.addEventListener("click", function (event) { event.stopPropagation(); });
  }

  bindPanel("btn-vol", "panel-vol");
  bindPanel("btn-rate", "panel-rate");

  document.addEventListener("click", function () {
    [["panel-vol", "btn-vol"], ["panel-rate", "btn-rate"]].forEach(function (pair) {
      var panel = document.getElementById(pair[0]);
      var btn = document.getElementById(pair[1]);
      if (panel && !panel.hidden) {
        panel.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });
  });

  $$("#panel-rate .pf-rate-opt").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.rate = Number(btn.dataset.rate);
      $$("#panel-rate .pf-rate-opt").forEach(function (b) {
        b.classList.toggle("is-on", b === btn);
      });
      $("#btn-rate").textContent = state.rate + "x";
      $("#panel-rate").hidden = true;
      $("#btn-rate").setAttribute("aria-expanded", "false");
    });
  });

  var vol = $("#vol");
  var volVal = $("#vol-val");
  var mute = $("#mute");
  var lastVolume = 0.8;

  function paintVolume() {
    vol.value = String(state.volume);
    volVal.textContent = Math.round(state.volume * 100) + "%";
  }

  vol.addEventListener("input", function () {
    state.volume = Number(vol.value);
    if (state.volume > 0) lastVolume = state.volume;
    paintVolume();
  });

  mute.addEventListener("click", function () {
    state.volume = state.volume > 0 ? 0 : lastVolume || 0.8;
    paintVolume();
  });

  /* ---------------- 皮肤 ---------------- */

  var matrixBox = $("#matrix");
  var starsBox = $("#stars");
  var kittyBox = $("#kitty");
  var stage = $("#stage");

  var MATRIX_CHARS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789";

  function buildMatrix() {
    var box = stage.getBoundingClientRect();
    var cols = Math.ceil(box.width / 40);
    var rows = Math.ceil(box.height / 40);
    var html = "";
    for (var i = 0; i < cols * rows; i++) {
      html += "<span>" + MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)] + "</span>";
    }
    matrixBox.innerHTML = html;
  }

  function buildStars() {
    if (starsBox.childElementCount) return;
    var html = "";
    for (var i = 0; i < 42; i++) {
      var x = (i * 37.7) % 100;
      var y = (i * 53.3) % 100;
      var delay = (i % 12) * 0.35;
      var dur = 1.6 + (i % 5) * 0.7;
      html += '<span class="fx-star" style="left:' + x.toFixed(2) + "%;top:" + y.toFixed(2) +
        "%;animation-delay:" + delay.toFixed(2) + "s," + (-i * 1.7).toFixed(1) +
        's;animation-duration:' + dur.toFixed(2) + 's,60s"></span>';
    }
    starsBox.innerHTML = html;
  }

  function setSkin(id) {
    state.skin = id;
    player.className = "player-full skin-" + id;
    $$("#skin-bar .pf-skin-btn").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.dataset.skin === id);
      btn.setAttribute("aria-pressed", btn.dataset.skin === id ? "true" : "false");
    });
    matrixBox.hidden = id !== "matrix";
    kittyBox.hidden = id !== "kitty";
    starsBox.hidden = id !== "starfield";

    if (id === "matrix") buildMatrix();
    if (id === "starfield") buildStars();

    skinNote.innerHTML = SKIN_NOTES[id] || "";
  }

  $$("#skin-bar .pf-skin-btn").forEach(function (btn) {
    btn.setAttribute("aria-pressed", btn.dataset.skin === "aurora" ? "true" : "false");
    btn.addEventListener("click", function () { setSkin(btn.dataset.skin); });
  });

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    if (state.skin !== "matrix") return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(buildMatrix, 200);
  });

  /* ---------------- 主题色卡 ---------------- */

  var swatches = $("#swatches");
  var preview = $("#theme-preview");
  var tpName = $("#tp-name");
  var tpLetter = $("#tp-letter");

  if (swatches) {
    THEMES.forEach(function (theme, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch" + (i === 0 ? " is-on" : "");
      btn.dataset.id = theme.id;
      btn.setAttribute("aria-pressed", i === 0 ? "true" : "false");

      var strip = document.createElement("i");
      strip.style.background = "linear-gradient(120deg," +
        theme.colors[0] + " 0 34%," + theme.colors[1] + " 34% 67%," + theme.colors[2] + " 67%)";

      var label = document.createElement("span");
      label.textContent = theme.name;

      btn.appendChild(strip);
      btn.appendChild(label);
      swatches.appendChild(btn);

      btn.addEventListener("click", function () {
        $$(".swatch").forEach(function (b) {
          b.classList.toggle("is-on", b === btn);
          b.setAttribute("aria-pressed", b === btn ? "true" : "false");
        });
        preview.style.setProperty("--tp-bg", theme.bg);
        preview.style.setProperty("--tp-ink", theme.ink);
        preview.style.setProperty("--tp-accent", theme.accent);
        tpName.textContent = theme.name;
        tpLetter.textContent = theme.name.slice(0, 1);
      });
    });

    preview.style.setProperty("--tp-bg", THEMES[0].bg);
    preview.style.setProperty("--tp-ink", THEMES[0].ink);
    preview.style.setProperty("--tp-accent", THEMES[0].accent);
    tpLetter.textContent = THEMES[0].name.slice(0, 1);
  }

  /* ---------------- 迷你条折叠 ---------------- */

  var miniBar = $("#mini-bar");
  var foldBtn = $("#fold");

  if (miniBar && foldBtn) {
    foldBtn.addEventListener("click", function () {
      miniBar.classList.add("is-folded");
    });
    var miniCover = miniBar.querySelector(".lb-cover");
    if (miniCover) {
      miniCover.addEventListener("click", function () {
        miniBar.classList.remove("is-folded");
      });
    }
  }

  var miniToggle = $("#mini-toggle");
  if (miniToggle) {
    miniToggle.addEventListener("click", function () {
      miniToggle.classList.toggle("is-paused");
    });
  }

  /* ---------------- 起 ---------------- */

  setSkin("aurora");
  setPlaying(true);
  paintVolume();
  paint();

  window.setInterval(function () {
    if (!state.playing) return;
    state.time += 0.12 * state.rate;
    if (state.time >= TOTAL) {
      state.time = TOTAL;
      setPlaying(false);
    }
    paint();
  }, 120);
})();
