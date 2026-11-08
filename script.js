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

function isEligibleDay(key) {
    return !isBuiltInHoliday(key);
}

function daysInCurrentMonth() {
    // makeitFUN uses a consistent 30-day tracking month.
    return 30;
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
    return Boolean(habit.history && habit.history[key]);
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

function isFullCompletedDay(key) {
    if (!isEligibleDay(key)) return false;
    if (state.habits.length === 0) return false;
    return state.habits.every(habit => isDone(habit, key));
}

function getMonthFullDayStats() {
    // Month view always uses a fixed 30-day denominator.
    const keys = monthKeys(false);
    const completedDays = keys.filter(isFullCompletedDay);
    const total = 30;
    const done = completedDays.length;
    const percent = Math.round(done / total * 100);
    return { done, total, percent };
}

function getHabitMonthStats(habit) {
    // Habit view also always uses 30 days.
    const keys = monthKeys(false);
    const done = keys.filter(key => isDone(habit, key) && isEligibleDay(key)).length;
    const total = 30;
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
        const done = isDone(habit);
        const hasSafeZone = habit.safe !== "NA";
        const showActions = state.activeActionHabitId === habit.id;

        const safeTag = hasSafeZone ? `
            <span class="safe-tag">
                SAFE ${escapeHtml(habit.safe)}${habit.safe === "90+" ? "" : "%"}
            </span>
        ` : "";

        return `
            <div class="habit-row ${done ? "done" : ""} ${showActions ? "show-actions" : ""}"
                 data-habit-row="${habit.id}">
                <div class="habit-time">${formatTime(habit.time)}</div>

                <div class="habit-main ${hasSafeZone ? "clickable-habit" : ""}"
                     ${hasSafeZone ? `data-attendance="${habit.id}"` : ""}>
                    <div class="habit-name">
                        ${escapeHtml(habit.name)} ${safeTag}
                    </div>

                    <div class="habit-meta">
                        ${done ? "Completed today" : `Complete by ${formatTime(habit.time)}`} · Hold for options
                    </div>

                    ${hasSafeZone ? `
                        <div class="attendance-hint">
                            Click to open attendance
                        </div>
                    ` : ""}
                </div>

                <button class="complete-button ${done ? "done" : ""}"
                        data-complete="${habit.id}"
                        title="${done ? "Mark incomplete" : "Mark done"}">
                    ${done ? "✓" : "○"}
                </button>

                <div class="habit-actions-overlay">
                    <span class="overlay-habit-title">${escapeHtml(habit.name)}</span>
                    <div class="overlay-buttons">
                        <button class="action-btn reset-habit" data-reset-habit="${habit.id}">RESET</button>
                        <button class="action-btn delete-habit" data-delete-habit="${habit.id}">DELETE</button>
                        <button class="action-btn cancel-action" data-cancel-action="${habit.id}">✕</button>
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

    document.getElementById("weekLabels").innerHTML =
        labels.map(label => `<span>${label}</span>`).join("");

    const container = document.getElementById("weekDots");
    container.innerHTML = "";

    days.forEach((day, index) => {
        const key = dateKey(day);
        const isToday = key === getTodayKey();
        const holiday = isBuiltInHoliday(key);
        const fullDay = isFullCompletedDay(key);
        const past = key < getTodayKey();

        let type = "";

        const hasOverride = state.habits.some(h => h.attendance && h.attendance[key] && h.attendance[key] !== "holiday");
        if (isToday) type = "current";
        else if (fullDay) type = "completed";
        else if (holiday && !hasOverride) type = "holiday";
        else if (past) type = "failed";

        const dot = document.createElement("button");
        dot.className = `week-dot ${type}`;
        dot.style.left = `${(index / 6) * 100}%`;
        dot.dataset.day = key;

        dot.title = holiday
            ? `${formatDate(key)} — Holiday`
            : isToday
                ? "Today"
                : formatDate(key);

        dot.addEventListener("click", event => {
            event.stopPropagation();
            if (type === "completed") {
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
    const isToday = key === getTodayKey();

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

            html += `
                <div class="pop-row">
                    <span>${escapeHtml(habit.name)}</span>
                    <span class="${done ? "pop-done" : "pop-pending"}">
                        ${done ? "✓ done" : "not completed"}
                    </span>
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

function toggleHabit(id) {
    const habit = state.habits.find(h => h.id === id);
    if (!habit) return;

    const today = getTodayKey();
    const currentlyDone = isDone(habit, today);

    setDone(habit, today, !currentlyDone);
    saveHabits();
    renderAll();

    const everythingDone =
        state.habits.length > 0 &&
        state.habits.every(h => isDone(h, today));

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
    return state.habits.find(h => h.id === state.selectedHabitId);
}

function openAttendance(habitId) {
    const habit = state.habits.find(h => h.id === habitId);
    if (!habit || habit.safe === "NA") return;

    state.selectedHabitId = habitId;

    document.getElementById("attendanceCard").classList.remove("hidden");

    document.getElementById("attendanceTitle").textContent = habit.name;
    document.getElementById("attendanceSubtitle").textContent =
        `Safe zone: ${habit.safe}%. Sunday and Monday are built-in holidays.`;

    state.selectedAttendanceDay = null;
    renderAttendance();

    setTimeout(() => {
        document.getElementById("attendanceCard").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    }, 50);
}

function closeAttendance() {
    document.getElementById("attendanceCard").classList.add("hidden");
    state.selectedAttendanceDay = null;
}

function getAttendanceStatus(habit, key) {
    if (habit.attendance && habit.attendance[key]) {
        return habit.attendance[key];
    }

    if (isBuiltInHoliday(key)) return "holiday";
    if (isDone(habit, key)) return "present";
    return "absent";
}

function setAttendanceStatus(habit, key, status) {
    if (!habit) return;

    habit.attendance ||= {};
    habit.attendance[key] = status;

    if (status === "present") {
        setDone(habit, key, true);
    } else if (status === "absent") {
        setDone(habit, key, false);
    } else if (status === "holiday") {
        delete habit.attendance[key];
        setDone(habit, key, false);
    }

    saveHabits();
    renderAttendance();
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

    const body = document.getElementById("attendanceTableBody");
    let html = `<tr><td>${escapeHtml(habit.name)}</td>`;

    for (let day = 1; day <= totalDays; day++) {
        const key = dateKey(new Date(
            new Date().getFullYear(),
            new Date().getMonth(),
            day
        ));

        const holiday = isBuiltInHoliday(key);
        const future = key > getTodayKey();
        const today = key === getTodayKey();

        const status = future ? "future" : getAttendanceStatus(habit, key);

        let text;

        if (status === "present") text = "Present";
        else if (status === "absent") text = "Absent";
        else if (status === "holiday") text = "Holiday";
        else text = "—";

        html += `
            <td>
                <button
                    class="attendance-day ${status} ${today ? "today" : ""}"
                    data-attendance-day="${key}"
                    ${future ? "disabled" : ""}
                    title="${
                        holiday
                            ? "Built-in holiday — click to select"
                            : future
                                ? "Future day"
                                : `Select ${formatDate(key)}`
                    }"
                >
                    ${text}
                </button>
            </td>
        `;
    }

    html += "</tr>";
    body.innerHTML = html;

    document.getElementById("selectedDayText").textContent =
        state.selectedAttendanceDay
            ? formatDate(state.selectedAttendanceDay)
            : "No day selected";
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
        closeAttendance();
    }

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
    if (!document.getElementById("attendanceCard").classList.contains("hidden") && state.selectedHabitId === id) {
        renderAttendance();
    }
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
    const row = event.target.closest("[data-habit-row]");
    if (!row) return;

    if (event.target.closest(".habit-actions-overlay") || event.target.closest("[data-complete]")) {
        return;
    }

    const habitId = row.dataset.habitRow;
    longPressTriggered = false;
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
}

document.addEventListener("click", event => {
    if (longPressTriggered) {
        longPressTriggered = false;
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
        state.activeActionHabitId = null;
        renderHabits();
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

        document.getElementById("selectedDayText").textContent =
            formatDate(state.selectedAttendanceDay);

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
            showMotivation("Select a working day first.");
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
