const DAY_MS = 86400000;
const STORAGE_KEY = "schedule-canvas-v1";
const VIEWS_KEY = "schedule-canvas-views-v2";
const weekdayLabels = [
  ["Mon", "月"],
  ["Tue", "火"],
  ["Wed", "水"],
  ["Thu", "木"],
  ["Fri", "金"],
  ["Sat", "土"],
  ["Sun", "日"],
];

const $ = (selector) => document.querySelector(selector);
const elements = {
  title: $("#titleInput"),
  autoMonth: $("#autoMonthInput"),
  start: $("#startInput"),
  weeks: $("#weeksInput"),
  today: $("#todayInput"),
  showToday: $("#showToday"),
  taskTitle: $("#taskTitleInput"),
  taskStart: $("#taskStartInput"),
  taskEnd: $("#taskEndInput"),
  taskEndField: $("#taskEndField"),
  category: $("#categoryInput"),
  calendar: $("#calendar"),
  calendarTitle: $("#calendarTitle"),
  legend: $("#legend"),
  categoryList: $("#categoryList"),
  scheduleList: $("#scheduleList"),
  itemCount: $("#itemCount"),
  canvas: $("#calendarCanvas"),
  toast: $("#toast"),
};

function dateToString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function startOfWeek(date) {
  const copy = new Date(date);
  const day = copy.getDay();
  copy.setDate(copy.getDate() - (day === 0 ? 6 : day - 1));
  return copy;
}

function dateDiff(a, b) {
  return Math.round((startOfDay(a) - startOfDay(b)) / DAY_MS);
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function nthWeekday(year, monthIndex, weekday, nth) {
  const first = new Date(year, monthIndex, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, monthIndex, 1 + offset + (nth - 1) * 7);
}

function vernalEquinox(year) {
  return Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

function autumnEquinox(year) {
  return Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

function baseJapaneseHolidays(year) {
  const holidays = new Map();
  const add = (month, day, name) =>
    holidays.set(dateToString(new Date(year, month - 1, day)), name);
  const addDate = (date, name) => holidays.set(dateToString(date), name);

  add(1, 1, "元日");
  addDate(nthWeekday(year, 0, 1, 2), "成人の日");
  add(2, 11, "建国記念の日");
  if (year >= 2020) add(2, 23, "天皇誕生日");
  add(3, vernalEquinox(year), "春分の日");
  add(4, 29, "昭和の日");
  add(5, 3, "憲法記念日");
  add(5, 4, "みどりの日");
  add(5, 5, "こどもの日");

  if (year === 2020) {
    add(7, 23, "海の日");
    add(7, 24, "スポーツの日");
    add(8, 10, "山の日");
  } else if (year === 2021) {
    add(7, 22, "海の日");
    add(7, 23, "スポーツの日");
    add(8, 8, "山の日");
  } else {
    addDate(nthWeekday(year, 6, 1, 3), "海の日");
    add(8, 11, "山の日");
    addDate(nthWeekday(year, 9, 1, 2), "スポーツの日");
  }

  addDate(nthWeekday(year, 8, 1, 3), "敬老の日");
  add(9, autumnEquinox(year), "秋分の日");
  add(11, 3, "文化の日");
  add(11, 23, "勤労感謝の日");
  return holidays;
}

function japaneseHolidaysForYears(years) {
  const holidays = new Map();
  [...new Set(years)].forEach((year) => {
    for (const [date, name] of baseJapaneseHolidays(year)) holidays.set(date, name);
  });

  // 国民の休日：两个祝日之间的工作日也成为祝日。
  [...holidays.keys()].forEach((key) => {
    const date = parseDate(key);
    const between = addDays(date, 1);
    const after = addDays(date, 2);
    const betweenKey = dateToString(between);
    if (
      !holidays.has(betweenKey) &&
      holidays.has(dateToString(after)) &&
      between.getDay() !== 0
    ) {
      holidays.set(betweenKey, "国民の休日");
    }
  });

  // 振替休日：祝日为星期日时，顺延到下一个非祝日。
  [...holidays.entries()].forEach(([key]) => {
    const holiday = parseDate(key);
    if (holiday.getDay() !== 0) return;
    let substitute = addDays(holiday, 1);
    while (holidays.has(dateToString(substitute))) substitute = addDays(substitute, 1);
    holidays.set(dateToString(substitute), "振替休日");
  });
  return holidays;
}

function defaultState() {
  const year = new Date().getFullYear();
  const base = startOfWeek(new Date(year, 5, 1));
  const d = (offset) => dateToString(addDays(base, offset));
  return {
    title: "研究スケジュール",
    autoMonth: false,
    start: d(0),
    weeks: 6,
    today: dateToString(new Date()),
    showToday: true,
    categories: [
      { id: "research", name: "定例ミーティング", color: "#4c8ebf" },
      { id: "system", name: "実験システム", color: "#d3453e" },
      { id: "ethics", name: "倫理審査", color: "#98a8be" },
      { id: "experiment", name: "トライアル実験", color: "#875b92" },
      { id: "analysis", name: "データ分析", color: "#e88943" },
    ],
    items: [
      { id: crypto.randomUUID(), kind: "event", title: "研究会", categoryId: "research", start: d(0), end: d(0) },
      { id: crypto.randomUUID(), kind: "event", title: "MTG", categoryId: "research", start: d(3), end: d(3) },
      { id: crypto.randomUUID(), kind: "bar", title: "実験システム調整", categoryId: "system", start: d(1), end: d(13) },
      { id: crypto.randomUUID(), kind: "event", title: "研究会", categoryId: "research", start: d(7), end: d(7) },
      { id: crypto.randomUUID(), kind: "event", title: "MTG", categoryId: "research", start: d(10), end: d(10) },
      { id: crypto.randomUUID(), kind: "bar", title: "倫理審査下書き", categoryId: "ethics", start: d(17), end: d(24) },
      { id: crypto.randomUUID(), kind: "bar", title: "トライアル実験のリハーサル", categoryId: "experiment", start: d(18), end: d(27) },
      { id: crypto.randomUUID(), kind: "event", title: "研究会", categoryId: "research", start: d(21), end: d(21) },
      { id: crypto.randomUUID(), kind: "event", title: "MTG", categoryId: "research", start: d(24), end: d(24) },
      { id: crypto.randomUUID(), kind: "bar", title: "倫理審査申請書調整", categoryId: "ethics", start: d(22), end: d(33) },
      { id: crypto.randomUUID(), kind: "bar", title: "トライアル実験", categoryId: "experiment", start: d(28), end: d(37) },
      { id: crypto.randomUUID(), kind: "bar", title: "データ分析", categoryId: "analysis", start: d(37), end: d(41) },
    ],
  };
}

let savedSnapshot = null;
let readBlocked = false;

function validCalendar(data) {
  return Array.isArray(data?.categories) && Array.isArray(data.items);
}

function loadViews() {
  try {
    savedSnapshot = localStorage.getItem(VIEWS_KEY);
    if (savedSnapshot !== null) {
      const saved = JSON.parse(savedSnapshot);
      if (!Array.isArray(saved?.views) || !saved.views.length ||
          !saved.views.every((view) => validCalendar(view.data))) throw Error("Invalid views");
      return saved;
    }
    // Leave the original storage entry untouched as a migration backup.
    const legacy = localStorage.getItem(STORAGE_KEY);
    if (legacy !== null) {
      const data = JSON.parse(legacy);
      if (!validCalendar(data)) throw Error("Invalid calendar");
      return { active: "original", views: [{ id: "original", name: "原有日程", data }] };
    }
  } catch {
    readBlocked = true;
  }
  return { active: "sample", views: [{ id: "sample", name: "示例日程", data: defaultState() }] };
}

const hosted = location.protocol === "https:" && !["localhost", "127.0.0.1"].includes(location.hostname);
let cloudSave = null;
let workspace = hosted ? { active: "main", views: [{ id: "main", name: "我的日程",
  data: { ...defaultState(), ...monthRange(new Date(), 0), items: [], autoMonth: true } }] } : loadViews();
let currentView = workspace.views.find((view) => view.id === workspace.active) || workspace.views[0];
let state = currentView.data;
let resizeFrame;

function syncToday() {
  if (state.manualToday) return;
  const today = dateToString(new Date());
  if (today === state.today) return;
  state.today = today;
  elements.today.value = today;
  render();
}

function saveState(next = workspace) {
  if (hosted) return cloudSave ? cloudSave(JSON.stringify(next)) : false;
  const warning = $("#viewWarning");
  try {
    if (readBlocked) throw Error("无法读取本地日程，已暂停保存以保护原数据。");
    if (localStorage.getItem(VIEWS_KEY) !== savedSnapshot) {
      throw Error("其他页面已更新日程。为避免覆盖，已暂停保存，请核对并刷新。");
    }
    const snapshot = JSON.stringify(next);
    if (snapshot !== savedSnapshot) localStorage.setItem(VIEWS_KEY, snapshot);
    savedSnapshot = snapshot;
    warning.hidden = true;
    return true;
  } catch (error) {
    warning.textContent = error instanceof DOMException ? "保存失败，请检查浏览器存储空间和权限。" : error.message;
    warning.hidden = false;
    return false;
  }
}

function renderViews() {
  const picker = $("#viewPicker");
  picker.replaceChildren(...workspace.views.map(({ name, id }) => new Option(name, id)));
  picker.value = currentView.id;
  const remove = $("#deleteView");
  remove.disabled = workspace.views.length <= 1;
  remove.title = remove.disabled ? "至少保留一个视图" : "删除当前视图";
}

function deleteCurrentView() {
  const index = workspace.views.indexOf(currentView);
  if (index < 0 || workspace.views.length <= 1) return;
  const { name, data } = currentView;
  if (!window.confirm(`确定删除视图「${name}」吗？\n\n该视图的全部 ${data.items.length} 条日程、分类及设置将被删除，其他视图不受影响。\n此操作无法撤销，建议先导出 JSON 备份。`)) return;
  const remaining = workspace.views.filter((view) => view !== currentView);
  const next = remaining[index] || remaining[index - 1];
  if (activateView(next, remaining)) showToast(`已删除视图「${name}」`);
}

function activateView(view, views = workspace.views.includes(view) ? workspace.views : [...workspace.views, view]) {
  const next = { active: view.id, views };
  if (!saveState(next)) {
    renderViews();
    return false;
  }
  workspace = next;
  currentView = view;
  state = view.data;
  elements.taskTitle.value = "";
  $("#newCategoryName").value = "";
  renderControls();
  render();
  return true;
}

function exportJson(all) {
  const views = all ? workspace.views : [currentView];
  const data = { format: "schedule-canvas", version: 2, active: currentView.id, views };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  const label = all ? "全部视图" : currentView.name.replace(/[\\/:*?"<>|]/g, "_");
  link.download = `Schedule-${label}-${dateToString(new Date())}.json`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function importCalendar(data) {
  const date = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && dateToString(parseDate(value)) === value;
  if (!validCalendar(data) || !date(data.start) || ![3, 4, 5, 6, 8, 10].includes(data.weeks)
      || typeof data.title !== "string" || (data.manualToday && !date(data.today))) {
    throw Error("日历设置或日期无效");
  }
  const ids = new Map();
  const categories = data.categories.map((entry) => {
    if (!entry || typeof entry.id !== "string" || !entry.id || ids.has(entry.id)
        || typeof entry.name !== "string" || typeof entry.color !== "string"
        || !/^#[0-9a-f]{6}$/i.test(entry.color)) throw Error("分类或颜色无效");
    const id = crypto.randomUUID();
    ids.set(entry.id, id);
    return { id, name: entry.name, color: entry.color };
  });
  const items = data.items.map((entry) => {
    if (!entry || !["event", "bar"].includes(entry.kind) || typeof entry.title !== "string"
        || !date(entry.start) || (entry.kind === "bar" && (!date(entry.end) || entry.end < entry.start))
        || (entry.categoryId && !ids.has(entry.categoryId))) throw Error("日程日期、类型或所属分类无效");
    return { id: crypto.randomUUID(), kind: entry.kind, title: entry.title,
      categoryId: ids.get(entry.categoryId) || "", start: entry.start,
      end: entry.kind === "event" ? entry.start : entry.end };
  });
  return { categories, items, start: data.start, weeks: data.weeks, title: data.title,
    autoMonth: data.autoMonth === true, showToday: data.showToday !== false,
    manualToday: data.manualToday === true, today: data.manualToday ? data.today : dateToString(new Date()),
    pngRatio: ["4:3", "16:9"].includes(data.pngRatio) ? data.pngRatio : "original" };
}

function parseBackup(raw) {
  const backup = JSON.parse(raw.replace(/^\uFEFF/, ""));
  if (backup?.format && (backup.format !== "schedule-canvas" || backup.version !== 2)) {
    throw Error("不支持此备份版本");
  }
  const source = validCalendar(backup) ? [{ name: "导入日程", data: backup }] : backup?.views;
  if (!Array.isArray(source) || !source.length) throw Error("未找到 Schedule 日程视图");
  const names = new Set(workspace.views.map((view) => view.name));
  const views = source.map((view) => {
    if (typeof view?.name !== "string" || !view.name.trim()) throw Error("缺少视图名称");
    const base = view.name.trim();
    let name = base;
    for (let i = 2; names.has(name); i++) name = `${base} (${i})`;
    names.add(name);
    return { id: crypto.randomUUID(), name, data: importCalendar(view.data) };
  });
  return { views, active: views[source.findIndex((view) => view.id === backup.active)] || views[0] };
}

function bindJson() {
  $("#exportCurrent").onclick = () => exportJson(false);
  $("#exportAll").onclick = () => exportJson(true);
  const input = $("#jsonFile");
  $("#importJson").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    let parsed;
    try {
      parsed = parseBackup(await file.text());
    } catch (error) {
      showToast(error instanceof SyntaxError ? "导入失败：JSON 格式错误" : `导入失败：${error.message}`);
      return;
    }
    const { views, active } = parsed;
    const total = views.reduce((sum, view) => sum + view.data.items.length, 0);
    if (!window.confirm(`导入 ${views.length} 个新视图，共 ${total} 条日程？\n同名视图会自动编号，原数据不变。`)) return;
    if (activateView(active, [...workspace.views, ...views])) showToast(`已导入 ${views.length} 个视图`);
  };
}

function bindViews() {
  bindJson();
  const modal = $("#viewDialog");
  const nameInput = $("#viewName");
  let rename = false;
  function openNameDialog(edit) {
    rename = edit;
    $("#viewHeading").textContent = edit ? "重命名视图" : "新建空白视图";
    nameInput.value = edit ? currentView.name : "";
    nameInput.setCustomValidity("");
    modal.showModal();
    nameInput.select();
  }
  $("#newView").onclick = () => openNameDialog(false);
  $("#renameView").onclick = () => openNameDialog(true);
  $("#deleteView").onclick = deleteCurrentView;
  $("#cancelView").onclick = () => modal.close();
  $("#viewPicker").onchange = (event) => {
    activateView(workspace.views.find((view) => view.id === event.target.value));
  };
  nameInput.oninput = () => nameInput.setCustomValidity("");
  $("#viewForm").onsubmit = (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const duplicate = workspace.views.some((view) => view.name === name && (!rename || view !== currentView));
    if (!name || duplicate) {
      nameInput.setCustomValidity(duplicate ? "视图名称已存在" : "请输入名称");
      nameInput.reportValidity();
      return;
    }
    modal.close();
    if (rename) {
      const previous = currentView.name;
      currentView.name = name;
      if (!saveState()) currentView.name = previous;
      renderViews();
    } else {
      const data = { ...state, ...monthRange(new Date(), 0), autoMonth: true, title: name,
        today: dateToString(new Date()), manualToday: false, items: [],
        categories: state.categories.map((category) => ({ ...category })) };
      activateView({ id: crypto.randomUUID(), name, data });
    }
  };
}

function categoryById(id) {
  return state.categories.find((category) => category.id === id);
}

function escapeHtml(value) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML.replaceAll('"', "&quot;");
}

function renderControls() {
  renderViews();
  if (!state.manualToday) state.today = dateToString(new Date());
  $("#followToday").setAttribute("aria-pressed", String(!state.manualToday));
  $("#pngRatio").value = state.pngRatio || "original";
  elements.autoMonth.checked = Boolean(state.autoMonth);
  elements.title.value = state.title;
  elements.start.value = state.start;
  elements.weeks.value = String(state.weeks);
  elements.today.value = state.today;
  elements.showToday.checked = state.showToday !== false;
  renderCategories();

  resetTaskDates();
}

function resetTaskDates() {
  const firstDay = dateToString(startOfWeek(parseDate(state.start)));
  elements.taskStart.value = firstDay;
  elements.taskEnd.value = firstDay;
}

function adjustTaskEnd(startInput = elements.taskStart, endInput = elements.taskEnd) {
  const start = startInput.value;
  const end = endInput.value;
  if (start && end && parseDate(end) < parseDate(start)) {
    endInput.value = dateToString(addDays(parseDate(start), 1));
  }
}

function renderCategories() {
  elements.category.innerHTML = state.categories
    .map((category) => `<option value="${category.id}">${escapeHtml(category.name)}</option>`)
    .join("");

  elements.categoryList.innerHTML = state.categories
    .map(
      (category) => `
        <div class="category-item" data-category-id="${category.id}">
          <input type="color" value="${category.color}" aria-label="${escapeHtml(category.name)}颜色" />
          <span class="category-name">${escapeHtml(category.name)}</span>
          <button class="icon-button" type="button" title="删除分类">×</button>
        </div>
      `,
    )
    .join("");

}

function dominantMonth(start, days) {
  // Keep the earlier month when two months have the same number of visible days.
  const counts = new Map();
  let best = start;
  let max = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    const key = day.getFullYear() * 12 + day.getMonth();
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    if (count > max) {
      best = day;
      max = count;
    }
  }
  return best;
}

function monthRange(focus, step) {
  const first = new Date(focus.getFullYear(), focus.getMonth() + step, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const start = startOfWeek(first);
  return { start: dateToString(start), weeks: Math.floor(dateDiff(last, start) / 7) + 1 };
}

function viewMonth() {
  return dominantMonth(startOfWeek(parseDate(state.start)), state.weeks * 7);
}

function renderCalendar() {
  const calendarStart = startOfWeek(parseDate(state.start));
  const calendarEnd = addDays(calendarStart, state.weeks * 7 - 1);
  const focusDate = viewMonth();
  const focusMonth = focusDate.getMonth();
  const focusYear = focusDate.getFullYear();
  $("#viewMonth").textContent = `${focusYear}年${focusMonth + 1}月`;
  const holidayYears = [
    calendarStart.getFullYear(),
    calendarEnd.getFullYear(),
    calendarStart.getFullYear() - 1,
  ];
  const holidays = japaneseHolidaysForYears(holidayYears);
  elements.title.readOnly = Boolean(state.autoMonth);
  if (state.autoMonth) {
    elements.title.value = focusDate.toLocaleDateString("en-US", { month: "long" });
  }
  elements.calendarTitle.textContent = state.autoMonth ? elements.title.value : state.title;

  let html = `
    <div class="weekday-header">
      ${weekdayLabels
        .map(
          ([en, jp], index) =>
            `<div class="weekday ${index === 5 ? "saturday" : ""} ${index === 6 ? "sunday" : ""}"><span>${en}</span><small>${jp}</small></div>`,
        )
        .join("")}
    </div>
  `;

  for (let week = 0; week < state.weeks; week += 1) {
    const weekStart = addDays(calendarStart, week * 7);
    const weekEnd = addDays(weekStart, 6);
    const eventsByDay = Array.from({ length: 7 }, (_, day) => {
      const key = dateToString(addDays(weekStart, day));
      return state.items.filter((item) => item.kind === "event" && item.start === key);
    });
    const segments = state.items
      .filter((item) => item.kind === "bar")
      .map((item) => ({ item, start: parseDate(item.start), end: parseDate(item.end) }))
      .filter(({ start, end }) => start <= weekEnd && end >= weekStart)
      .map(({ item, start, end }) => ({
        item,
        startCol: Math.max(0, dateDiff(start, weekStart)),
        endCol: Math.min(6, dateDiff(end, weekStart)),
        continuesLeft: start < weekStart,
        continuesRight: end > weekEnd,
      }))
      .sort((a, b) => a.startCol - b.startCol || b.endCol - a.endCol);

    html += `<div class="week-row">`;
    for (let day = 0; day < 7; day += 1) {
      const date = addDays(weekStart, day);
      const key = dateToString(date);
      const holiday = holidays.get(key);
      const marked = state.showToday !== false && key === state.today;
      const events = eventsByDay[day];
      const isOutsideMonth =
        date.getMonth() !== focusMonth || date.getFullYear() !== focusYear;
      const monthTag =
        date.getDate() === 1 || (week === 0 && day === 0)
          ? `<span class="month-tag">${date.getMonth() + 1}月</span>`
          : "";
      html += `
        <div data-date="${key}" class="day-cell ${day === 5 ? "saturday" : ""} ${day === 6 ? "sunday" : ""} ${holiday ? "holiday" : ""} ${isOutsideMonth ? "outside-month" : ""}">
          <div class="day-head${marked ? " marked-day" : ""}">
            <span class="day-number">${monthTag}${date.getDate()}</span>
            ${marked ? `<span class="today-marker">
              <svg viewBox="0 0 44 50" aria-hidden="true">
                <path d="M39 3 Q32 21 16 35" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
                <path d="M2 48 L11 23 L26 39 Z" fill="currentColor"/>
              </svg>今日</span>` : ""}
            ${holiday ? `<span class="holiday-name" title="${holiday}">${holiday}</span>` : ""}
          </div>
          <div class="day-events">
            ${events
              .map((item) => {
                const category = categoryById(item.categoryId);
                const titleLength = [...item.title].length;
                const widthClass = titleLength <= 3 ? "compact" : "wide";
                const lineClass = titleLength <= 7 ? "single-line" : "multi-line";
                const deadlineClass = item.title.includes("〆切") ? "deadline-event" : "";
                return `<button type="button" data-rename="${item.id}" class="day-event ${widthClass} ${lineClass} ${deadlineClass}" style="background:${category?.color || "#777"}" title="点击编辑：${escapeHtml(item.title)}">${escapeHtml(item.title)}</button>`;
              })
              .join("")}
          </div>
        </div>
      `;
    }

    html += `<div class="bars-layer">`;
    segments.forEach(({ item, startCol, endCol, continuesLeft, continuesRight }) => {
      const category = categoryById(item.categoryId);
      const left = (startCol / 7) * 100;
      const width = ((endCol - startCol + 1) / 7) * 100;
      html += `
        <button type="button" data-rename="${item.id}" class="task-bar ${continuesLeft ? "continues-left" : ""}"
          data-start-col="${startCol}" data-end-col="${endCol}"
          style="left:calc(${left}% + 5px);width:calc(${width}% - 9px);background:${category?.color || "#777"}"
          title="点击编辑：${escapeHtml(item.title)}">
          ${continuesLeft ? "" : '<span class="range-grip" data-edge="start" title="拖动调整开始日期"></span>'}
          ${escapeHtml(item.title)}
          ${continuesRight ? "" : '<span class="range-grip" data-edge="end" title="拖动调整结束日期"></span>'}
        </button>
      `;
    });
    html += `</div></div>`;
  }

  elements.calendar.innerHTML = html;
  layoutCalendarRows();
}

function layoutCalendarRows(grid = elements.calendar) {
  const rows = [...grid.querySelectorAll(".week-row")];
  rows.forEach((row) => {
    const contentBottoms = [...row.querySelectorAll(".day-events")].map((container) =>
      container.offsetTop + container.scrollHeight,
    );
    const placedBars = [];
    [...row.querySelectorAll(".task-bar")].forEach((bar) => {
      const startCol = Number(bar.dataset.startCol);
      const endCol = Number(bar.dataset.endCol);
      let top = Math.max(...contentBottoms.slice(startCol, endCol + 1));
      if (top > 44) top += 6;
      let moved = true;
      while (moved) {
        moved = false;
        placedBars.forEach((placed) => {
          const columnsOverlap = startCol <= placed.endCol && endCol >= placed.startCol;
          const verticallyOverlap = top < placed.bottom && top + 32 > placed.top;
          if (columnsOverlap && verticallyOverlap) {
            top = placed.bottom + 6;
            moved = true;
          }
        });
      }
      bar.style.top = `${top}px`;
      placedBars.push({ startCol, endCol, top, bottom: top + 32 });
    });

    const eventsBottom = Math.max(...contentBottoms);
    const barsBottom = Math.max(0, ...placedBars.map((bar) => bar.bottom));
    row.style.height = `${Math.max(48, eventsBottom + 8, barsBottom + 8)}px`;
  });

}

function renderLegend() {
  const usedIds = new Set(state.items.map((item) => item.categoryId));
  const categories = state.categories.filter((category) => usedIds.has(category.id));
  elements.legend.innerHTML = categories
    .map(
      (category) => `
        <button type="button" class="legend-item" data-rename="${category.id}" title="点击修改主要任务名称">
          <span class="legend-arrow" style="background:${category.color}"></span>
          <span>${escapeHtml(category.name)}</span>
        </button>
      `,
    )
    .join("");
}

function renderScheduleList() {
  const sorted = [...state.items].sort((a, b) => a.start.localeCompare(b.start));
  elements.itemCount.textContent = `${sorted.length} ITEMS`;
  if (!sorted.length) {
    elements.scheduleList.innerHTML = `<div class="empty-state">还没有日程，先从左侧添加一个吧。</div>`;
    return;
  }
  elements.scheduleList.innerHTML = sorted
    .map((item) => {
      const category = categoryById(item.categoryId);
      const dateLabel =
        item.kind === "event" || item.start === item.end
          ? item.start
          : `${item.start} → ${item.end}`;
      return `
        <article class="schedule-card">
          <span class="color-rail" style="background:${category?.color || "#777"}"></span>
          <div>
            <h3>${escapeHtml(item.title)}</h3>
            <p>${item.kind === "bar" ? "任务箭头" : "单日事件"} · ${escapeHtml(category?.name || "未分类")} · ${dateLabel}</p>
          </div>
          <div>
            <button class="delete-before" data-before="${item.start}" title="删除 ${item.start} 之前已结束的日程，不含当天">删除此日期之前</button>
            <button class="delete-button" data-item-id="${item.id}" title="删除日程">×</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function render() {
  renderCalendar();
  renderLegend();
  renderScheduleList();
  saveState();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

const dialog = $("#itemDialog");
const editor = $("#itemEditor");
const fields = editor.elements;
let editingItem = null;

function updateEditorDates() {
  const single = fields.editorKind.value === "event";
  fields.end.disabled = single;
  fields.end.parentElement.style.display = single ? "none" : "flex";
  if (!single) adjustTaskEnd(fields.start, fields.end);
}

function openEditor(item, start = item?.start, end = item?.end) {
  editingItem = item;
  $("#deleteEdit").hidden = !item;
  $("#editorHeading").textContent = item ? "编辑日程" : "添加日程";
  fields.editorKind.value = item?.kind || (start === end ? "event" : "bar");
  fields.itemTitle.value = item?.title || "";
  fields.category.innerHTML = elements.category.innerHTML;
  fields.category.value = item?.categoryId ?? elements.category.value;
  fields.start.value = start;
  fields.end.value = end || start;
  updateEditorDates();
  dialog.showModal();
  fields.itemTitle.select();
}

function bindEditor() {
  $("#deleteEdit").addEventListener("click", () => {
    if (!editingItem || !window.confirm(`删除日程「${editingItem.title}」？`)) return;
    state.items = state.items.filter((item) => item !== editingItem);
    dialog.close();
    render();
    showToast("日程已删除");
  });
  $("#cancelEdit").addEventListener("click", () => dialog.close());
  editor.addEventListener("change", updateEditorDates);
  editor.addEventListener("submit", (event) => {
    event.preventDefault();
    updateEditorDates();
    const kind = fields.editorKind.value;
    const start = fields.start.value;
    const values = {
      title: fields.itemTitle.value.trim(), categoryId: fields.category.value,
      kind, start, end: kind === "event" ? start : fields.end.value,
    };
    if (editingItem) Object.assign(editingItem, values);
    else state.items.push({ id: crypto.randomUUID(), ...values });
    dialog.close();
    render();
    showToast(editingItem ? "日程已更新" : "日程已添加");
  });
}

function dragDates({ item, edge, from, to }) {
  if (!item) return [from, to].sort();
  if (edge === "start") return [to > item.end ? item.end : to, item.end];
  if (edge === "end") return [item.start, to < item.start ? item.start : to];
  const delta = dateDiff(parseDate(to), parseDate(from));
  return [item.start, item.end || item.start].map((date) =>
    dateToString(addDays(parseDate(date), delta)),
  );
}

function bindDateSelection() {
  const grid = elements.calendar;
  let drag;
  function cellAt(event) {
    return document.elementsFromPoint(event.clientX, event.clientY)
      .find((node) => node.matches(".day-cell") && grid.contains(node));
  }
  function clear() {
    if (!drag) return;
    clearTimeout(drag.timer);
    const { id, cells } = drag;
    drag = null;
    grid.classList.remove("dragging");
    grid.querySelectorAll("[data-moving]").forEach((node) => node.removeAttribute("data-moving"));
    cells.forEach((cell) => cell.classList.remove("in-range"));
    if (grid.hasPointerCapture(id)) grid.releasePointerCapture(id);
  }
  function highlight() {
    const [start, end] = dragDates(drag);
    drag.cells.forEach((cell) => {
      const date = cell.dataset.date;
      cell.classList.toggle("in-range", date >= start && date <= end);
    });
  }
  grid.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const cell = cellAt(event);
    if (!cell) return;
    const button = event.target.closest("[data-rename]");
    const item = button && state.items.find((entry) => entry.id === button.dataset.rename);
    clear();
    grid.setPointerCapture(event.pointerId);
    drag = {
      id: event.pointerId, from: cell.dataset.date, to: cell.dataset.date,
      item, edge: event.target.dataset.edge, x: event.clientX, y: event.clientY,
      cells: grid.querySelectorAll(".day-cell"),
      timer: item ? null : setTimeout(highlight, 280),
    };
  });
  function track(event) {
    const cell = cellAt(event);
    if (drag.item && !drag.moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return cell;
      drag.moved = true;
      grid.classList.add("dragging");
      grid.querySelectorAll("[data-rename]").forEach((node) => {
        if (node.dataset.rename === drag.item.id) node.dataset.moving = "";
      });
      highlight();
    }
    if (cell && drag.to !== cell.dataset.date) {
      drag.to = cell.dataset.date;
      highlight();
    }
    return cell;
  }
  grid.addEventListener("pointermove", (event) => {
    if (drag?.id === event.pointerId) track(event);
  });
  grid.addEventListener("pointerup", (event) => {
    if (drag?.id !== event.pointerId) return;
    const cell = track(event);
    const { item, moved } = drag;
    const [start, end] = dragDates(drag);
    clear();
    if (!cell) return;
    if (!item) return openEditor(null, start, end);
    if (!moved) return openEditor(item);
    if (item.start === start && item.end === end) return;
    Object.assign(item, { start, end });
    render();
    showToast(start === end ? `已移至 ${start}` : `已调整为 ${start} → ${end}`);
  });
  grid.addEventListener("lostpointercapture", clear);
  grid.addEventListener("pointercancel", clear);
  window.addEventListener("blur", clear);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clear();
  });
}

function startRename(button) {
  const record = categoryById(button.dataset.rename);
  if (!record) return;
  const rect = button.getBoundingClientRect();
  const input = document.createElement("input");
  input.className = "rename-input";
  input.setAttribute("aria-label", "修改主要任务名称");
  input.value = record.name;
  const width = Math.min(window.innerWidth - 16, Math.max(220, rect.width));
  input.style.width = `${width}px`;
  input.style.left = `${window.scrollX + Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
  input.style.top = `${window.scrollY + rect.top + rect.height / 2}px`;
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape" || event.key === "Enter") {
      event.preventDefault();
      if (event.key === "Escape") input.value = record.name;
      input.blur();
    }
  });
  input.addEventListener("blur", () => {
    const name = input.value.trim();
    input.remove();
    if (!name || name === record.name) return;
    record.name = name;
    const selected = elements.category.value;
    renderCategories();
    elements.category.value = selected;
    render();
  }, { once: true });
  document.body.append(input);
  input.focus({ preventScroll: true });
  input.select();
}

function bindEvents() {
  bindViews();
  bindEditor();
  bindDateSelection();
  elements.canvas.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rename]");
    if (!button) return;
    if (button.classList.contains("legend-item")) return startRename(button);
    // Pointer interactions are handled on release; retain keyboard activation.
    if (event.detail !== 0) return;
    const item = state.items.find((entry) => entry.id === button.dataset.rename);
    if (item) openEditor(item);
  });
  $(".month-nav").addEventListener("click", (event) => {
    const button = event.target.closest("[data-month-step]");
    if (!button) return;
    Object.assign(state, monthRange(viewMonth(), Number(button.dataset.monthStep)));
    elements.start.value = state.start;
    elements.weeks.value = String(state.weeks);
    resetTaskDates();
    render();
  });
  elements.autoMonth.addEventListener("change", () => {
    state.autoMonth = elements.autoMonth.checked;
    if (!state.autoMonth) elements.title.value = state.title;
    render();
  });
  elements.title.addEventListener("input", () => {
    state.title = elements.title.value || "スケジュール";
    render();
  });
  elements.start.addEventListener("change", () => {
    const firstDay = elements.start.value
      ? dateToString(startOfWeek(parseDate(elements.start.value)))
      : state.start;
    if (firstDay !== state.start) {
      state.start = firstDay;
      resetTaskDates();
    }
    elements.start.value = state.start;
    render();
  });
  elements.taskStart.addEventListener("change", () => adjustTaskEnd());
  elements.taskEnd.addEventListener("change", () => adjustTaskEnd());
  elements.weeks.addEventListener("change", () => {
    state.weeks = Number(elements.weeks.value);
    render();
  });
  elements.showToday.addEventListener("change", () => {
    state.showToday = elements.showToday.checked;
    render();
  });
  elements.today.addEventListener("change", () => {
    const today = dateToString(new Date());
    state.today = elements.today.value || today;
    state.manualToday = state.today !== today;
    elements.today.value = state.today;
    $("#followToday").setAttribute("aria-pressed", String(!state.manualToday));
    render();
  });
  $("#followToday").addEventListener("click", () => {
    elements.today.value = dateToString(new Date());
    elements.today.dispatchEvent(new Event("change"));
  });
  window.addEventListener("focus", syncToday);
  window.setInterval(syncToday, 60000);

  document.querySelectorAll('input[name="kind"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      const isEvent = document.querySelector('input[name="kind"]:checked').value === "event";
      elements.taskEndField.style.display = isEvent ? "none" : "flex";
      elements.taskEnd.required = !isEvent;
    });
  });

  $("#scheduleForm").addEventListener("submit", (event) => {
    event.preventDefault();
    adjustTaskEnd();
    const kind = document.querySelector('input[name="kind"]:checked').value;
    const start = elements.taskStart.value;
    const end = kind === "event" ? start : elements.taskEnd.value;
    state.items.push({
      id: crypto.randomUUID(),
      kind,
      title: elements.taskTitle.value.trim(),
      categoryId: elements.category.value,
      start,
      end,
    });
    elements.taskTitle.value = "";
    render();
    showToast("日程已添加");
  });

  $("#categoryForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const nameInput = $("#newCategoryName");
    const id = `category-${Date.now()}`;
    state.categories.push({
      id,
      name: nameInput.value.trim(),
      color: $("#newCategoryColor").value,
    });
    nameInput.value = "";
    renderCategories();
    elements.category.value = id;
    render();
    showToast("主要任务已添加");
  });

  elements.categoryList.addEventListener("input", (event) => {
    const row = event.target.closest("[data-category-id]");
    if (!row || event.target.type !== "color") return;
    const category = categoryById(row.dataset.categoryId);
    category.color = event.target.value;
    render();
  });

  elements.categoryList.addEventListener("click", (event) => {
    const button = event.target.closest(".icon-button");
    if (!button) return;
    const row = button.closest("[data-category-id]");
    const id = row.dataset.categoryId;
    if (state.items.some((item) => item.categoryId === id)) {
      showToast("请先删除使用该颜色的日程");
      return;
    }
    state.categories = state.categories.filter((category) => category.id !== id);
    renderCategories();
    render();
  });

  elements.scheduleList.addEventListener("click", (event) => {
    const cutoff = event.target.closest("[data-before]")?.dataset.before;
    if (cutoff) {
      const remaining = state.items.filter((item) => (item.end || item.start) >= cutoff);
      const count = state.items.length - remaining.length;
      if (!count) return showToast("该日期之前没有已结束的日程");
      if (!window.confirm(`删除「${currentView.name}」中 ${cutoff} 之前已结束的 ${count} 条日程？\n包含屏幕外的日期，不影响其他视图。当天和仍在进行的任务会保留。此操作无法撤销。`)) return;
      state.items = remaining;
      render();
      showToast(`已删除 ${count} 条日程`);
      return;
    }
    const button = event.target.closest("[data-item-id]");
    if (!button) return;
    state.items = state.items.filter((item) => item.id !== button.dataset.itemId);
    render();
    showToast("日程已删除");
  });

  $("#resetButton").addEventListener("click", () => {
    const sample = workspace.views.find((view) => view.id === "sample");
    if (sample) return activateView(sample);
    let name = "示例日程";
    for (let n = 2; workspace.views.some((view) => view.name === name); n++) {
      name = `示例日程 ${n}`;
    }
    activateView({ id: "sample", name, data: defaultState() });
  });
  $("#printButton").addEventListener("click", () => window.print());
  $("#pngRatio").addEventListener("change", (event) => {
    state.pngRatio = event.target.value;
    saveState();
  });
  $("#exportButton").addEventListener("click", exportPng);
  window.addEventListener("resize", () => {
    window.cancelAnimationFrame(resizeFrame);
    resizeFrame = window.requestAnimationFrame(() => layoutCalendarRows());
  });
}

function fitExport(source, ratio) {
  if (ratio !== "4:3" && ratio !== "16:9") return;
  const [x, y] = ratio.split(":").map(Number);
  const grid = source.querySelector(".calendar");
  const rows = [...grid.querySelectorAll(".week-row")];
  source.style.minHeight = "0";
  source.style.padding = "16px 20px";
  source.querySelector(".header-legend").style.flexWrap = "wrap";
  // Reflow at the target width before sharing any spare height among weeks.
  let unit = Math.ceil(930 / x);
  source.style.width = `${unit * x}px`;
  layoutCalendarRows(grid);
  unit = Math.max(unit, Math.ceil(source.offsetHeight / y));
  source.style.width = `${unit * x}px`;
  layoutCalendarRows(grid);
  const extra = (unit * y - source.getBoundingClientRect().height) / rows.length;
  rows.forEach((row) => {
    row.style.height = `${parseFloat(row.style.height) + extra}px`;
  });
  source.style.height = `${unit * y}px`;
}

async function exportPng() {
  const button = $("#exportButton");
  const previousText = button.textContent;
  button.textContent = "生成中…";
  button.disabled = true;
  const stage = document.createElement("div");
  try {
    const source = elements.canvas.cloneNode(true);
    stage.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none";
    stage.inert = true;
    source.style.width = `${elements.canvas.offsetWidth}px`;
    stage.append(source);
    document.body.append(stage);
    fitExport(source, state.pngRatio);
    const clone = source.cloneNode(true);
    const originals = [source, ...source.querySelectorAll("*")];
    const clones = [clone, ...clone.querySelectorAll("*")];
    originals.forEach((node, index) => {
      const computed = getComputedStyle(node);
      clones[index].style.cssText = [...computed]
        .map((property) => `${property}:${computed.getPropertyValue(property)};`)
        .join("");
    });
    clone.style.margin = "0";
    clone.style.boxShadow = "none";
    const width = source.offsetWidth;
    const height = source.offsetHeight;
    stage.remove();
    const markup = new XMLSerializer().serializeToString(clone);
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
        <foreignObject width="100%" height="100%">
          <div xmlns="http://www.w3.org/1999/xhtml">${markup}</div>
        </foreignObject>
      </svg>`;
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const link = document.createElement("a");
    link.download = `${elements.calendarTitle.textContent || "schedule"}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    showToast(`PNG 已导出 · ${canvas.width} × ${canvas.height}`);
  } catch (error) {
    console.error(error);
    showToast("PNG 导出失败，请使用打印 / PDF");
  } finally {
    stage.remove();
    button.textContent = previousText;
    button.disabled = false;
  }
}

function startCalendar() {
  renderControls();
  bindEvents();
  render();
}
if (!hosted) startCalendar();
