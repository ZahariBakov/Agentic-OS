// Agentic OS - a small UI library, shared by all pages.
//
// Rule: text goes into the page with textContent, never with innerHTML.
// Agent answers are untrusted text. With innerHTML, an answer that contains
// <script> or <img onerror=...> would run as code in our page.

const ui = {
  // Make an element. attrs are properties (className, onclick, value...).
  // children are elements or text; text is always added as text, not HTML.
  // Lists inside lists are flattened at every depth, like ui.show (one level was
  // not enough: a list inside a list became the text "[object HTMLDivElement]").
  el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== undefined && value !== null) node[key] = value;
    }
    for (const child of children.flat(Infinity)) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  },

  money(value) {
    return "$" + Number(value || 0).toFixed(4);
  },

  // "2026-11-02T09:14:25.305" -> "11-02 09:14"
  time(text) {
    return text ? text.slice(5, 16).replace("T", " ") : "";
  },

  badge(status) {
    return ui.el("span", { className: `badge ${status}` }, status);
  },

  // Make a table. columns: [{title, value: row => text or element, num: true}]
  // onclick (optional) is called with the row when you click it.
  // event: "click" (default) or "dblclick" (then a single click does nothing).
  table(columns, rows, onclick, event = "click") {
    const head = ui.el("tr", {}, columns.map(c => ui.el("th", { className: c.num ? "num" : "" }, c.title)));
    const double = event === "dblclick";
    const body = rows.map(row => ui.el("tr", {
        className: onclick ? "click" : "",
        title: onclick && double ? "Double-click to open" : null,
        [double ? "ondblclick" : "onclick"]: onclick ? () => onclick(row) : null,
        // A double click selects a word of the text; the second press must not do that.
        onmousedown: onclick && double ? e => { if (e.detail > 1) e.preventDefault(); } : null,
      },
      columns.map(c => ui.el("td", { className: c.num ? "num" : "" }, c.value(row))),
    ));
    if (rows.length === 0) {
      body.push(ui.el("tr", {}, ui.el("td", { className: "muted", colSpan: columns.length }, "Nothing yet.")));
    }
    return ui.el("div", { className: "table-wrap" }, ui.el("table", {}, ui.el("thead", {}, head), ui.el("tbody", {}, body)));
  },

  // Put new content into a container (remove the old content first).
  // Like ui.el: lists inside lists are flattened, and null, undefined and false are skipped.
  // (replaceChildren alone would show them as the text "null" or "[object ...]".)
  show(container, ...children) {
    const parts = children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false);
    container.replaceChildren(...parts);
  },

  // Get JSON from our API. With a body, send it as JSON with POST.
  async api(path, body) {
    const options = body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
    const response = await fetch(path, options);
    // Read the text first: an error page (for example a 500) may not be JSON.
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!response.ok) {
      const detail = data && data.detail;
      throw new Error(typeof detail === "string" ? detail
        : detail ? JSON.stringify(detail) : `${response.status} ${response.statusText}`);
    }
    if (data === null && text) throw new Error("The server did not send JSON.");
    return data;
  },

  // Run an async action with the button disabled, so a double click does not
  // send it twice (a second paid job, a message sent twice).
  async busy(button, action) {
    if (button.disabled) return undefined;
    button.disabled = true;
    try {
      return await action();
    } finally {
      button.disabled = false;
    }
  },

  // The frame of every page: the sidebar on the left, the top bar on the right (the title, the
  // live state, the usage limits, the weather, the clock and the light/dark button).
  // It moves the page's <main> into the frame. active: the page, a key of ui.PAGES ("jobs" on
  // the Jobs page, where app/views.js marks the view and changes the title).
  header(active) {
    const onJobsPage = active === "jobs";
    const link = ([key, label, icon]) => {
      const view = !["brain", "costs", "artifacts"].includes(key);
      const a = ui.el("a", { href: view ? (onJobsPage ? "#" : "/#") + key : "/" + key },
        ui.icon(icon), label,
        ui.COUNTED.includes(key) ? ui.el("span", { className: "count", id: "count-" + key, hidden: true }) : null);
      a.dataset.nav = key;
      a.dataset.label = label;
      if (key === active) a.setAttribute("aria-current", "page");
      return a;
    };
    const sidebar = ui.el("nav", { className: "sidebar", ariaLabel: "Pages" },
      ui.el("a", { className: "brand", href: onJobsPage ? "#today" : "/" },
        ui.el("span", { className: "logo", ariaHidden: "true" }, "A"), "Agentic OS"),
      // "end" is not a heading: an empty space pushes its links (Settings) to the bottom.
      ui.PAGES.map(([group, links]) => [
        group === "end" ? ui.el("div", { className: "spacer" })
          : group ? ui.el("div", { className: "group" }, group) : null,
        links.map(link),
      ]),
    );

    const current = sidebar.querySelector('[aria-current="page"]');
    const title = ui.el("h1", { id: "page-title" }, current ? current.dataset.label : "");
    const live = onJobsPage ? ui.el("span", { className: "chip live", id: "live" }, "connecting...") : null;
    const limits = ui.el("span", { className: "limits buttons" });
    const weather = ui.el("span", { className: "chip weather", hidden: true });
    const clock = ui.el("span", { className: "chip clock" });
    const theme = ui.el("button", { className: "theme-button", type: "button", title: "Light or dark colors" });
    const bar = ui.el("header", { className: "topbar" }, title, live, limits, weather, clock, theme);

    const page = ui.el("div", { className: "page" }, bar, ...document.querySelectorAll("body > main"));
    document.body.prepend(ui.el("div", { className: "shell" }, sidebar, page));

    // Light or dark: the button shows the other one; the choice is kept in this browser.
    const showTheme = () => { theme.textContent = ui.theme() === "light" ? "Dark" : "Light"; };
    theme.onclick = () => { ui.setTheme(ui.theme() === "light" ? "dark" : "light"); showTheme(); };
    showTheme();

    // The usage limits: one chip with a small bar for each window.
    ui.api("/api/limits").then(data => {
      const chips = Object.entries(data.windows).map(([name, w]) => {
        const used = Math.round(w.utilization * 100);
        return ui.el("span", { className: "chip", title: `${name.replace("_", " ")} limit: ${used}% used` },
          name.replace("_", " "),
          ui.el("span", { className: "meter" + (used >= 90 ? " full" : used >= 75 ? " high" : "") },
            ui.el("i", { style: `width: ${Math.min(100, used)}%` })),
          used + "%");
      });
      if (data.pause_reason) chips.push(ui.el("span", { className: "chip warn", title: data.pause_reason }, "jobs wait"));
      ui.show(limits, chips);
    }).catch(() => {});
    // The clock: this computer's time, hours and minutes. We look every second, but
    // the page changes only when the minute does.
    const showClock = () => {
      const now = new Date();
      const text = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
      if (clock.textContent !== text) clock.textContent = text;
    };
    showClock();
    setInterval(showClock, 1000);
    // The weather is extra: with no network the chip stays hidden.
    const showWeather = () => ui.api("/api/weather").then(facts => {
      weather.textContent = facts.line + (facts.stale ? " (old)" : "");
      weather.title = facts.rest;  // the rest of the day, when the mouse is over it
      weather.hidden = false;
    }).catch(() => {});
    showWeather();
    setInterval(showWeather, 15 * 60 * 1000);  // the server keeps an answer for 15 minutes
  },

  // The links of the sidebar: [group heading, [[key, label, icon]...]]. A key is a view of the
  // Jobs page (#today) or another page (/brain). "end" puts its links at the bottom.
  PAGES: [
    ["", [["today", "Today", "calendar"], ["jobs", "Jobs", "list"], ["new", "New job", "plus"]]],
    ["Library", [["projects", "Projects", "folder"], ["skills", "Skills", "star"], ["routines", "Routines", "clock"],
                 ["brain", "Brain", "brain"], ["artifacts", "Artifacts", "box"]]],
    ["Review", [["recos", "Recos", "bulb"], ["lessons", "Lessons", "page"], ["proposals", "Proposals", "pen"],
                ["costs", "Costs", "chart"]]],
    ["end", [["settings", "Settings", "gear"]]],
  ],
  COUNTED: ["jobs", "recos", "lessons", "proposals"],  // links with a number (app/views.js showCounts)

  // Small line icons (16 x 16), drawn with SVG paths.
  ICONS: {
    calendar: "M3.5 3h9a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-8A1.5 1.5 0 0 1 3.5 3zM2 6.5h12M5.5 1.5v3M10.5 1.5v3",
    list: "M3 4h10M3 8h10M3 12h6",
    plus: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM8 5v6M5 8h6",
    folder: "M2 4.5h4l1.5 1.5H14v7H2z",
    star: "M8 2l1.8 3.8 4 .5-3 2.8.8 4L8 11.2 4.4 13.1l.8-4-3-2.8 4-.5z",
    clock: "M8 2a6 6 0 1 1 0 12A6 6 0 0 1 8 2zM8 4.5V8l2.5 1.5",
    brain: "M4 4a2 2 0 1 1 0 .1M12 4a2 2 0 1 1 0 .1M8 12a2 2 0 1 1 0 .1M5.5 5.5L7 10.5M10.5 5.5L9 10.5M6 4h4",
    box: "M2.5 5L8 2l5.5 3v6L8 14l-5.5-3zM2.5 5L8 8l5.5-3M8 8v6",
    bulb: "M8 2a4 4 0 0 1 2.5 7.1V11h-5V9.1A4 4 0 0 1 8 2zM6 13.5h4",
    page: "M3 2.5h7l3 3v8H3zM5.5 8h5M5.5 10.5h3",
    pen: "M2.5 13.5l.5-2.5 8-8 2 2-8 8z",
    chart: "M2 13.5h12M4 11V7M8 11V3.5M12 11V6",
    gear: "M8 5.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4",
  },

  icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", ui.ICONS[name] || "");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.5");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    return svg;
  },

  // Light or dark colors (ui.css): "light" or "dark", kept in localStorage (only in this browser).
  THEME_KEY: "agentic-os-theme",
  theme() {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  },
  setTheme(name) {
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem(ui.THEME_KEY, name); } catch { /* private mode: it is not remembered */ }
  },
};

// Put the saved colors on the page at once (ui.js loads in <head>), so a light page never
// shows dark first.
try {
  if (localStorage.getItem(ui.THEME_KEY) === "light") document.documentElement.dataset.theme = "light";
} catch { /* private mode: dark */ }
