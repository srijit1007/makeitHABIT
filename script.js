const STORAGE_KEY = "makeitFUN_habits_v3";
const DEFAULT_HOLIDAYS = [0, 6];
const BUILT_IN_HOLIDAYS_KEY = "makeitFUN_built_in_holidays";
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function getDefaultHabits() {
    return [
        { id: crypto.randomUUID(), name: "Brush", time: "07:30", safe: "NA", history: {}, attendance: {} },
        { id: crypto.randomUUID(), name: "Breakfast", time: "08:15", safe: "NA", history: {}, attendance: {} },
        { id: crypto.randomUUID(), name: "Office", time: "10:00", safe: "75", history: {}, attendance: {} },
        { id: crypto.randomUUID(), name: "Gaming", time: "18:00", safe: "NA", history: {}, attendance: {} },
        { id: crypto.randomUUID(), name: "Sleep", time: "23:00", safe: "NA", history: {}, attendance: {} }
    ];
}

let state = {
    habits: loadHabits(),
    builtInHolidays: loadBuiltInHolidays(),
    view: "today",
    selectedHabitId: null,
    attendanceHabitId: null,
    attendanceMonth: null,
    selectedAttendanceDay: null,
    openDay: null,
    activeActionHabitId: null
};

function loadBuiltInHolidays() {
    try {
        const saved = JSON.parse(localStorage.getItem(BUILT_IN_HOLIDAYS_KEY));
        if (Array.isArray(saved) && saved.every(day => Number.isInteger(day) && day >= 0 && day <= 6)) return saved;
    } catch {
        // An unavailable or invalid preference falls back to weekends.
    }
    return DEFAULT_HOLIDAYS;
}

function loadHabits() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (Array.isArray(saved)) return saved;
    } catch (error) {
        console.log("Could not load saved data.");
    }
    return getDefaultHabits();
}

function saveHabits() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.habits));
}

function dateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function parseKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function getTodayKey() {
    return dateKey(new Date());
}

function formatDate(key) {
    return parseKey(key).toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric"
    });
}

function isBuiltInHoliday(key) {
    return DEFAULT_HOLIDAYS.includes(parseKey(key).getDay());
}

function getHolidayWeekdays(habit, key) {
    const session = habit.session;
    const inSession = session && key >= session.start && key <= session.end;
    const rule = habit.holidayRules?.findLast(rule =>
        key >= rule.start && (!rule.end || key <= rule.end)
        && (rule.sessionStart
            ? !inSession || (rule.sessionStart === session.start && rule.end === session.end)
            : !inSession || !session.builtInHolidays)
    );
    return rule?.days
        ?? (inSession ? session.builtInHolidays : undefined)
        ?? habit.primaryHolidays
        ?? (inSession ? session.legacyBuiltInHolidays : undefined)
        ?? habit.monthlyHolidayDefaults?.[key.slice(0, 7)]
        ?? (key.slice(0, 7) < getTodayKey().slice(0, 7) ? DEFAULT_HOLIDAYS : state.builtInHolidays);
}

function getSession(habit) {
    if (habit.session) return habit.session;
    const keys = monthKeys(true);
    return { mode: "month", start: keys[0], end: keys.at(-1) };
}

function* datesInRange(start, end) {
    const date = parseKey(start);
    const last = parseKey(end);
    while (date <= last) {
        yield dateKey(date);
        date.setDate(date.getDate() + 1);
    }
}

function sessionEnd(start, months) {
    const date = parseKey(start);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
    const day = date.getDate();
    date.setMonth(date.getMonth() + months, Math.min(day, lastDay));
    if (day <= lastDay) date.setDate(date.getDate() - 1);
    return dateKey(date);
}

function sessionDateLabel(key) {
    return parseKey(key).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function isEligibleDay(habit, key) {
    return getAttendanceStatus(habit, key) !== "holiday";
}


function daysInCurrentMonth() {
    const now = new Date();
    return new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        0
    ).getDate();
}


function monthKeys(includeFuture = false) {
    const now = new Date();
    const total = daysInCurrentMonth();
    const lastDay = includeFuture ? total : now.getDate();
    const result = [];

    for (let day = 1; day <= lastDay; day++) {
        result.push(dateKey(new Date(now.getFullYear(), now.getMonth(), day)));
    }
    return result;
}

function isDone(habit, key = getTodayKey()) {
    return habit.attendance?.[key] === "holiday" || Boolean(habit.history?.[key]);
}

function setDone(habit, key, value) {
    habit.history ||= {};
    if (value) habit.history[key] = true;
    else delete habit.history[key];
}

function safeZoneNumber(habit) {
    if (!habit || habit.safe === "NA") return null;
    if (habit.safe === "90+") return 90;
    return Number(habit.safe);
}

function getTodayStats() {
    const total = state.habits.length;
    const done = state.habits.filter(habit => isDone(habit)).length;
    const percent = total > 0 ? Math.round(done / total * 100) : 0;
    return { done, total, percent };
}

function getEligibleHabits(key) {
    return state.habits.filter(habit => isEligibleDay(habit, key));
}


function getMonthFullDayStats() {
    const total = daysInCurrentMonth();
    let done = 0;

    for (const key of monthKeys()) {
        const eligibleHabits = getEligibleHabits(key);
        if (eligibleHabits.length > 0 && eligibleHabits.every(habit => isDone(habit, key))) done++;
    }

    const percent = Math.round(done / total * 100);
    return { done, total, percent };
}



function getHabitMonthStats(habit) {
    const total = daysInCurrentMonth();
    const done = monthKeys().filter(key => isEligibleDay(habit, key) && isDone(habit, key)).length;
    const percent = Math.round(done / total * 100);

    return { done, total, percent };
}


function renderDial() {
    let percent = 0;
    let completed = 0;
    let total = 0;
    let caption = "TODAY";
    let subText = "TASKS";
    let safe = null;
    let goalText = "75% · keep";

    if (state.view === "today") {
        const stats = getTodayStats();
        percent = stats.percent;
        completed = stats.done;
        total = stats.total;
        caption = "TODAY";
        subText = "TASKS";
    } else if (state.view === "month") {
        const stats = getMonthFullDayStats();
        percent = stats.percent;
        completed = stats.done;
        total = stats.total;
        caption = "THIS MONTH";
        subText = "DAYS";
    } else if (state.view === "habit") {
        const habit = state.habits.find(h => h.id === state.selectedHabitId) || state.habits[0];

        if (habit) {
            const stats = getHabitMonthStats(habit);
            percent = stats.percent;
            completed = stats.done;
            total = stats.total;
            caption = habit.name.toUpperCase();
            subText = "DAYS";
            safe = safeZoneNumber(habit);
            goalText = safe === null ? "NA · no target" : `${habit.safe}% · keep`;
        }
    }

    const dial = document.getElementById("dialProgress");
    const marker = document.getElementById("dialMarker");

    if (dial) dial.style.setProperty("--percent", percent);
    if (marker) marker.style.setProperty("--angle", `${percent * 3.6}deg`);

    document.getElementById("bigPercent").textContent = `${percent}%`;
    document.getElementById("dialCaption").textContent = caption;
    document.getElementById("daysSubtext").textContent = `${completed} / ${total} ${subText}`;

    const dialInfo = document.getElementById("dialInfo");

    if (state.view === "habit") {
        dialInfo.classList.remove("hidden");
        document.getElementById("safeZoneText").textContent =
            safe === null ? "not set" : `above ${safe}%`;
        document.getElementById("goalText").textContent = goalText;
    } else {
        dialInfo.classList.add("hidden");
    }
}

function renderHabitSelect() {
    const wrap = document.getElementById("habitSelectWrap");
    const select = document.getElementById("habitSelect");

    if (state.view !== "habit") {
        wrap.classList.add("hidden");
        return;
    }

    wrap.classList.remove("hidden");

    if (!state.selectedHabitId && state.habits.length > 0) {
        state.selectedHabitId = state.habits[0].id;
    }

    select.innerHTML = state.habits.map(habit => `
        <option value="${habit.id}">${escapeHtml(habit.name)}</option>
    `).join("");

    if (state.selectedHabitId) select.value = state.selectedHabitId;
}

function renderHabits() {
    const list = document.getElementById("habitList");
    const stats = getTodayStats();

    document.getElementById("todaySummary").textContent =
        `${stats.done} of ${stats.total} completed`;

    document.getElementById("summaryFill").style.width =
        `${stats.percent}%`;

    if (state.habits.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                Nothing tracked yet.<br>
                Add your first habit or click Reset All.
            </div>
        `;
        return;
    }

    // The time input stores zero-padded, 24-hour values such as "06:30".
    const habitsByTime = [...state.habits].sort((a, b) =>
        (a.time || "24:00").localeCompare(b.time || "24:00")
    );
    list.innerHTML = habitsByTime.map(habit => {
        const holiday = habit.attendance?.[getTodayKey()] === "holiday";
        const done = isDone(habit);
        const completionClass = holiday ? "holiday" : done ? "done" : "";
        const hasSafeZone = habit.safe !== "NA";
        const mainTag = hasSafeZone ? "button" : "div";
        const completionLabel = holiday ? "Holiday — mark absent" : done ? "Mark incomplete" : "Mark done";
        const showActions = state.activeActionHabitId === habit.id;

        const safeTag = hasSafeZone ? `
            <span class="safe-tag">
                SAFE ${escapeHtml(habit.safe)}${habit.safe === "90+" ? "" : "%"}
            </span>
        ` : "";

        return `
            <div class="habit-row ${completionClass} ${showActions ? "show-actions" : ""}"
                 data-habit-row="${habit.id}">
                <div class="habit-time">${formatTime(habit.time)}</div>

                <${mainTag} class="habit-main ${hasSafeZone ? "clickable-habit" : ""}"
                     ${hasSafeZone ? `type="button" data-attendance="${habit.id}"` : ""}>
                    <span class="habit-name">
                        ${escapeHtml(habit.name)} ${safeTag}
                    </span>

                    <span class="habit-options-hint">Double tap or hold for options</span>

                    ${hasSafeZone ? `
                        <span class="attendance-hint">Open attendance</span>
                    ` : ""}
                </${mainTag}>

                <button class="complete-button ${completionClass}"
                        data-complete="${habit.id}"
                        aria-label="${completionLabel}: ${escapeHtml(habit.name)}"
                        title="${completionLabel}">
                    ${done ? "✓" : "○"}
                </button>

                <button type="button" class="habit-options" data-habit-options="${habit.id}"
                        aria-label="Options for ${escapeHtml(habit.name)}">⋯</button>

                <div class="habit-actions-overlay">
                    <span class="overlay-habit-title">${escapeHtml(habit.name)}</span>
                    <div class="overlay-buttons">
                        <button class="action-btn reset-habit" data-reset-habit="${habit.id}">RESET</button>
                        <button class="action-btn delete-habit" data-delete-habit="${habit.id}">DELETE</button>
                        <button class="action-btn cancel-action" data-cancel-action="${habit.id}" aria-label="Close habit options">✕</button>
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

function renderWeek() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(today);
    monday.setDate(today.getDate() + mondayOffset);

    const days = Array.from({ length: 7 }, (_, index) => {
        const day = new Date(monday);
        day.setDate(monday.getDate() + index);
        return day;
    });

    const labels = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

    const container = document.getElementById("weekDots");
    container.innerHTML = "";

    days.forEach((day, index) => {
        const key = dateKey(day);
        const isToday = key === dateKey(today);
        const eligibleHabits = getEligibleHabits(key);
        const holiday = state.habits.length > 0
            ? eligibleHabits.length === 0
            : isBuiltInHoliday(key);
        const past = key < dateKey(today);
        const fullDay = past && eligibleHabits.length > 0
            && eligibleHabits.every(habit => isDone(habit, key));

        let type = "";

        if (isToday) type = "current";
        else if (fullDay) type = "completed";
        else if (holiday) type = "holiday";
        else if (past) type = "failed";

        const dot = document.createElement("button");
        dot.className = `week-dot ${type}`;
        dot.type = "button";
        dot.textContent = labels[index];
        dot.dataset.day = key;

        dot.title = holiday
            ? `${formatDate(key)} — Holiday`
            : isToday
                ? "Today"
                : `${formatDate(key)}${fullDay ? " — Complete" : ""}`;
        dot.setAttribute("aria-label", dot.title);
        if (isToday) dot.setAttribute("aria-current", "date");

        dot.addEventListener("click", event => {
            event.stopPropagation();
            if (state.openDay === key) {
                closePopover();
                return;
            }
            openDayPopover(key);
        });

        container.appendChild(dot);
    });
}

function openDayPopover(key) {
    const popover = document.getElementById("dayPopover");
    const today = getTodayKey();
    const isToday = key === today;

    let html = `
        <h4>${isToday ? "Today" : formatDate(key)}</h4>
    `;

    if (state.habits.length === 0) {
        html += `
            <div class="pop-row">
                <span>No habits</span>
                <span>—</span>
            </div>
        `;
    } else {
        state.habits.forEach(habit => {
            const done = isDone(habit, key);
            const holiday = !isEligibleDay(habit, key);
            const status = holiday ? "Holiday" : done ? "✓ done" : "not completed";
            const canEdit = key < today && !holiday;

            html += `
                <div class="pop-row">
                    <span>${escapeHtml(habit.name)}</span>
                    ${canEdit
                        ? `<button type="button" class="pop-toggle ${done ? "pop-done" : ""}" data-past-habit="${habit.id}" aria-label="Completed: ${escapeHtml(habit.name)}" aria-pressed="${done}">${done ? "✓ Done" : "Mark done"}</button>`
                        : `<span class="${done ? "pop-done" : "pop-pending"}">${status}</span>`}
                </div>
            `;
        });
    }

    popover.innerHTML = html;
    popover.classList.add("show");
    state.openDay = key;
}

function closePopover() {
    const popover = document.getElementById("dayPopover");
    popover.classList.remove("show");
    state.openDay = null;
}

function toggleHabit(id, key = getTodayKey()) {
    const habit = state.habits.find(h => h.id === id);
    if (!habit) return;

    const currentlyDone = isDone(habit, key);

    if (habit.safe !== "NA") {
        setAttendanceStatus(habit, key, currentlyDone ? "absent" : "present");
    } else {
        setDone(habit, key, !currentlyDone);
        saveHabits();
        renderAll();
    }

    const everythingDone =
        state.habits.length > 0 &&
        key === getTodayKey() && state.habits.every(h => isDone(h, key));

    if (everythingDone) {
        showMotivation("Perfect day. Every task is complete. 🚀");
    }
}

function formatTime(time) {
    if (!time) return "--:--";

    const [hour, minute] = time.split(":").map(Number);
    const date = new Date();
    date.setHours(hour, minute, 0, 0);

    return date.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function getAttendanceHabit() {
    return state.habits.find(h => h.id === state.attendanceHabitId);
}

function openAttendance(habitId) {
    const habit = state.habits.find(h => h.id === habitId);
    if (!habit || habit.safe === "NA") return;

    state.attendanceHabitId = habitId;

    document.getElementById("attendanceCard").classList.remove("hidden");

    document.getElementById("attendanceTitle").textContent = habit.name;
    selectSessionDate(habit);
    renderAttendance();

    const tableWrapper = document.querySelector(".attendance-table-wrapper");
    const todayButton = tableWrapper.querySelector(".attendance-day.today");
    if (todayButton && tableWrapper.clientWidth > 0) {
        const stickyColumn = tableWrapper.querySelector("th");
        tableWrapper.scrollLeft += todayButton.getBoundingClientRect().left
            - tableWrapper.getBoundingClientRect().left - stickyColumn.offsetWidth - 8;
    }

    setTimeout(() => {
        document.getElementById("attendanceCard").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }, 50);
}

function closeAttendance() {
    document.getElementById("attendanceCard").classList.add("hidden");
    state.attendanceHabitId = null;
    state.selectedAttendanceDay = null;
}

function getAttendanceStatus(habit, key) {
    const weekdays = getHolidayWeekdays(habit, key);
    const scheduledHoliday = weekdays.includes(parseKey(key).getDay());
    if (scheduledHoliday && weekdays === habit.primaryHolidays && !habit.primaryHolidayExceptions?.[key]) {
        return "holiday";
    }
    const override = habit.attendance?.[key];
    const done = isDone(habit, key);
    if (override === "holiday") return "holiday";
    if (!override && scheduledHoliday) {
        return "holiday";
    }
    return done ? "present" : "absent";
}

function setAttendanceStatus(habit, key, status) {
    if (!habit) return;

    habit.attendance ||= {};
    habit.attendance[key] = status;
    if (getHolidayWeekdays(habit, key) === habit.primaryHolidays
        && habit.primaryHolidays.includes(parseKey(key).getDay())) {
        habit.primaryHolidayExceptions ||= {};
        habit.primaryHolidayExceptions[key] = true;
    }

    setDone(habit, key, status === "present");

    saveHabits();
    renderAll();
}

function getAttendanceStats(habit) {
    const { start, end } = getSession(habit);
    const today = getTodayKey();

    let present = 0;
    let absent = 0;
    let holiday = 0;

    for (const key of datesInRange(start, end < today ? end : today)) {
        const status = getAttendanceStatus(habit, key);

        if (status === "present") present++;
        else if (status === "absent") absent++;
        else if (status === "holiday") holiday++;
    }

    const workingDays = present + absent;
    const percent = workingDays > 0
        ? Math.round(present / workingDays * 100)
        : 0;

    return { present, absent, holiday, percent };
}

function getAttendanceGoal(habit, stats) {
    const target = safeZoneNumber(habit);
    const today = getTodayKey();
    let present = stats.present;
    let workingDays = present + stats.absent;
    const reached = () => workingDays > 0 && present * 100 >= target * workingDays;

    if (reached()) return { days: 0, startsToday: false };

    const { start, end } = getSession(habit);
    const startsToday = today >= start && today <= end && getAttendanceStatus(habit, today) === "absent";
    let days = 0;
    for (const key of datesInRange(start > today ? start : today, end)) {
        if ((key === today && !startsToday) || !isEligibleDay(habit, key)) continue;

        days++;
        present++;
        // Turning today's absence into a presence does not add a working day.
        if (key > today) workingDays++;
        if (reached()) return { days, startsToday };
    }

    return { days: null, startsToday };
}

function selectSessionDate(habit) {
    const { start, end } = getSession(habit);
    const today = getTodayKey();
    const key = today < start ? start : today > end ? end : today;
    state.attendanceMonth = key.slice(0, 7);
    state.selectedAttendanceDay = key <= today ? key : null;
}

function renderAttendance() {
    const habit = getAttendanceHabit();
    if (!habit) return;

    const session = getSession(habit);
    if (state.attendanceMonth < session.start.slice(0, 7) || state.attendanceMonth > session.end.slice(0, 7)) {
        selectSessionDate(habit);
    }
    const month = parseKey(`${state.attendanceMonth}-01`);
    const firstOfMonth = dateKey(month);
    const lastOfMonth = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    const keys = [...datesInRange(
        session.start > firstOfMonth ? session.start : firstOfMonth,
        session.end < lastOfMonth ? session.end : lastOfMonth
    )];
    const stats = getAttendanceStats(habit);
    document.getElementById("sessionButtonValue").textContent = session.mode === "month"
        ? "Current month" : session.mode === "custom" ? "Custom" : `${session.mode} mo`;
    document.getElementById("openSession").title =
        `${sessionDateLabel(session.start)} – ${sessionDateLabel(session.end)}`;
    document.getElementById("attendanceSubtitle").textContent =
        `Safe zone: ${safeZoneNumber(habit)}% · ${sessionDateLabel(session.start)} – ${sessionDateLabel(session.end)}`;
    document.getElementById("attendanceMonth").textContent =
        month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    document.getElementById("previousAttendanceMonth").disabled = firstOfMonth <= session.start;
    document.getElementById("nextAttendanceMonth").disabled = lastOfMonth >= session.end;

    document.getElementById("attendancePresent").textContent = stats.present;
    document.getElementById("attendanceAbsent").textContent = stats.absent;
    document.getElementById("attendanceHoliday").textContent = stats.holiday;
    document.getElementById("attendancePercent").textContent = `${stats.percent}%`;

    const goal = getAttendanceGoal(habit, stats);
    const target = habit.safe === "90+" ? "90%+" : `${habit.safe}%`;
    document.getElementById("attendanceGoal").textContent = goal.days === 0
        ? `${target} safe zone reached`
        : goal.days === null
            ? `${target} safe zone out of reach this session`
            : `${goal.days} consecutive working ${goal.days === 1 ? "day" : "days"} to reach ${target}`;
    document.getElementById("attendanceGoalDetail").textContent = goal.days === 0
        ? "Keep marking working days Present to stay on target."
        : goal.days === null
            ? "Even marking every remaining working day Present won’t reach the target."
            : `Mark each working day Present, starting ${goal.startsToday ? "today" : "on the next working day"}. Holidays don’t count.`;

    const header = document.getElementById("attendanceHeaderRow");
    header.innerHTML = "<th>HABIT</th>";

    for (const key of keys) {
        const th = document.createElement("th");
        th.textContent = Number(key.slice(-2));
        header.appendChild(th);
    }

    const desktopDays = [];
    const mobileDays = WEEKDAY_NAMES.map(day =>
        `<span class="attendance-weekday" title="${day}">${day.slice(0, 3)}</span>`
    );
    const leadingDays = keys.length > 0 ? parseKey(keys[0]).getDay() : 0;
    for (let i = 0; i < leadingDays; i++) {
        mobileDays.push('<span aria-hidden="true"></span>');
    }
    const todayKey = getTodayKey();
    for (const key of keys) {
        const future = key > todayKey;
        const today = key === todayKey;

        const actualStatus = getAttendanceStatus(habit, key);
        const status = future && actualStatus !== "holiday" ? "future" : actualStatus;

        let text;

        if (status === "present") text = "Present";
        else if (status === "absent") text = "Absent";
        else if (status === "holiday") text = "Holiday";
        else text = "—";

        const label = `${formatDate(key)}: ${future ? "Future day" : text}`;
        const button = `
            <button type="button"
                class="attendance-day ${status} ${today ? "today" : ""}"
                data-attendance-day="${key}" ${future ? "disabled" : ""}
                aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
        `;
        desktopDays.push(`<td>${button}${text}</button></td>`);
        mobileDays.push(`${button}<strong>${Number(key.slice(-2))}</strong><span>${text}</span></button>`);
    }

    document.getElementById("attendanceTableBody").innerHTML =
        `<tr><td>${escapeHtml(habit.name)}</td>${desktopDays.join("")}</tr>`;
    document.getElementById("attendanceMobileDays").innerHTML = mobileDays.join("");
    renderAttendanceSelection();
}

function renderAttendanceSelection() {
    const key = state.selectedAttendanceDay;
    const habit = getAttendanceHabit();
    const monthStart = `${state.attendanceMonth}-01`;
    const sessionStart = getSession(habit).start;
    const holidayDays = getHolidayWeekdays(habit, key ?? (sessionStart > monthStart ? sessionStart : monthStart));
    document.getElementById("holidaySummary").textContent =
        holidayDays.map(day => WEEKDAY_NAMES[day]).join(", ") || "No built-in holidays";
    document.getElementById("selectedDayText").textContent =
        key === getTodayKey() ? `Today · ${formatDate(key)}` : key ? formatDate(key) : "No day selected";
    document.querySelectorAll("[data-attendance-day]:not(:disabled)").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.attendanceDay === key));
    });
}

function escapeHtml(text) {
    return String(text)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

const motivations = [
    "Consistency is doing the small thing even when nobody is watching.",
    "You don't need a perfect day. You need another honest day.",
    "Small wins repeated become a completely different life.",
    "Keep the promise you made to yourself.",
    "Progress loves repetition. Show up again.",
    "Make it fun. Make it yours. Keep going.",
    "One completed task is better than ten unfinished plans.",
    "Don't break the chain.",
    "Future you is watching what you do today.",
    "A little progress every day adds up."
];

function showMotivation(message) {
    const toast = document.getElementById("motivationToast");

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(window.motivationTimer);

    window.motivationTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3200);
}

function deleteHabit(id) {
    const habit = state.habits.find(h => h.id === id);
    if (!habit) return;

    state.habits = state.habits.filter(h => h.id !== id);
    state.activeActionHabitId = null;

    if (state.selectedHabitId === id) {
        state.selectedHabitId = state.habits[0]?.id || null;
    }
    if (state.attendanceHabitId === id) closeAttendance();

    saveHabits();
    renderAll();
    showMotivation(`Deleted "${habit.name}".`);
}

function resetSingleHabit(id) {
    const habit = state.habits.find(h => h.id === id);
    if (!habit) return;

    habit.history = {};
    habit.attendance = {};
    state.activeActionHabitId = null;

    saveHabits();
    renderAll();
    showMotivation(`Reset progress for "${habit.name}".`);
}

function resetAllHabits() {
    state.habits = getDefaultHabits();
    state.selectedHabitId = state.habits[0]?.id || null;
    state.activeActionHabitId = null;
    closeAttendance();
    saveHabits();
    renderAll();
    showMotivation("All habits reset to default.");
}

let pressTimer = null;
let pressOrigin = null;
let longPressTriggered = false;
let pendingHabitTap = null;
const doubleTapDelay = 350;

function clearHabitTap() {
    clearTimeout(pendingHabitTap?.timer);
    pendingHabitTap = null;
}

function openHabitOptions(id) {
    clearHabitTap();
    state.activeActionHabitId = id;
    renderHabits();
    document.querySelector(".show-actions .action-btn")?.focus({ preventScroll: true });
}

document.addEventListener("pointerdown", event => {
    longPressTriggered = false;
    if (event.button !== 0 || !event.isPrimary) return;

    const row = event.target.closest("[data-habit-row]");
    if (!row) return;

    if (event.target.closest(".habit-actions-overlay, [data-complete], [data-habit-options]")) {
        return;
    }

    const habitId = row.dataset.habitRow;
    clearLongPress();
    pressOrigin = { x: event.clientX, y: event.clientY, id: event.pointerId };
    row.classList.add("pressing");

    pressTimer = setTimeout(() => {
        longPressTriggered = true;
        clearLongPress();
        openHabitOptions(habitId);
    }, 500);
});

function clearLongPress() {
    clearTimeout(pressTimer);
    pressOrigin = null;
    document.querySelectorAll(".habit-row.pressing").forEach(row => {
        row.classList.remove("pressing");
    });
}

document.addEventListener("pointermove", event => {
    if (pressOrigin?.id === event.pointerId
        && Math.hypot(event.clientX - pressOrigin.x, event.clientY - pressOrigin.y) > 10) {
        clearLongPress();
    }
}, { passive: true });

document.addEventListener("pointerup", clearLongPress);
document.addEventListener("pointerleave", clearLongPress);
document.addEventListener("pointercancel", clearLongPress);

function renderAll() {
    document.querySelectorAll(".view-btn").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.view === state.view
        );
    });

    renderHabitSelect();
    renderDial();
    renderHabits();
    renderWeek();
    renderAttendance();
    if (state.openDay) openDayPopover(state.openDay);
}

document.addEventListener("click", event => {
    if (longPressTriggered) {
        longPressTriggered = false;
        return;
    }

    const row = event.target.closest("[data-habit-row]");
    const isRowTap = row && event.detail > 0
        && !event.target.closest(".habit-actions-overlay, [data-complete], [data-habit-options]");
    if (isRowTap && pendingHabitTap?.id === row.dataset.habitRow) {
        openHabitOptions(row.dataset.habitRow);
        return;
    }
    clearHabitTap();

    const pastButton = event.target.closest("[data-past-habit]");
    if (pastButton && state.openDay && state.openDay < getTodayKey()) {
        toggleHabit(pastButton.dataset.pastHabit, state.openDay);
        document.querySelectorAll("[data-past-habit]").forEach(button => {
            if (button.dataset.pastHabit === pastButton.dataset.pastHabit) button.focus();
        });
        return;
    }

    const deleteBtn = event.target.closest("[data-delete-habit]");
    if (deleteBtn) {
        deleteHabit(deleteBtn.dataset.deleteHabit);
        return;
    }

    const resetBtn = event.target.closest("[data-reset-habit]");
    if (resetBtn) {
        resetSingleHabit(resetBtn.dataset.resetHabit);
        return;
    }

    const cancelBtn = event.target.closest("[data-cancel-action]");
    if (cancelBtn) {
        const row = cancelBtn.closest("[data-habit-row]");
        state.activeActionHabitId = null;
        renderHabits();
        const options = Array.from(document.querySelectorAll("[data-habit-options]"))
            .find(button => button.dataset.habitOptions === row.dataset.habitRow);
        options?.focus();
        return;
    }

    const optionsBtn = event.target.closest("[data-habit-options]");
    if (optionsBtn) {
        openHabitOptions(optionsBtn.dataset.habitOptions);
        return;
    }

    if (state.activeActionHabitId && !event.target.closest(".habit-actions-overlay")) {
        state.activeActionHabitId = null;
        renderHabits();
    }

    const completeButton = event.target.closest("[data-complete]");

    if (completeButton) {
        toggleHabit(completeButton.dataset.complete);
        return;
    }

    const attendanceHabit = event.target.closest("[data-attendance]");

    if (attendanceHabit && !isRowTap) {
        openAttendance(attendanceHabit.dataset.attendance);
        return;
    }

    if (isRowTap) {
        const id = row.dataset.habitRow;
        const timer = setTimeout(() => {
            pendingHabitTap = null;
            if (attendanceHabit) openAttendance(id);
        }, doubleTapDelay);
        pendingHabitTap = { id, timer };
    }

    const attendanceDay = event.target.closest("[data-attendance-day]");

    if (attendanceDay && !attendanceDay.disabled) {
        state.selectedAttendanceDay =
            attendanceDay.dataset.attendanceDay;

        renderAttendanceSelection();

        return;
    }

    if (!event.target.closest(".week-card")) {
        closePopover();
    }
});

document.querySelectorAll(".view-btn").forEach(button => {
    button.addEventListener("click", () => {
        state.view = button.dataset.view;

        if (
            state.view === "habit" &&
            !state.selectedHabitId &&
            state.habits.length
        ) {
            state.selectedHabitId = state.habits[0].id;
        }

        renderAll();
    });
});

document.getElementById("habitSelect").addEventListener("change", event => {
    state.selectedHabitId = event.target.value;
    renderDial();
});

document.getElementById("openAddHabit").addEventListener("click", () => {
    document.getElementById("addHabitCard").classList.remove("hidden");
    document.getElementById("habitName").focus();
});

document.getElementById("closeAddHabit").addEventListener("click", () => {
    document.getElementById("addHabitCard").classList.add("hidden");
});

document.getElementById("resetAllHabits").addEventListener("click", resetAllHabits);

document.getElementById("habitForm").addEventListener("submit", event => {
    event.preventDefault();

    const name = document.getElementById("habitName").value.trim();
    const time = document.getElementById("habitTime").value;
    const safe = document.getElementById("safeZone").value;

    if (!name || !time) return;
    const mode = document.getElementById("habitSession").value;
    if (safe !== "NA" && mode === "NA") return;
    const startInput = document.getElementById("habitSessionStart");
    const endInput = document.getElementById("habitSessionEnd");
    const start = mode === "custom" ? startInput.value : getTodayKey();
    if (mode === "custom" && !validateSessionDates(startInput, endInput)) return;

    const newHabit = {
        id: crypto.randomUUID(),
        name,
        time,
        safe,
        ...(mode !== "NA" && {
            session: {
                mode, start,
                end: mode === "custom" ? endInput.value : sessionEnd(start, Number(mode)),
                builtInHolidays: state.builtInHolidays
            }
        }),
        history: {},
        attendance: {}
    };

    state.habits.push(newHabit);
    state.selectedHabitId = newHabit.id;

    saveHabits();

    event.target.reset();
    document.getElementById("habitTime").value = "07:30";
    document.getElementById("safeZone").value = "NA";
    updateCreationSessionFields();

    document.getElementById("addHabitCard").classList.add("hidden");

    renderAll();

    showMotivation(`${name} added. Now make it part of your routine.`);
});

document.getElementById("closeAttendance").addEventListener(
    "click",
    closeAttendance
);

document.querySelectorAll(".attendance-control[data-status]").forEach(button => {
    button.addEventListener("click", () => {
        const status = button.dataset.status;
        const habit = getAttendanceHabit();
        const day = state.selectedAttendanceDay;

        if (!habit || !day) {
            showMotivation("Select a day first.");
            return;
        }

        setAttendanceStatus(habit, day, status);
    });
});

function updateCreationSessionFields() {
    const session = document.getElementById("habitSession");
    const requiresSession = document.getElementById("safeZone").value !== "NA";
    session.querySelector('option[value="NA"]').disabled = requiresSession;
    if (requiresSession && session.value === "NA") session.value = "1";
    const custom = session.value === "custom";
    document.getElementById("habitSessionDates").classList.toggle("hidden", !custom);
    document.getElementById("habitSessionStart").required = custom;
    const end = document.getElementById("habitSessionEnd");
    end.required = custom;
    end.setCustomValidity("");
}

function validateSessionDates(start, end) {
    end.setCustomValidity(end.value < start.value ? "End date must be on or after the start date." : "");
    return end.reportValidity();
}

document.getElementById("habitSession").addEventListener("change", updateCreationSessionFields);
document.getElementById("safeZone").addEventListener("change", updateCreationSessionFields);

const sessionDialog = document.getElementById("sessionDialog");
const attendanceSession = document.getElementById("attendanceSession");
const attendanceStart = document.getElementById("attendanceSessionStart");
const attendanceEnd = document.getElementById("attendanceSessionEnd");

function updateSessionEnd() {
    attendanceEnd.readOnly = attendanceSession.value !== "custom";
    attendanceEnd.setCustomValidity("");
    if (attendanceEnd.readOnly && attendanceStart.value) {
        attendanceEnd.value = sessionEnd(attendanceStart.value, Number(attendanceSession.value));
    }
}

document.getElementById("openSession").addEventListener("click", () => {
    const session = getSession(getAttendanceHabit());
    attendanceSession.value = session.mode === "month" ? "custom" : session.mode;
    attendanceStart.value = session.start;
    attendanceEnd.value = session.end;
    updateSessionEnd();
    sessionDialog.showModal();
});
attendanceSession.addEventListener("change", updateSessionEnd);
attendanceStart.addEventListener("input", updateSessionEnd);

for (const id of ["habitSessionStart", "habitSessionEnd", "attendanceSessionEnd"]) {
    document.getElementById(id).addEventListener("input", event => {
        const form = event.target.form;
        form.querySelector(id.startsWith("habit") ? "#habitSessionEnd" : "#attendanceSessionEnd").setCustomValidity("");
    });
}

document.getElementById("sessionForm").addEventListener("submit", event => {
    event.preventDefault();
    const habit = getAttendanceHabit();
    if (!habit || !validateSessionDates(attendanceStart, attendanceEnd)) return;
    const previous = getSession(habit);
    const start = attendanceStart.value;
    const end = attendanceEnd.value;
    const sameDates = start === previous.start && end === previous.end;
    habit.session = {
        ...(sameDates ? previous : { builtInHolidays: state.builtInHolidays }),
        mode: attendanceSession.value, start, end
    };
    saveHabits();
    selectSessionDate(habit);
    renderAttendance();
    sessionDialog.close();
});

function changeAttendanceMonth(offset) {
    const month = parseKey(`${state.attendanceMonth}-01`);
    month.setMonth(month.getMonth() + offset);
    state.attendanceMonth = dateKey(month).slice(0, 7);
    state.selectedAttendanceDay = null;
    renderAttendance();
    document.querySelector(".attendance-table-wrapper").scrollLeft = 0;
}

document.getElementById("previousAttendanceMonth").addEventListener("click", () => changeAttendanceMonth(-1));
document.getElementById("nextAttendanceMonth").addEventListener("click", () => changeAttendanceMonth(1));

const holidayDialog = document.getElementById("holidayDialog");
const holidayWeekdays = document.getElementById("holidayWeekdays");
const holidayForm = document.getElementById("holidayForm");
let editingBuiltInHolidays = false;

function holidayEffectiveDate(habit) {
    const { start, end } = getSession(habit);
    const key = state.selectedAttendanceDay ?? getTodayKey();
    return key < start ? start : key > end ? end : key;
}

function openHolidaySettings(builtIn) {
    const habit = getAttendanceHabit();
    editingBuiltInHolidays = builtIn;
    const effectiveDate = holidayEffectiveDate(habit);
    const days = builtIn ? state.builtInHolidays : getHolidayWeekdays(habit, effectiveDate);
    holidayForm.reset();
    document.getElementById("holidayDialogTitle").textContent = builtIn ? "Default Holidays" : "BUILT IN HOLIDAYS";
    document.getElementById("holidayScopes").classList.toggle("hidden", builtIn);
    document.getElementById("builtInHolidayHelp").classList.toggle("hidden", !builtIn);
    document.getElementById("holidayOnwardLabel").textContent =
        `From ${sessionDateLabel(effectiveDate)} to the end of this session`;
    holidayWeekdays.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(day => `
        <label>
            <input type="checkbox" name="holidayDay" value="${day}" aria-label="${WEEKDAY_NAMES[day]}" ${days.includes(day) ? "checked" : ""}>
            <span>${WEEKDAY_NAMES[day].slice(0, 3)}</span>
        </label>
    `).join("");
    holidayDialog.showModal();
}

document.getElementById("openDefaultHolidays").addEventListener("click", () => openHolidaySettings(false));
document.getElementById("openBuiltInHolidays").addEventListener("click", () => openHolidaySettings(true));

holidayForm.addEventListener("submit", event => {
    event.preventDefault();
    const habit = getAttendanceHabit();
    if (!habit) return;
    const form = new FormData(holidayForm);
    const days = form.getAll("holidayDay").map(Number).sort((a, b) => a - b);
    if (editingBuiltInHolidays) {
        const month = getTodayKey().slice(0, 7);
        for (const existing of state.habits) {
            existing.monthlyHolidayDefaults ||= {};
            existing.monthlyHolidayDefaults[month] ??= state.builtInHolidays;
            if (existing.session) {
                if (!existing.session.builtInHolidays) existing.session.legacyBuiltInHolidays ??= state.builtInHolidays;
            }
        }
        saveHabits();
        localStorage.setItem(BUILT_IN_HOLIDAYS_KEY, JSON.stringify(days));
        state.builtInHolidays = days;
    } else {
        const { start, end } = getSession(habit);
        habit.holidayRules ||= [];
        habit.holidayRules.push({
            start: form.get("holidayScope") === "session" ? start : holidayEffectiveDate(habit),
            sessionStart: start,
            end,
            days
        });
        saveHabits();
    }
    renderAll();
    holidayDialog.close();
});

document.querySelectorAll("[data-close-dialog]").forEach(button => {
    button.addEventListener("click", () => button.closest("dialog").close());
});

document.getElementById("motivationButton").addEventListener("click", () => {
    const index = Math.floor(Math.random() * motivations.length);
    showMotivation(motivations[index]);
});

renderAll();
