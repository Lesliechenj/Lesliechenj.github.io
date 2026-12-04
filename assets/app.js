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
  var previewBox = document.getElementById("work-preview");
  var previewFrame = previewBox ? previewBox.querySelector(".preview-frame") : null;
  var previewType = document.getElementById("preview-type");
  var previewTitle = document.getElementById("preview-title");
  var previewDesc = document.getElementById("preview-desc");

  // 预览框高度按内容比例算：桌面截图是横的用 4:3，手机截图用 4:5
  function sizePreviewFrame() {
    if (!previewFrame) return;
    var w = previewFrame.getBoundingClientRect().width;
    if (!w) return;
    var ratio = previewBox.getAttribute("data-kind") === "phone" ? 1.25 : 0.75;
    previewFrame.style.height = Math.round(w * ratio) + "px";
  }

  function setPreview(project) {
    previewSlides.forEach(function (slide) {
      slide.classList.toggle("is-active", slide.getAttribute("data-preview") === project);
    });
    workRows.forEach(function (row) {
      row.classList.toggle("is-active", row.getAttribute("data-project") === project);
    });

    var item = meta[project];
    if (!item) return;

    // 桌面截图是横的、手机截图是竖的，预览框得跟着换比例，不然图只占一半高度
    if (previewBox) previewBox.setAttribute("data-kind", project === "coindairy" ? "phone" : "desktop");
    sizePreviewFrame();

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

  sizePreviewFrame();
  // 字体加载完宽度会变，重新量一次；缩放窗口时不要有过渡动画
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(sizePreviewFrame);
  window.addEventListener("resize", function () {
    if (!previewFrame) return;
    previewFrame.style.transition = "none";
    sizePreviewFrame();
    requestAnimationFrame(function () {
      previewFrame.style.transition = "";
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

})();
