(function () {
  "use strict";

  document.documentElement.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var projects = ["aigc", "ssa", "coindairy"];
  var meta = {
    aigc: {
      type: "团队项目 / 前端负责人",
      title: "AIGC 有声书系统",
      desc: "111 次提交里我写了 38 次，全部落在 Web 前端。"
    },
    ssa: {
      type: "团队项目 / 三维可视化",
      title: "空间态势感知",
      desc: "把一万六千颗在轨目标筛到几百个候选，再在三维场景里比对轨道。"
    },
    coindairy: {
      type: "个人项目 / Android",
      title: "碎银集 CoinDiary",
      desc: "把每日预算做成一张小票，让“今天花了多少”一眼可见。"
    }
  };

  /* 访问统计：只有 index.html 里填了 Umami 站点 ID 才会生效，否则什么都不做 */
  function track(name, data) {
    if (!window.umami || typeof window.umami.track !== "function") return;
    try {
      window.umami.track(name, data);
    } catch (error) {}
  }

  /* Theme */
  var themeButton = document.querySelector(".theme-toggle");
  var themeLabel = themeButton ? themeButton.querySelector(".theme-label") : null;
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme, persist) {
    var isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    if (themeButton) {
      themeButton.setAttribute("aria-pressed", String(isDark));
      themeButton.setAttribute("aria-label", isDark ? "切换到日间模式" : "切换到夜间模式");
      if (themeLabel) themeLabel.textContent = isDark ? "日间" : "夜间";
    }
    if (themeMeta) themeMeta.setAttribute("content", isDark ? "#151713" : "#f3f0e8");
    if (persist) {
      try {
        localStorage.setItem("chenjunhao-theme", isDark ? "dark" : "light");
      } catch (error) {}
    }
  }

  var currentTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  applyTheme(currentTheme, false);

  if (themeButton) {
    themeButton.addEventListener("click", function () {
      currentTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(currentTheme, true);
    });
  }

  /* Clock */
  var clock = document.getElementById("local-clock");
  if (clock) {
    var timeFormat = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    var updateClock = function () {
      clock.textContent = "中国标准时间 " + timeFormat.format(new Date());
    };
    updateClock();
    window.setInterval(updateClock, 30000);
  }

  /* Mobile navigation */
  var menuButton = document.querySelector(".menu-toggle");
  var mobileNav = document.getElementById("mobile-nav");

  function setMenu(open) {
    if (!menuButton || !mobileNav) return;
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
    mobileNav.hidden = !open;
  }

  if (menuButton) {
    menuButton.addEventListener("click", function () {
      setMenu(menuButton.getAttribute("aria-expanded") !== "true");
    });
  }

  if (mobileNav) {
    mobileNav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false);
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && mobileNav && !mobileNav.hidden) {
      setMenu(false);
      if (menuButton) menuButton.focus();
    }
  });

  document.addEventListener("click", function (event) {
    if (!mobileNav || mobileNav.hidden) return;
    if (event.target.closest(".site-head") || event.target.closest("#mobile-nav")) return;
    setMenu(false);
  });

  /* Reveal on scroll */
  var revealItems = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (!reduceMotion && "IntersectionObserver" in window) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealItems.forEach(function (item) {
      revealObserver.observe(item);
    });
  } else {
    revealItems.forEach(function (item) {
      item.classList.add("is-visible");
    });
  }

  /* Specimen stack */
  var stack = document.getElementById("spec-stack");
  var cards = stack ? Array.prototype.slice.call(stack.querySelectorAll(".spec-card")) : [];
  var segments = Array.prototype.slice.call(document.querySelectorAll(".spec-seg"));
  var currentLabel = document.getElementById("spec-current");
  var status = document.getElementById("spec-status");
  var prevButton = document.getElementById("spec-prev");
  var nextButton = document.getElementById("spec-next");
  var activeIndex = 0;

  function updateStack(nextIndex, moveFocus) {
    if (!cards.length) return;
    activeIndex = (nextIndex + cards.length) % cards.length;

    cards.forEach(function (card, index) {
      var position = (index - activeIndex + cards.length) % cards.length;
      card.setAttribute("data-pos", String(position));
      card.classList.toggle("is-active", position === 0);
      card.tabIndex = position === 0 ? 0 : -1;
      card.setAttribute("aria-hidden", position === 0 ? "false" : "true");
    });

    segments.forEach(function (segment, index) {
      var active = index === activeIndex;
      segment.classList.toggle("is-active", active);
      if (active) {
        segment.setAttribute("aria-current", "true");
      } else {
        segment.removeAttribute("aria-current");
      }
    });

    if (currentLabel) currentLabel.textContent = String(activeIndex + 1).padStart(2, "0");
    if (status) {
      status.textContent =
        "当前作品 " + (activeIndex + 1) + " / " + cards.length + "：" + meta[projects[activeIndex]].title;
    }
    if (moveFocus) {
      cards[activeIndex].focus({ preventScroll: true });
    }
  }

  cards.forEach(function (card, index) {
    card.setAttribute("data-pos", String(index));
    card.addEventListener("click", function (event) {
      if (suppressClick) {
        event.preventDefault();
        return;
      }
      if (index === activeIndex) {
        openCase(projects[index], card);
      } else {
        updateStack(index, false);
      }
    });
  });

  if (prevButton) {
    prevButton.addEventListener("click", function () {
      updateStack(activeIndex - 1, false);
    });
  }

  if (nextButton) {
    nextButton.addEventListener("click", function () {
      updateStack(activeIndex + 1, false);
    });
  }

  segments.forEach(function (segment, index) {
    segment.addEventListener("click", function () {
      updateStack(index, false);
    });
  });

  if (stack) {
    stack.addEventListener("keydown", function (event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      updateStack(activeIndex + (event.key === "ArrowRight" ? 1 : -1), true);
    });
  }

  var dragStartX = 0;
  var dragStartY = 0;
  var dragging = false;
  var suppressClick = false;

  if (stack) {
    stack.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      dragging = true;
      suppressClick = false;
      try {
        stack.setPointerCapture(event.pointerId);
      } catch (error) {}
    });

    stack.addEventListener("pointerup", function (event) {
      if (!dragging) return;
      dragging = false;
      var dx = event.clientX - dragStartX;
      var dy = event.clientY - dragStartY;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
        suppressClick = true;
        updateStack(activeIndex + (dx < 0 ? 1 : -1), false);
        window.setTimeout(function () {
          suppressClick = false;
        }, 80);
      }
    });

    stack.addEventListener("pointercancel", function () {
      dragging = false;
      suppressClick = false;
    });
  }

  updateStack(0, false);

  /* Work index preview */
  var workRows = Array.prototype.slice.call(document.querySelectorAll(".work-row"));
  var previewSlides = Array.prototype.slice.call(document.querySelectorAll(".preview-slide"));
  var previewIndex = document.getElementById("preview-index");
  var previewType = document.getElementById("preview-type");
  var previewTitle = document.getElementById("preview-title");
  var previewDesc = document.getElementById("preview-desc");

  function setPreview(project) {
    previewSlides.forEach(function (slide) {
      slide.classList.toggle("is-active", slide.getAttribute("data-preview") === project);
    });
    workRows.forEach(function (row) {
      row.classList.toggle("is-active", row.getAttribute("data-project") === project);
    });

    var item = meta[project];
    if (!item) return;
    if (previewIndex) previewIndex.textContent = String(projects.indexOf(project) + 1).padStart(2, "0");
    if (previewType) previewType.textContent = item.type;
    if (previewTitle) previewTitle.textContent = item.title;
    if (previewDesc) previewDesc.textContent = item.desc;
  }

  workRows.forEach(function (row) {
    var project = row.getAttribute("data-project");
    row.addEventListener("mouseenter", function () {
      setPreview(project);
    });
    row.addEventListener("focus", function () {
      setPreview(project);
    });
    row.addEventListener("click", function () {
      openCase(project, row);
    });
  });

  /* Dialogs */
  var dialogs = Array.prototype.slice.call(document.querySelectorAll("dialog.case"));
  var lastDialogTrigger = null;

  function getDialog(project) {
    return document.getElementById("case-" + project);
  }

  function setHash(project, replace) {
    var hash = "#work-" + project;
    if (window.location.hash === hash) return;
    try {
      if (replace) {
        history.replaceState(null, "", hash);
      } else {
        history.pushState(null, "", hash);
      }
    } catch (error) {
      window.location.hash = hash;
    }
  }

  function clearHash() {
    if (!window.location.hash) return;
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch (error) {
      window.location.hash = "";
    }
  }

  function openCase(project, trigger, options) {
    var dialog = getDialog(project);
    if (!dialog) return;

    dialogs.forEach(function (item) {
      if (item.open && item !== dialog) {
        item.dataset.skipHash = "1";
        item.dataset.restoreFocus = "0";
        item.close();
      }
    });

    if (dialog.open) return;

    var opts = options || {};
    dialog.dataset.skipHash = "0";
    dialog.dataset.restoreFocus = "1";
    dialog._lastTrigger = trigger || document.activeElement;

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    document.body.classList.add("has-dialog");
    var scroller = dialog.querySelector(".case-scroll");
    if (scroller) scroller.scrollTop = 0;

    setHash(project, Boolean(opts.replaceHash));

    dialog._openedAt = Date.now();
    track("case-open", { project: project });
  }

  function closeCase(dialog, options) {
    if (!dialog || !dialog.open) return;
    var opts = options || {};
    dialog.dataset.restoreFocus = opts.restoreFocus === false ? "0" : "1";
    dialog.dataset.skipHash = opts.skipHash === true ? "1" : "0";
    dialog.close();
  }

  dialogs.forEach(function (dialog) {
    var closeButton = dialog.querySelector(".case-close");
    if (closeButton) {
      closeButton.addEventListener("click", function () {
        closeCase(dialog);
      });
    }

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeCase(dialog);
    });

    dialog.addEventListener("close", function () {
      if (dialog._openedAt) {
        track("case-close", {
          project: dialog.id.replace("case-", ""),
          seconds: Math.round((Date.now() - dialog._openedAt) / 1000)
        });
        dialog._openedAt = null;
      }
      var shouldSkipHash = dialog.dataset.skipHash === "1";
      var shouldRestore = dialog.dataset.restoreFocus !== "0";
      if (!shouldSkipHash) clearHash();
      if (!document.querySelector("dialog.case[open]")) {
        document.body.classList.remove("has-dialog");
      }
      if (shouldRestore && dialog._lastTrigger && document.contains(dialog._lastTrigger)) {
        dialog._lastTrigger.focus({ preventScroll: true });
      }
      dialog._lastTrigger = null;
    });

    var nextButton = dialog.querySelector("[data-next]");
    if (nextButton) {
      nextButton.addEventListener("click", function () {
        var nextProject = nextButton.getAttribute("data-next");
        closeCase(dialog, { restoreFocus: false, skipHash: true });
        window.setTimeout(function () {
          openCase(nextProject, null);
        }, reduceMotion ? 0 : 90);
      });
    }
  });

  function syncFromHash() {
    var match = window.location.hash.match(/^#work-(aigc|ssa|coindairy)$/);
    var openDialog = document.querySelector("dialog.case[open]");
    if (match) {
      openCase(match[1], null, { replaceHash: true });
    } else if (openDialog) {
      closeCase(openDialog, { restoreFocus: false });
    }
  }

  window.addEventListener("popstate", syncFromHash);
  syncFromHash();

  /* Copy email */
  var copyButton = document.getElementById("copy-email");
  var copyStatus = document.getElementById("copy-status");

  if (copyButton) {
    copyButton.addEventListener("click", function () {
      var email = copyButton.getAttribute("data-email") || "";
      var label = copyButton.querySelector("span");

      function done() {
        copyButton.classList.add("is-copied");
        if (label) label.textContent = "已复制";
        if (copyStatus) copyStatus.textContent = "邮箱已复制到剪贴板";
        window.setTimeout(function () {
          copyButton.classList.remove("is-copied");
          if (label) label.textContent = "复制邮箱";
        }, 2200);
      }

      function failed() {
        if (copyStatus) copyStatus.textContent = "复制失败，请手动选择邮箱地址";
        if (label) label.textContent = "请手动复制";
        window.setTimeout(function () {
          if (label) label.textContent = "复制邮箱";
        }, 2200);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(done).catch(function () {
          fallbackCopy(email) ? done() : failed();
        });
      } else {
        fallbackCopy(email) ? done() : failed();
      }
    });
  }

  function fallbackCopy(text) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  }

  /* 留言板：后端地址留空时自动退回「复制到邮件」，不会出现提交无反应 */
  var WALL_API = "";

  var wallForm = document.getElementById("wall-form");
  var wallList = document.getElementById("wall-list");
  var wallEmpty = document.getElementById("wall-empty");
  var wallTotal = document.getElementById("wall-total");
  var wallStatus = document.getElementById("wall-status");
  var wallCount = document.getElementById("wall-count");
  var wallMessage = document.getElementById("wall-message");
  var wallSubmit = document.getElementById("wall-submit");
  var emailForWall = "3141159929@qq.com";

  function wallSay(text, kind) {
    if (!wallStatus) return;
    wallStatus.textContent = text || "";
    wallStatus.className = "wall-status" + (kind ? " is-" + kind : "");
  }

  function wallTime(value) {
    if (!value) return "";
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
      " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function renderWall(items) {
    if (!wallList) return;
    wallList.textContent = "";
    if (!items.length) {
      if (wallEmpty) wallList.appendChild(wallEmpty);
      if (wallTotal) wallTotal.textContent = "0 条";
      return;
    }
    if (wallTotal) wallTotal.textContent = items.length + " 条";
    items.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "wall-item";

      var head = document.createElement("div");
      head.className = "wall-item-head";
      var name = document.createElement("span");
      name.className = "wall-item-name";
      name.textContent = item.name || "匿名";
      var time = document.createElement("span");
      time.className = "wall-item-time";
      time.textContent = wallTime(item.created_at);
      head.appendChild(name);
      head.appendChild(time);

      var text = document.createElement("p");
      text.className = "wall-item-text";
      text.textContent = item.message || "";

      li.appendChild(head);
      li.appendChild(text);
      wallList.appendChild(li);
    });
  }

  function loadWall() {
    if (!wallList) return;
    if (!WALL_API) {
      renderWall([]);
      if (wallEmpty) {
        wallEmpty.textContent = "留言区还在接后台。想先说两句的话，直接发邮件给我，我会看到。";
      }
      wallSay("留言区暂未开放，可以先把建议发到邮箱。");
      return;
    }
    fetch(WALL_API, { headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        renderWall(Array.isArray(data.messages) ? data.messages : []);
      })
      .catch(function () {
        wallSay("留言列表没加载出来，稍后刷新试试。", "error");
        renderWall([]);
        if (wallEmpty) wallEmpty.textContent = "留言暂时读不出来。";
      });
  }

  if (wallMessage && wallCount) {
    wallMessage.addEventListener("input", function () {
      wallCount.textContent = String(wallMessage.value.length);
    });
  }

  if (wallForm) {
    wallForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var name = (document.getElementById("wall-name").value || "").trim();
      var contact = (document.getElementById("wall-contact").value || "").trim();
      var message = (wallMessage.value || "").trim();

      if (!name) {
        wallSay("留个称呼吧，随便写个昵称也行。", "error");
        document.getElementById("wall-name").focus();
        return;
      }
      if (message.length < 4) {
        wallSay("再多写几个字？至少 4 个字。", "error");
        wallMessage.focus();
        return;
      }

      if (!WALL_API) {
        var body = message + "\n\n—— " + name + (contact ? "（" + contact + "）" : "");
        window.location.href = "mailto:" + emailForWall +
          "?subject=" + encodeURIComponent("作品集留言：" + name) +
          "&body=" + encodeURIComponent(body);
        wallSay("已打开你的邮件客户端，发送后我就能收到。", "ok");
        return;
      }

      if (wallSubmit) wallSubmit.disabled = true;
      wallSay("正在提交…");
      fetch(WALL_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name, contact: contact, message: message })
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw new Error(data && data.error ? data.error : "HTTP " + res.status);
            return data;
          });
        })
        .then(function () {
          wallForm.reset();
          if (wallCount) wallCount.textContent = "0";
          wallSay("收到了，谢谢。留言已公开发布。", "ok");
          loadWall();
        })
        .catch(function (error) {
          wallSay(error.message || "提交失败，稍后再试，或直接发邮件。", "error");
        })
        .then(function () {
          if (wallSubmit) wallSubmit.disabled = false;
        });
    });
  }

  loadWall();
})();
