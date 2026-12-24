const STORAGE_KEY = "makeitFUN_habits_v3";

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
    view: "today",
    selectedHabitId: null,
    attendanceHabitId: null,
    selectedAttendanceDay: null,
    openDay: null,
    activeActionHabitId: null
};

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
    const day = parseKey(key).getDay();
    return day === 0 || day === 1; // Sunday + Monday are initially holidays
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

    list.innerHTML = state.habits.map(habit => {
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

                    <span class="habit-meta">
                        ${holiday ? "Holiday · counts as complete" : done ? "Completed today" : `Complete by ${formatTime(habit.time)}`}<span class="hold-hint"> · Hold for options</span>
                    </span>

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
    document.getElementById("attendanceSubtitle").textContent =
        `Safe zone: ${habit.safe}%. Sunday and Monday are built-in holidays.`;

    state.selectedAttendanceDay = getTodayKey();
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
    const override = habit.attendance?.[key];
    const done = isDone(habit, key);
    if (override === "holiday") return "holiday";
    if (!override && isBuiltInHoliday(key) && !(habit.safe !== "NA" && done)) {
        return "holiday";
    }
    return done ? "present" : "absent";
}

function setAttendanceStatus(habit, key, status) {
    if (!habit) return;

    habit.attendance ||= {};
    habit.attendance[key] = status;

    setDone(habit, key, status === "present");

    saveHabits();
    renderAll();
}

function getAttendanceStats(habit) {
    const keys = monthKeys(false);

    let present = 0;
    let absent = 0;
    let holiday = 0;

    keys.forEach(key => {
        const status = getAttendanceStatus(habit, key);

        if (status === "present") present++;
        else if (status === "absent") absent++;
        else if (status === "holiday") holiday++;
    });

    const workingDays = present + absent;
    const percent = workingDays > 0
        ? Math.round(present / workingDays * 100)
        : 0;

    return { present, absent, holiday, percent };
}

function renderAttendance() {
    const habit = getAttendanceHabit();
    if (!habit) return;

    const totalDays = daysInCurrentMonth();
    const stats = getAttendanceStats(habit);

    document.getElementById("attendancePresent").textContent = stats.present;
    document.getElementById("attendanceAbsent").textContent = stats.absent;
    document.getElementById("attendanceHoliday").textContent = stats.holiday;
    document.getElementById("attendancePercent").textContent = `${stats.percent}%`;

    const header = document.getElementById("attendanceHeaderRow");
    header.innerHTML = "<th>HABIT</th>";

    for (let day = 1; day <= totalDays; day++) {
        const th = document.createElement("th");
        th.textContent = day;
        header.appendChild(th);
    }

    const desktopDays = [];
    const mobileDays = [];
    const todayKey = getTodayKey();
    for (const key of monthKeys(true)) {
        const future = key > todayKey;
        const today = key === todayKey;

        const status = future ? "future" : getAttendanceStatus(habit, key);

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
let longPressTriggered = false;

document.addEventListener("pointerdown", event => {
    longPressTriggered = false;
    if (event.button !== 0 || (event.pointerType === "touch" && matchMedia("(max-width: 600px)").matches)) return;

    const row = event.target.closest("[data-habit-row]");
    if (!row) return;

    if (event.target.closest(".habit-actions-overlay, [data-complete], [data-habit-options]")) {
        return;
    }

    const habitId = row.dataset.habitRow;
    row.classList.add("pressing");

    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
        longPressTriggered = true;
        row.classList.remove("pressing");
        state.activeActionHabitId = habitId;
        renderHabits();
    }, 500);
});

function clearLongPress() {
    clearTimeout(pressTimer);
    document.querySelectorAll(".habit-row.pressing").forEach(row => {
        row.classList.remove("pressing");
    });
}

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
        state.activeActionHabitId = optionsBtn.dataset.habitOptions;
        renderHabits();
        document.querySelector(".show-actions .action-btn")?.focus();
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

    if (attendanceHabit) {
        openAttendance(attendanceHabit.dataset.attendance);
        return;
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

    const newHabit = {
        id: crypto.randomUUID(),
        name,
        time,
        safe,
        history: {},
        attendance: {}
    };

    state.habits.push(newHabit);
    state.selectedHabitId = newHabit.id;

    saveHabits();

    event.target.reset();
    document.getElementById("habitTime").value = "07:30";
    document.getElementById("safeZone").value = "NA";

    document.getElementById("addHabitCard").classList.add("hidden");

    renderAll();

    showMotivation(`${name} added. Now make it part of your routine.`);
});

document.getElementById("closeAttendance").addEventListener(
    "click",
    closeAttendance
);

document.querySelectorAll(".attendance-control").forEach(button => {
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

document.getElementById("motivationButton").addEventListener("click", () => {
    const index = Math.floor(Math.random() * motivations.length);
    showMotivation(motivations[index]);
});

renderAll();
