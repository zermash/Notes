/* Состояние хранится у читателя. Сервер получает только запросы страниц. */
(() => {
  const main = document.querySelector("main#main");
  if (!main || main.dataset.progressReady) return;
  main.dataset.progressReady = "true";
  const root = new URL("../", document.currentScript.src);
  const prefix = "study:v2:" + root.pathname + ":";
  const memory = new Map();
  const renders = [];
  const create = (tag, cls, label) => {
    const node = document.createElement(tag);
    node.className = cls;
    if (label) node.textContent = label;
    if (tag === "button") node.type = "button";
    return node;
  };
  const alert = create(
    "div",
    "save-warning",
    "Браузер заблокировал сохранение. Новые отметки действуют только на этой странице.",
  );
  alert.setAttribute("role", "status");
  alert.hidden = true;
  main.prepend(alert);
  function read(k) {
    if (memory.has(k)) return memory.get(k);
    try {
      return localStorage.getItem(prefix + k);
    } catch {
      alert.hidden = false;
      return null;
    }
  }
  function save(k, value) {
    try {
      if (value === null) localStorage.removeItem(prefix + k);
      else localStorage.setItem(prefix + k, value);
      memory.delete(k);
    } catch {
      memory.set(k, value);
      alert.hidden = false;
    }
  }
  const done = (slug) => read("done:" + slug) === "1";
  const setDone = (slug, status) => save("done:" + slug, status ? "1" : null);
  function refresh() {
    for (const fn of renders) fn();
  }
  function toggle(slug, label, compact = false) {
    const button = create("button", compact ? "study-tick" : "study-toggle");
    const mark = create("span", "check-shape");
    mark.setAttribute("aria-hidden", "true");
    button.append(mark);
    const caption = create("span", "check-caption");
    if (!compact) button.append(caption);
    button.onclick = () => {
      setDone(slug, !done(slug));
      refresh();
    };
    renders.push(() => {
      const active = done(slug);
      button.setAttribute("aria-pressed", String(active));
      button.title = active ? "Снять отметку" : "Отметить как пройденное";
      if (compact) button.setAttribute("aria-label", "Пройдено — " + label);
      else
        caption.textContent = active ? "Пройдено" : "Отметить как пройденное";
    });
    return button;
  }
  function meter(host, slugs, live = false) {
    const line = create("span", "study-line"),
      count = create("span", "study-count"),
      percent = create("span", "study-percent");
    const track = create("span", "study-track"),
      fill = create("span", "study-fill");
    track.setAttribute("aria-hidden", "true");
    if (live) line.setAttribute("aria-live", "polite");
    track.append(fill);
    line.append(count, percent);
    host.replaceChildren(line, track);
    renders.push(() => {
      const n = slugs.filter(done).length;
      count.textContent = "Пройдено " + n + " из " + slugs.length;
      percent.textContent = Math.round((100 * n) / slugs.length) + "%";
      fill.style.width = (100 * n) / slugs.length + "%";
      host.classList.toggle("all-done", n === slugs.length);
    });
  }
  const pageSlug = main.dataset.reading;
  if (pageSlug) {
    const bar = create("div", "study-complete");
    bar.append(toggle(pageSlug));
    main.querySelector(".paging").before(bar);
    main.querySelector(".guide").prepend(toggle(pageSlug));
  }
  const topics = [...main.querySelectorAll(".topics tbody a[data-slug]")];
  if (topics.length) {
    const block = create("section", "course-status");
    block.setAttribute("aria-label", "Прогресс по предмету");
    const counter = create("div", "course-count");
    const next = create("a", "study-next");
    const hint = create(
      "small",
      "study-hint",
      "Отмечай пройденные темы кружком справа. Отметки сохраняются в этом браузере.",
    );
    block.append(counter, next, hint);
    main.querySelector(".guide").prepend(block);
    meter(
      counter,
      topics.map((a) => a.dataset.slug),
      true,
    );
    for (const a of topics) {
      const slug = a.dataset.slug;
      a.parentElement.append(toggle(slug, a.textContent, true));
      renders.push(() =>
        a.closest("tr").classList.toggle("is-done", done(slug)),
      );
    }
    renders.push(() => {
      const target = topics.find((a) => !done(a.dataset.slug));
      next.hidden = !target;
      if (target) {
        next.href = target.href;
        next.textContent =
          (topics.some((a) => done(a.dataset.slug)) ? "Продолжить" : "Начать") +
          " →";
        next.title = target.textContent;
      } else next.removeAttribute("href");
    });
    // Course overview. Optional third column "Раздел" in the topics table overrides defaults.
    const viewKey = "view:" + topics[0].dataset.slug.split("/").slice(0,2).join("/");
    const table = topics[0].closest("table");
    const list = table.closest(".table-container") || table;
    const review = (a) =>
      /\/(?:\d+_)(?:формулы|ключевые-понятия)$/iu.test(a.dataset.slug);
    topics.sort((a, b) => Number(review(a)) - Number(review(b)));
    for (const a of topics.filter(review))
      table.tBodies[0].append(a.closest("tr"));
    const routes = {
      geometry: [
        [1, "Координаты"],
        [4, "Матрицы и системы"],
        [6, "Векторы и базис"],
        [9, "Преобразования и произведения"],
        [11, "Прямые и плоскости"],
        [14, "Кривые и поверхности"],
      ],
      physics: [
        [1, "Кинематика"],
        [4, "Ускорение и вращение"],
        [7, "Законы движения"],
        [10, "Системы отсчёта"],
        [13, "Системы частиц"],
        [15, "Работа и энергия"],
      ],
      analysis: [
        [1, "Основы анализа"],
        [4, "Пределы"],
        [8, "Непрерывность"],
        [10, "Производная"],
        [13, "Дифференцирование"],
        [15, "Теоремы и приложения"],
        [17, "Разложения и свойства функций"],
      ],
    };
    const route =
      routes[Object.keys(routes).find((k) => main.classList.contains(k))];
    const sectionIndex = Array.from(
      table.querySelectorAll("thead th"),
    ).findIndex((cell) => /^раздел$/i.test(cell.textContent.trim()));
    const map = create("nav", "atlas");
    map.setAttribute("aria-label", "Карта курса");
    const tabs = create("div", "atlas-tabs");
    const mapButton = create("button", "", "Карта"),
      listButton = create("button", "", "Список");
    function icon(button, path) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      const line = document.createElementNS(svg.namespaceURI, "path");
      line.setAttribute("d", path);
      svg.append(line);
      button.prepend(svg);
    }
    icon(
      mapButton,
      "M9 3h6v5H9z M12 8v5M5 16v-3h14v3M2 16h6v5H2zM16 16h6v5h-6z",
    );
    icon(listButton, "M3 5h1M9 5h12M3 12h1M9 12h12M3 19h1M9 19h12");
    tabs.append(mapButton, listButton);
    const head = create("div", "atlas-head");
    const heading = main.querySelector(".center h1");
    if (heading) {
      heading.before(head);
      head.append(heading);
    } else list.before(head);
    head.append(tabs);
    const guide = main.querySelector(".guide");
    for (const link of guide.querySelectorAll(".shortcuts a")) {
      if (topics.some((a) => review(a) && a.href === link.href)) link.remove();
    }
    if (!guide.querySelector(".shortcuts a")) guide.hidden = true;
    head.after(block);
    hint.remove();
    const heading2 = list.previousElementSibling;
    if (
      heading2?.matches("h2") &&
      /^(темы|содержание|список тем)$/i.test(heading2.textContent.trim())
    ) {
      tabs.id = heading2.id;
      heading2.remove();
    }
    list.before(map);
    const extras = create("details", "atlas-extras");
    extras.append(create("summary", "", "Дополнительные материалы"));
    while (list.nextSibling) extras.append(list.nextSibling);
    if (extras.children.length > 1) list.after(extras);
    const groups = [];
    let ix = 0;
    for (const a of topics) {
      const num =
        a.dataset.number || a.dataset.slug.split("/").pop().split("_")[0];
      const special = review(a);
      const title =
        a.closest("tr").cells[sectionIndex]?.textContent.trim() ||
        route?.filter(([n]) => n <= Number(num)).at(-1)?.[1] ||
        "Раздел " + (Math.floor(ix / 4) + 1);
      let group = groups.at(-1);
      if (!special && (!group || title !== group.title)) {
        const row = create("div", "atlas-row");
        const hub = create("div", "atlas-hub");
        const count = create("span", "atlas-count");
        const name = create("strong", "", title);
        hub.append(name, count);
        row.append(hub);
        group = { title, row, count, links: [] };
        groups.push(group);
        map.append(row);
      }
      const node = create(
        "div",
        special ? "atlas-node atlas-review" : "atlas-node",
      );
      const link = create("a", "atlas-link");
      link.href = a.getAttribute("href");
      const text = a.textContent.trim();
      link.append(
        create("span", "atlas-num", special ? "Σ" : num),
        create(
          "span",
          "",
          special && /^(лист )?формулы?$/i.test(text) ? "Лист формул" : text,
        ),
      );
      node.append(link, toggle(a.dataset.slug, text, true));
      if (special) map.append(node);
      else {
        const pos = group.links.length;
        node.classList.add(pos % 2 === 0 ? "atlas-left" : "atlas-right");
        node.style.setProperty("--r", String(1 + Math.floor(pos / 2)));
        group.links.push(a);
        group.row.append(node);
        ix++;
      }
      renders.push(() => {
        node.classList.toggle("passed", done(a.dataset.slug));
        node.classList.toggle(
          "up-next",
          next.getAttribute("href") !== null && next.href === a.href,
        );
      });
    }
    for (const { row, count, links } of groups) {
      row.style.setProperty("--rows", Math.ceil(links.length / 2));
      if (links.length === 3) row.classList.add("three");
      renders.push(() => {
        const n = links.filter((a) => done(a.dataset.slug)).length;
        count.textContent = n + " / " + links.length;
        row.classList.toggle("complete", n === links.length);
      });
    }
    const style = create("style", "");
    style.textContent = `.with-atlas .reading {display:block}
.with-atlas .guide {position:static;max-height:none;margin-top:18px}
.with-atlas .shortcuts {display:flex;flex-wrap:wrap}
.with-atlas .shortcuts a {border:0}
.with-atlas [hidden]{display:none!important}
.atlas-head,.atlas-tabs,.atlas-tabs button,.atlas-hub,.atlas-node a.atlas-link{display:flex;align-items:center}
.atlas-head{justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 20px}
.atlas-head h1{margin:0;font-size:clamp(26px,3vw,36px)}
.atlas-tabs{background:var(--surface);padding:4px;border:1px solid var(--edge);border-radius:13px}
.atlas-tabs button{font:550 14px Inter,sans-serif;color:var(--muted);gap:8px;cursor:pointer;background:transparent;border:none;border-radius:9px;padding:10px 16px}
.atlas-tabs button[aria-pressed=true]{color:var(--accent);background:var(--hover)}
.atlas-tabs svg{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;width:17px}
.with-atlas .course-status{display:grid;grid-template-columns:1fr auto;align-items:center;gap:16px 30px;padding:14px 20px;margin-bottom:18px}
.with-atlas .study-next:not([hidden]){margin:0;min-width:132px;padding:11px 20px}
.with-atlas .course-count.all-done{grid-column:1/-1}
.atlas{--wire:#7c94d3;--rail:#587ae1;--space:clamp(36px,6.1vw,80px);--sun:#ffda78;position:relative;isolation:isolate;border-radius:19px;border:1px solid var(--edge);padding:14px 4% 32px;background:radial-gradient(circle,var(--edge) 1px,transparent 1.2px) center top / 18px 18px,var(--paper)}
.atlas-row{display:grid;grid-template-columns:minmax(0,1fr) 24% minmax(0,1fr);grid-template-rows:repeat(var(--rows), auto);gap:14px var(--space);align-items:center;position:relative;padding:23px 0}
.atlas-row:before{content:"";position:absolute;left:50%;top:0;bottom:0;border-left:3px solid var(--rail);transform:translateX(-50%);z-index:-1}
.atlas-row:first-child:before{top:50%}
.atlas-row:after{content:"";position:absolute;left:50%;bottom:1px;width:9px;height:9px;border:solid var(--rail);border-width:0 3px 3px 0;transform:translateX(-50%) rotate(45deg)}
.atlas-hub{grid-column:2;grid-row:1/-1;flex-direction:column;gap:6px;justify-content:center;text-align:center;padding:15px 9px;border:1.5px solid #d59d2b;border-radius:13px;color:#312508;background:var(--sun);box-shadow:0 3px 0 #c9972e;font:650 16px/1.26 Inter,sans-serif}
.atlas-hub strong{color:inherit;font:inherit;letter-spacing:-.02em}
.atlas-count{white-space:nowrap;font:600 12px/1.2 Inter,sans-serif;color:inherit;opacity:.78;font-variant-numeric:tabular-nums}
.complete .atlas-hub{background:#a7e8d0;color:#074530;border-color:#50ac89;box-shadow:0 3px 0 #50ac89}
.atlas-node{position:relative;grid-row:var(--r);border:1.5px solid var(--edge);border-radius:12px;background:var(--surface);box-shadow:0 2px 0 var(--edge);align-self:stretch;display:flex}
.atlas-row.three .atlas-right{grid-row:1/-1;align-self:center}
.atlas-left{grid-column:1}
.atlas-right{grid-column:3}
.atlas-node a.atlas-link{flex:1;gap:11px;padding:12px 46px 12px 13px;color:var(--ink);font:520 14px/1.43 Inter,sans-serif;letter-spacing:-.012em;min-height:60px;box-sizing:border-box;text-decoration:none;background:none;border:0;border-radius:inherit}
.atlas-num{color:var(--muted);font:600 12px/1 Inter,sans-serif;font-variant-numeric:tabular-nums}
.atlas-node .study-tick{right:1px}
.atlas-node .check-shape{width:18px;height:18px}
.atlas-node.up-next{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent);background:var(--hover)}
.up-next .atlas-num,.atlas-node:hover a.atlas-link{color:var(--accent)}
.atlas-node.passed{border-color:var(--passed);background:var(--passed-bg);box-shadow:none}
.passed .atlas-num{color:var(--passed)}
.atlas-node:hover,.atlas-node:focus-within{border-color:var(--accent)}
.atlas-review{max-width:310px;margin:21px auto 0}
.atlas-review:before{content:"";position:absolute;left:50%;height:24px;bottom:100%;border-left:3px solid var(--rail);transform:translateX(-50%);z-index:-1}
.atlas-review .atlas-num{font-size:21px;color:var(--accent)}
.atlas-extras{margin:22px 0}
.atlas-extras summary{cursor:pointer;color:var(--muted);font-size:15px;font-weight:550}
.atlas-lines{position:absolute;inset:0;pointer-events:none;z-index:-1;stroke:var(--wire);stroke-width:2;stroke-dasharray:3 6;stroke-linecap:round;fill:none;overflow:visible}
@media(max-width:850px){
.atlas{padding:10px 14px 20px}
.atlas-row{display:flex;flex-direction:column;gap:12px;padding:14px 0;align-items:flex-start}
.atlas-row:before,.atlas-row:after,.atlas-review:before{display:none}
.atlas-hub{flex-direction:row;gap:12px;padding:12px 16px;text-align:left;justify-content:space-between;align-self:stretch;font-size:15px}
.atlas-node,.atlas-row.three .atlas-right{margin-left:26px;align-self:stretch}
.atlas-row:before{display:block;left:13px;top:40px;bottom:35px;border-width:2px;border-color:var(--wire)}
.atlas-row:first-child:before{top:40px}
.atlas-row .atlas-node:before{content:"";position:absolute;right:100%;width:14px;top:50%;height:0;border:0;border-top:2px dotted var(--wire)}
.atlas-node a.atlas-link{min-height:55px}
.atlas-review{max-width:none;margin:14px 0 0}
.atlas-lines{display:none}
}
@media(max-width:540px){
.with-atlas .course-status{grid-template-columns:1fr;padding:12px;gap:12px}
.atlas-tabs{flex:1}
.atlas-tabs button{justify-content:center;flex:1}
}
@media print{.with-atlas .atlas,.atlas-tabs{display:none}.with-atlas .reading .center .table-container[hidden]:has(.topics){display:block!important}}
`;
    document.head.append(style);
    main.classList.add("with-atlas");
    function display(isMap) {
      list.hidden = isMap;
      map.hidden = !isMap;
      mapButton.setAttribute("aria-pressed", String(isMap));
      listButton.setAttribute("aria-pressed", String(!isMap));
    }
    mapButton.onclick = () => {
      display(true);
      save(viewKey, "map");
    };
    listButton.onclick = () => {
      display(false);
      save(viewKey, "list");
    };
    function showAnchor() {
      const id = location.hash.slice(1);
      if (!id) return;
      let target;
      try {
        target = document.getElementById(decodeURIComponent(id));
      } catch {
        return;
      }
      if (!target) return;
      if (extras.contains(target)) extras.open = true;
      else if (list.contains(target)) display(false);
      else if (target === tabs) head.scrollIntoView();
      else return;
      target.scrollIntoView();
    }
    display(read(viewKey) !== "list");
    showAnchor();
    addEventListener("hashchange", showAnchor);
    // Branches follow the actual tile heights after word wrap and font changes.
    const ns = "http://www.w3.org/2000/svg";
    const observer = new ResizeObserver((entries) => {
      for (const { target: row } of entries) {
        const svg = row.querySelector("svg");
        const box = row.getBoundingClientRect();
        if (!box.width || matchMedia("(max-width:850px)").matches) continue;
        svg.setAttribute("width", box.width);
        svg.setAttribute("height", box.height);
        const h = row.querySelector(".atlas-hub").getBoundingClientRect();
        svg.replaceChildren();
        for (const el of row.querySelectorAll(".atlas-node")) {
          const t = el.getBoundingClientRect();
          const left = t.left < h.left;
          const x = (left ? t.right : t.left) - box.left,
            y = t.top + t.height / 2 - box.top;
          const ex = (left ? h.left : h.right) - box.left,
            ey = h.top + h.height / 2 - box.top;
          const path = document.createElementNS(ns, "path");
          path.setAttribute(
            "d",
            "M" +
              x +
              " " +
              y +
              " C" +
              (x + 0.58 * (ex - x)) +
              " " +
              y +
              " " +
              (ex + 0.58 * (x - ex)) +
              " " +
              ey +
              " " +
              ex +
              " " +
              ey,
          );
          svg.append(path);
        }
      }
    });
    for (const { row } of groups) {
      const svg = document.createElementNS(ns, "svg");
      svg.setAttribute("class", "atlas-lines");
      svg.setAttribute("aria-hidden", "true");
      row.append(svg);
      observer.observe(row);
    }
  }
  const cards = [...main.querySelectorAll("a[data-lessons]")];
  if (cards.length) {
    const known = new Set();
    for (const card of cards) {
      const lessons = JSON.parse(card.dataset.lessons);
      lessons.forEach((s) => known.add(s));
      if (lessons.length) meter(card.querySelector(".total"), lessons);
    }
    for (const a of main.querySelectorAll(
      "a[data-slug]:has(.mark:not(.pdf))",
    )) {
      const slug = a.dataset.slug;
      known.add(slug);
      const badge = create("span", "study-badge", "Пройдено");
      a.querySelector("strong").append(badge);
      renders.push(() => (badge.hidden = !done(slug)));
    }
    const transfer = create("details", "study-transfer");
    const summary = create("summary", "", "Сохранение и перенос прогресса");
    const info = create(
      "p",
      "",
      "Отметки тем и экзаменационных материалов сохраняются в этом браузере. Для переноса на другое устройство скачай файл и открой его здесь на втором устройстве.",
    );
    const download = create("button", "study-file", "Скачать отметки");
    const upload = create("button", "study-file", "Загрузить отметки");
    const file = create("input", "study-input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.hidden = true;
    const status = create("div", "study-report");
    status.setAttribute("role", "status");
    const review = create("div", "study-review-import");
    const format = "notes-completed-v1";
    const clear = () => {
      review.replaceChildren();
      status.textContent = "";
    };
    download.onclick = () => {
      clear();
      const completed = [...known].filter(done);
      const blob = new Blob([JSON.stringify({ format, completed }, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = create("a", "");
      link.href = url;
      link.download =
        "Конспекты-" + new Date().toISOString().slice(0, 10) + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      status.textContent = "Отметок в файле — " + completed.length + ".";
    };
    upload.onclick = () => {
      clear();
      file.value = "";
      file.click();
    };
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      clear();
      try {
        if (f.size > 2 * 1024 * 1024) throw Error();
        const data = JSON.parse((await f.text()).replace(/^\uFEFF/, ""));
        if (
          data?.format !== format ||
          !Array.isArray(data.completed) ||
          !data.completed.every((s) => typeof s === "string")
        )
          throw Error();
        const ids = [...new Set(data.completed)];
        const valid = ids.filter((s) => known.has(s));
        const fresh = valid.filter((s) => !done(s));
        status.textContent =
          "Новых отметок — " +
          fresh.length +
          ". Уже есть — " +
          (valid.length - fresh.length) +
          ". Не найдено — " +
          (ids.length - valid.length) +
          ".";
        if (!fresh.length) return;
        const merge = create("button", "study-file", "Добавить отметки");
        const cancel = create("button", "study-file", "Отмена");
        merge.onclick = () => {
          fresh.forEach((s) => setDone(s, true));
          clear();
          refresh();
          status.textContent = "Добавлено отметок — " + fresh.length + ".";
          upload.focus();
        };
        cancel.onclick = () => {
          clear();
          upload.focus();
        };
        review.append(merge, cancel);
        merge.focus();
      } catch {
        status.textContent =
          "Выбери JSON с отметками этого сайта размером до 2 МБ. Прогресс не изменён.";
      }
    };
    transfer.append(summary, info, download, upload, file, status, review);
    main.append(transfer);
  }
  addEventListener("pageshow", refresh);
  addEventListener("storage", (e) => {
    if (!e.key || e.key.startsWith(prefix)) refresh();
  });
  refresh();
})();
