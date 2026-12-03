/* 留言板
 *
 * 数据从哪来：
 *   1. 整站跑在 Flask 上（PythonAnywhere / 本机）→ 同源 /api/messages，什么都不用配；
 *   2. 只有静态页在 GitHub Pages 上 → 用 GitHub Issues 做公开留言板，零后端；
 *   3. 两者都没有 → 退回「写邮件」，不会出现点了没反应。
 */
(function () {
  "use strict";

  var root = document.getElementById("wall");
  if (!root) return;

  var cfg = window.WALL_CONFIG || {};
  var configured = String(cfg.api || "").replace(/\/+$/, "");
  var isStaticHost = /\.github\.io$/i.test(location.hostname) || location.protocol === "file:";
  // configured 是有意填的；剩下的同源地址只是猜的，猜错就当没有后端
  var explicit = Boolean(configured);
  var endpoint = configured || (isStaticHost ? "" : "/api/messages");
  // GitHub Pages 没有可写入的后端，用仓库 Issues 做公开留言板；配了 api 时优先 Flask。
  // cfg.github 可填 "owner/repo" 强制启用，便于本地测试。
  var githubRepo = typeof cfg.github === "string" && cfg.github.indexOf("/") !== -1
    ? cfg.github
    : "Lesliechenj/Lesliechenj.github.io";
  var githubMode = !explicit && (Boolean(cfg.github) || isStaticHost);
  var githubApi = "https://api.github.com/repos/" + githubRepo +
    "/issues?state=open&per_page=30&sort=created&direction=desc";

  var form = document.getElementById("wall-form");
  var list = document.getElementById("wall-list");
  var total = document.getElementById("wall-total");
  var status = document.getElementById("wall-status");
  var counter = document.getElementById("wall-count");
  var message = document.getElementById("wall-message");
  var nameInput = document.getElementById("wall-name");
  var contactInput = document.getElementById("wall-contact");
  var submit = document.getElementById("wall-submit");
  var honeypot = document.getElementById("wall-gotcha");
  var note = document.getElementById("wall-note");
  var email = "3141159929@qq.com";

  var LIMIT = 400;
  var items = [];
  var newestId = null;
  var state = "loading"; // loading | live | offline | github | github-error

  if (githubMode) {
    if (contactInput) {
      var contactField = contactInput.closest(".wall-field");
      if (contactField) contactField.hidden = true;
    }
    if (submit) submit.textContent = "去 GitHub 留言";
    if (note) note.textContent = "留言会公开显示在 GitHub Issues，需要 GitHub 账号；不想登录的话，直接发邮件给我。";
  }

  /* ---------- 小工具 ---------- */

  function say(text, kind) {
    if (!status) return;
    status.textContent = text || "";
    status.className = "wall-status" + (kind ? " is-" + kind : "");
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function absolute(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function relative(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    var diff = Math.max(0, (Date.now() - d.getTime()) / 1000);
    if (diff < 60) return "刚刚";
    if (diff < 3600) return Math.floor(diff / 60) + " 分钟前";
    if (diff < 86400) return Math.floor(diff / 3600) + " 小时前";
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + " 天前";
    return d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate());
  }

  /* ---------- 渲染 ---------- */

  function skeleton() {
    list.textContent = "";
    list.setAttribute("aria-busy", "true");
    for (var i = 0; i < 3; i++) {
      var li = document.createElement("li");
      li.className = "wall-skeleton";
      li.innerHTML = '<span class="skeleton-line is-name"></span>' +
        '<span class="skeleton-line is-text"></span>' +
        '<span class="skeleton-line is-short"></span>';
      list.appendChild(li);
    }
    if (total) total.textContent = "读取中";
  }

  function emptyNote(text) {
    list.textContent = "";
    list.removeAttribute("aria-busy");
    var li = document.createElement("li");
    li.className = "wall-empty";
    li.textContent = text;
    list.appendChild(li);
    if (total) total.textContent = "0 条";
  }

  function errorNote(text) {
    list.textContent = "";
    list.removeAttribute("aria-busy");
    var li = document.createElement("li");
    li.className = "wall-empty is-error";
    var p = document.createElement("p");
    p.textContent = text;
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "wall-retry";
    retry.textContent = "重试";
    retry.addEventListener("click", function () {
      skeleton();
      load();
    });
    li.appendChild(p);
    li.appendChild(retry);
    list.appendChild(li);
  }

  function itemNode(item) {
    var li = document.createElement("li");
    li.className = "wall-item";
    if (item.id === newestId) li.classList.add("is-new");

    var head = document.createElement("div");
    head.className = "wall-item-head";

    var who = document.createElement("span");
    who.className = "wall-item-name";
    who.textContent = item.name || "匿名";

    var when = document.createElement("time");
    when.className = "wall-item-time";
    when.dateTime = item.created_at || "";
    when.textContent = relative(item.created_at);
    when.title = absolute(item.created_at);

    head.appendChild(who);
    head.appendChild(when);

    var body = document.createElement("p");
    body.className = "wall-item-text";
    body.textContent = item.message || "";

    li.appendChild(head);
    li.appendChild(body);
    return li;
  }

  function offlineNote() {
    list.textContent = "";
    list.removeAttribute("aria-busy");
    var li = document.createElement("li");
    li.className = "wall-empty is-offline";

    var title = document.createElement("p");
    title.className = "empty-title";
    title.textContent = "现在用邮件收留言";

    var desc = document.createElement("p");
    desc.textContent = "左边写好点「发表留言」，会自动打开邮件客户端；也可以直接发到下面这个地址。";

    var link = document.createElement("a");
    link.className = "empty-mail";
    link.href = "mailto:" + email;
    link.textContent = email;

    li.appendChild(title);
    li.appendChild(desc);
    li.appendChild(link);
    list.appendChild(li);
    if (total) total.textContent = "0 条";
    if (note) note.textContent = "这条会变成一封写好的邮件，点发送我就收到了。";
  }

  function render() {
    list.removeAttribute("aria-busy");
    if (!items.length) {
      if (state === "offline") {
        offlineNote();
        return;
      }
      emptyNote(state === "github"
        ? "还没有公开留言。第一条会是你的 GitHub Issue。"
        : "还没有人留言，第一条可以是你。");
      return;
    }
    list.textContent = "";
    items.slice(0, 30).forEach(function (item) {
      list.appendChild(itemNode(item));
    });
    if (total) total.textContent = items.length + " 条";
  }

  /* ---------- 取数 ---------- */

  function normalise(data) {
    var rows = data && Array.isArray(data.messages) ? data.messages : [];
    return rows.filter(function (row) {
      return row && typeof row.message === "string" && row.message.trim();
    });
  }

  function issueMessage(body) {
    return String(body || "").split("\n\n---\n")[0].trim().slice(0, LIMIT);
  }

  function loadGithub() {
    fetch(githubApi, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error("bad payload");
        state = "github";
        items = data
          .filter(function (issue) {
            return issue && !issue.pull_request && /^\[留言\]/.test(issue.title || "");
          })
          .map(function (issue) {
            return {
              id: issue.number,
              name: String(issue.title || "").replace(/^\[留言\]\s*/, "").slice(0, 24) || "匿名",
              message: issueMessage(issue.body),
              created_at: issue.created_at
            };
          })
          .filter(function (item) { return item.message; });
        render();
        say("");
      })
      .catch(function () {
        state = "github-error";
        items = [];
        errorNote("GitHub 留言暂时读不到，可能是网络或接口限流。可以先发邮件。");
      });
  }

  function load() {
    if (githubMode) {
      loadGithub();
      return;
    }

    if (!endpoint) {
      state = "offline";
      items = [];
      render();
      return;
    }

    fetch(endpoint, { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(function (res) {
        var type = res.headers.get("content-type") || "";
        if (!res.ok || type.indexOf("json") === -1) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        state = "live";
        items = normalise(data);
        render();
        say("");
      })
      .catch(function () {
        if (!explicit && state !== "live") {
          // 同源地址只是猜的，猜错说明这里是纯静态托管，退回邮件模式
          endpoint = "";
          state = "offline";
          items = [];
          render();
          return;
        }
        if (state === "live") {
          // 之前拿到过数据，这次只是刷新失败，别把内容清掉
          say("刷新失败，看到的可能是稍早的留言。", "error");
          return;
        }
        state = "error";
        errorNote("留言没加载出来，可能是网络问题。");
      });
  }

  /* ---------- 提交 ---------- */

  if (counter && message) {
    var updateCount = function () {
      var n = message.value.length;
      counter.textContent = String(n);
      if (counter.parentNode) {
        counter.parentNode.classList.toggle("is-warn", n > LIMIT - 40);
      }
    };
    message.addEventListener("input", updateCount);
    message.addEventListener("keydown", function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    updateCount();
  }

  function mailFallback(name, contact, body) {
    var text = body + "\n\n来自作品集留言： " + name + (contact ? "（" + contact + "）" : "");
    window.location.href = "mailto:" + email +
      "?subject=" + encodeURIComponent("作品集留言：" + name) +
      "&body=" + encodeURIComponent(text);
    say("已经打开邮件客户端，点发送我就能收到。", "ok");
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var name = (nameInput.value || "").trim();
      var contact = (contactInput.value || "").trim();
      var text = (message.value || "").trim();

      if (!name) {
        say("留个称呼吧，昵称也行。", "error");
        nameInput.focus();
        return;
      }
      if (text.length < 4) {
        say("再多写几个字？至少 4 个字。", "error");
        message.focus();
        return;
      }
      if (honeypot && honeypot.value) return; // 机器人填写，静默丢弃

      if (githubMode) {
        var title = "[留言] " + name;
        var body = text + "\n\n---\n来自作品集留言板\n称呼：" + name;
        var url = "https://github.com/" + githubRepo + "/issues/new?title=" +
          encodeURIComponent(title) + "&body=" + encodeURIComponent(body);
        var opened = window.open(url, "_blank");
        if (opened) {
          try { opened.opener = null; } catch (error) {}
          say("已打开 GitHub 新建留言页。点 Create 后刷新页面就能看到。", "ok");
        } else {
          say("浏览器拦住了新窗口，请允许弹窗后再试，或者直接发邮件。", "error");
        }
        return;
      }

      if (!endpoint) {
        mailFallback(name, contact, text);
        return;
      }

      var label = submit ? submit.textContent : "";
      if (submit) {
        submit.disabled = true;
        submit.textContent = "发表中…";
      }
      say("正在提交…");

      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ name: name, contact: contact, message: text })
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            if (!res.ok) throw new Error((data && data.error) || "提交失败（" + res.status + "）");
            return data;
          });
        })
        .then(function (data) {
          var row = (data && data.message) || {};
          state = "live";
          newestId = row.id || "local";
          items.unshift({
            id: newestId,
            name: row.name || name,
            message: row.message || text,
            created_at: row.created_at || new Date().toISOString()
          });
          render();
          form.reset();
          if (counter) counter.textContent = "0";
          say("收到了，谢谢。留言已经挂在右边。", "ok");
          if (list && list.getBoundingClientRect().top < 0) {
            list.scrollIntoView({ block: "start", behavior: "smooth" });
          }
        })
        .catch(function (error) {
          say(error.message || "没提交成功，稍后再试，或者直接发邮件。", "error");
        })
        .then(function () {
          if (submit) {
            submit.disabled = false;
            submit.textContent = label || "发表留言";
          }
        });
    });
  }

  /* ---------- 起 ---------- */

  skeleton();
  load();
})();
