import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const PX_PER_MIN = 1.9;
const START_HOUR = 6;
const END_HOUR = 24;
const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60;
const TIMELINE_HEIGHT = TOTAL_MINUTES * PX_PER_MIN;

const MORANDI_STOPS = [
  { pos: 0, color: "#b9b3aa", name: "Stone", importance: 1 },
  { pos: 20, color: "#b6c1b4", name: "Sage", importance: 1 },
  { pos: 40, color: "#aebdc1", name: "Mist Blue", importance: 2 },
  { pos: 60, color: "#b3a7b9", name: "Dusty Purple", importance: 2 },
  { pos: 80, color: "#b89d96", name: "Dusty Rose", importance: 3 },
  { pos: 100, color: "#9e8e96", name: "Muted Plum", importance: 3 },
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function pad(num) {
  return String(num).padStart(2, "0");
}

function minuteToLabel(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${pad(h)}:${pad(m)}`;
}

function labelToMinute(label) {
  const [h, m] = label.split(":").map(Number);
  return h * 60 + m;
}

function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  return `${y}-${m}-${d}`;
}

function dateKeyToDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(dateKey, offset) {
  const date = dateKeyToDate(dateKey);
  date.setDate(date.getDate() + offset);
  return formatDateKey(date);
}

function getWeekdayLabel(dateKey) {
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return weekdays[dateKeyToDate(dateKey).getDay()];
}

function isToday(dateKey) {
  return dateKey === formatDateKey(new Date());
}

function getMorandiChoice(value) {
  const clamped = clamp(value, 0, 100);
  let nearest = MORANDI_STOPS[0];
  for (const stop of MORANDI_STOPS) {
    if (Math.abs(stop.pos - clamped) < Math.abs(nearest.pos - clamped)) {
      nearest = stop;
    }
  }
  return nearest;
}

function mixWithWhite(hex, ratio) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const nr = Math.round(r + (255 - r) * ratio);
  const ng = Math.round(g + (255 - g) * ratio);
  const nb = Math.round(b + (255 - b) * ratio);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function taskGradient(task) {
  const base = task.color || "#aebdc1";
  const progress = clamp(task.progress ?? 0, 0, 100);
  const light = mixWithWhite(base, 0.62);
  const border = mixWithWhite(base, 0.24);

  return {
    background: `linear-gradient(90deg, ${light} 0%, ${light} ${progress}%, ${base} ${progress}%, ${base} 100%)`,
    borderColor: border,
  };
}

const todayKey = formatDateKey(new Date());

const initialTasks = [
  {
    id: 1,
    title: "Morning startup",
    date: todayKey,
    start: 7 * 60 + 30,
    end: 9 * 60 + 45,
    progress: 20,
    scheduled: true,
    poolX: 18,
    poolY: 18,
    colorValue: 40,
    color: getMorandiChoice(40).color,
    importance: getMorandiChoice(40).importance,
    location: "",
  },
  {
    id: 2,
    title: "Deep work",
    date: todayKey,
    start: 10 * 60 + 20,
    end: 12 * 60,
    progress: 12,
    scheduled: true,
    poolX: 210,
    poolY: 18,
    colorValue: 82,
    color: getMorandiChoice(82).color,
    importance: getMorandiChoice(82).importance,
    location: "",
  },
  {
    id: 3,
    title: "Lunch / reset",
    date: todayKey,
    start: 13 * 60 + 10,
    end: 14 * 60,
    progress: 100,
    scheduled: true,
    poolX: 18,
    poolY: 100,
    colorValue: 16,
    color: getMorandiChoice(16).color,
    importance: getMorandiChoice(16).importance,
    location: "",
  },
  {
    id: 4,
    title: "Read papers",
    date: todayKey,
    start: 16 * 60,
    end: 17 * 60,
    progress: 34,
    scheduled: false,
    poolX: 18,
    poolY: 18,
    colorValue: 58,
    color: getMorandiChoice(58).color,
    importance: getMorandiChoice(58).importance,
    location: "Library",
  },
  {
    id: 5,
    title: "Polish slides",
    date: todayKey,
    start: 17 * 60 + 10,
    end: 18 * 60,
    progress: 8,
    scheduled: false,
    poolX: 210,
    poolY: 34,
    colorValue: 92,
    color: getMorandiChoice(92).color,
    importance: getMorandiChoice(92).importance,
    location: "",
  },
];

export default function App() {
  const [nowMinutes, setNowMinutes] = useState(getNowMinutes());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [tasks, setTasks] = useState(initialTasks);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [redLineOffset, setRedLineOffset] = useState(320);

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskColorValue, setNewTaskColorValue] = useState(50);

  const timelineFrameRef = useRef(null);
  const timelineViewportRef = useRef(null);
  const taskBoardRef = useRef(null);
  const centerColumnRef = useRef(null);

  const autoUnlockRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMinutes(getNowMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    function updateCenterLine() {
      if (!timelineFrameRef.current) return;
      setRedLineOffset(timelineFrameRef.current.clientHeight / 2);
    }

    updateCenterLine();

    const observer = new ResizeObserver(() => updateCenterLine());
    if (timelineFrameRef.current) observer.observe(timelineFrameRef.current);
    window.addEventListener("resize", updateCenterLine);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateCenterLine);
    };
  }, []);

  const tasksForSelectedDate = useMemo(() => {
    return tasks
      .filter((task) => task.date === selectedDate)
      .sort((a, b) => a.start - b.start);
  }, [tasks, selectedDate]);

  const scheduledTasks = tasksForSelectedDate.filter((task) => task.scheduled);
  const poolTasks = tasksForSelectedDate.filter((task) => !task.scheduled);

  const currentTask = isToday(selectedDate)
    ? scheduledTasks.find(
        (task) => nowMinutes >= task.start && nowMinutes < task.end
      )
    : null;

  const nextTasks = isToday(selectedDate)
    ? scheduledTasks.filter((task) => task.start > nowMinutes).slice(0, 3)
    : scheduledTasks.slice(0, 3);

  const selectedTask =
    tasks.find((task) => task.id === selectedTaskId) || null;

  const visibleLineMinute = clamp(
    isToday(selectedDate) ? nowMinutes : 9 * 60,
    START_HOUR * 60,
    END_HOUR * 60
  );

  const hours = useMemo(() => {
    const arr = [];
    for (let h = START_HOUR; h <= END_HOUR; h++) arr.push(h * 60);
    return arr;
  }, []);

  const colorChoice = getMorandiChoice(newTaskColorValue);

  function scrollToLine(targetMinute) {
    if (!timelineViewportRef.current) return;

    const viewportHeight = timelineViewportRef.current.clientHeight;
    const rawScroll =
      (targetMinute - START_HOUR * 60) * PX_PER_MIN - viewportHeight / 2;
    const maxScroll = TIMELINE_HEIGHT - viewportHeight;
    const next = clamp(rawScroll, 0, Math.max(0, maxScroll));

    timelineViewportRef.current.scrollTop = next;
  }

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      scrollToLine(visibleLineMinute);
    });
    return () => cancelAnimationFrame(id);
  }, [visibleLineMinute, selectedDate]);

  useEffect(() => {
    return () => {
      if (autoUnlockRef.current) clearTimeout(autoUnlockRef.current);
    };
  }, []);

  function addTask() {
    const title = newTaskTitle.trim() || "New task";
    const choice = getMorandiChoice(newTaskColorValue);

    const newTask = {
      id: Date.now(),
      title,
      date: selectedDate,
      start: clamp(nowMinutes + 30, START_HOUR * 60, END_HOUR * 60 - 45),
      end: clamp(nowMinutes + 75, START_HOUR * 60 + 45, END_HOUR * 60),
      progress: 0,
      scheduled: false,
      poolX: 18,
      poolY: 18,
      colorValue: newTaskColorValue,
      color: choice.color,
      importance: choice.importance,
      location: "",
    };

    setTasks((prev) => [...prev, newTask]);
    setSelectedTaskId(newTask.id);
    setNewTaskTitle("");
  }

  function deleteSelectedTask() {
    if (!selectedTask) return;
    setTasks((prev) => prev.filter((task) => task.id !== selectedTask.id));
    setSelectedTaskId(null);
  }

  function updateSelectedTask(field, value) {
    if (!selectedTask) return;

    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== selectedTask.id) return task;

        if (field === "title") return { ...task, title: value };
        if (field === "date") return { ...task, date: value };
        if (field === "location") return { ...task, location: value };

        if (field === "start") {
          const nextStart = labelToMinute(value);
          return {
            ...task,
            start: nextStart,
            end: Math.max(task.end, nextStart + 15),
          };
        }

        if (field === "end") {
          const nextEnd = labelToMinute(value);
          return {
            ...task,
            end: Math.max(nextEnd, task.start + 15),
          };
        }

        if (field === "progress") {
          return { ...task, progress: clamp(Number(value), 0, 100) };
        }

        if (field === "colorValue") {
          const val = Number(value);
          const choice = getMorandiChoice(val);
          return {
            ...task,
            colorValue: val,
            color: choice.color,
            importance: choice.importance,
          };
        }

        return task;
      })
    );
  }

  function jumpToNow() {
    scrollToLine(clamp(getNowMinutes(), START_HOUR * 60, END_HOUR * 60));
  }

  function beginCardMove(e, task) {
    e.preventDefault();
    e.stopPropagation();

    const centerRect = centerColumnRef.current?.getBoundingClientRect();
    const cardRect = e.currentTarget.getBoundingClientRect();

    dragRef.current = {
      type: "move-card",
      taskId: task.id,
      offsetX: e.clientX - cardRect.left,
      offsetY: e.clientY - cardRect.top,
      ghostX: cardRect.left - (centerRect?.left || 0),
      ghostY: cardRect.top - (centerRect?.top || 0),
      width: cardRect.width,
      height: cardRect.height,
    };

    setSelectedTaskId(task.id);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function beginProgressAdjust(e, task) {
    e.preventDefault();
    e.stopPropagation();

    const rect = e.currentTarget.parentElement.getBoundingClientRect();

    dragRef.current = {
      type: "adjust-progress",
      taskId: task.id,
      rectLeft: rect.left,
      rectWidth: rect.width,
    };

    setSelectedTaskId(task.id);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function handlePointerMove(e) {
    if (!dragRef.current) return;

    if (dragRef.current.type === "adjust-progress") {
      const { taskId, rectLeft, rectWidth } = dragRef.current;
      const ratio = clamp((e.clientX - rectLeft) / rectWidth, 0, 1);
      const nextProgress = Math.round(ratio * 100);

      setTasks((prev) =>
        prev.map((task) =>
          task.id === taskId ? { ...task, progress: nextProgress } : task
        )
      );
      return;
    }

    if (dragRef.current.type === "move-card" && centerColumnRef.current) {
      const centerRect = centerColumnRef.current.getBoundingClientRect();
      dragRef.current.ghostX = e.clientX - centerRect.left - dragRef.current.offsetX;
      dragRef.current.ghostY = e.clientY - centerRect.top - dragRef.current.offsetY;
      setTasks((prev) => [...prev]);
    }
  }

  function handlePointerUp(e) {
    if (!dragRef.current) return;

    const info = dragRef.current;

    if (info.type === "move-card") {
      const task = tasks.find((t) => t.id === info.taskId);
      const timeRect = timelineFrameRef.current?.getBoundingClientRect();
      const boardRect = taskBoardRef.current?.getBoundingClientRect();

      if (
        task &&
        timeRect &&
        e.clientX >= timeRect.left &&
        e.clientX <= timeRect.right &&
        e.clientY >= timeRect.top &&
        e.clientY <= timeRect.bottom
      ) {
        const scrollTop = timelineViewportRef.current?.scrollTop || 0;
        const relativeY = e.clientY - timeRect.top + scrollTop;
        const snappedMinute =
          START_HOUR * 60 + Math.round(relativeY / PX_PER_MIN / 5) * 5;
        const duration = task.end - task.start;
        const nextStart = clamp(
          snappedMinute,
          START_HOUR * 60,
          END_HOUR * 60 - duration
        );

        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  scheduled: true,
                  start: nextStart,
                  end: nextStart + duration,
                }
              : t
          )
        );
      } else if (
        task &&
        boardRect &&
        e.clientX >= boardRect.left &&
        e.clientX <= boardRect.right &&
        e.clientY >= boardRect.top &&
        e.clientY <= boardRect.bottom
      ) {
        const poolX = clamp(
          e.clientX - boardRect.left - info.offsetX,
          12,
          boardRect.width - info.width - 12
        );
        const poolY = clamp(
          e.clientY - boardRect.top - info.offsetY,
          12,
          boardRect.height - info.height - 12
        );

        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  scheduled: false,
                  poolX,
                  poolY,
                }
              : t
          )
        );
      }
    }

    cleanupDrag();
  }

  function cleanupDrag() {
    dragRef.current = null;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
  }

  const dayProgress = isToday(selectedDate)
    ? Math.round(
        ((clamp(nowMinutes, START_HOUR * 60, END_HOUR * 60) -
          START_HOUR * 60) /
          TOTAL_MINUTES) *
          100
      )
    : null;

  const ghostTask =
    dragRef.current?.type === "move-card"
      ? tasks.find((t) => t.id === dragRef.current.taskId)
      : null;

  return (
    <div className="app-shell">
      <div className="layout smart-layout">
        <aside className="left-column">
          <div className="panel hero-panel compact-panel">
            <div className="small-label">
              {selectedDate} · {getWeekdayLabel(selectedDate)}
            </div>
            <div className="big-time">
              {isToday(selectedDate) ? minuteToLabel(nowMinutes) : "Other day"}
            </div>
            <div className="progress-text">
              {isToday(selectedDate)
                ? `You are at ${dayProgress}% of today`
                : "Viewing another date"}
            </div>
          </div>

          <div className="panel compact-panel">
            <div className="section-title">Date</div>
            <div className="date-row">
              <button className="mini-btn" onClick={() => setSelectedDate((d) => addDays(d, -1))}>
                Prev
              </button>
              <button className="mini-btn active" onClick={() => setSelectedDate(todayKey)}>
                Today
              </button>
              <button className="mini-btn" onClick={() => setSelectedDate((d) => addDays(d, 1))}>
                Next
              </button>
            </div>
          </div>

          <div className="panel compact-panel">
            <div className="section-title">Current line</div>
            {currentTask ? (
              <>
                <div className="task-title">{currentTask.title}</div>
                <div className="task-time">
                  {minuteToLabel(currentTask.start)} - {minuteToLabel(currentTask.end)}
                </div>
              </>
            ) : (
              <div className="empty-text">No active task at this moment</div>
            )}
          </div>

          <div className="panel compact-panel">
            <div className="section-title">Add task</div>
            <div className="edit-form">
              <label className="field">
                <span>Title</span>
                <input
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="New task title"
                />
              </label>

              <label className="field">
                <span>Morandi color / priority axis</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={newTaskColorValue}
                  onChange={(e) => setNewTaskColorValue(Number(e.target.value))}
                />
              </label>

              <div className="color-axis-meta">
                <div className="color-preview">
                  <span
                    className="color-dot"
                    style={{ background: colorChoice.color }}
                  />
                  <span>{colorChoice.name}</span>
                </div>
                <div className="color-priority">
                  {colorChoice.importance === 1
                    ? "Low priority"
                    : colorChoice.importance === 2
                    ? "Medium priority"
                    : "High priority"}
                </div>
              </div>

              <button className="btn primary full-btn" onClick={addTask}>
                Add task
              </button>

              <button className="btn full-btn" onClick={jumpToNow}>
                Back to now
              </button>
            </div>
          </div>
        </aside>

        <main className="center-column" ref={centerColumnRef}>
          <section className="time-module-card">
            <div className="module-header">
              <div>
                <div className="module-title">Time based module</div>
                <div className="module-subtitle">
                  Refined time scale and scheduled tasks
                </div>
              </div>
              <div className="module-note">Current line = real time</div>
            </div>

            <div className="time-module-frame" ref={timelineFrameRef}>
              <div className="current-line" style={{ top: redLineOffset }}>
                <div className="current-line-left" />
                <div className="current-line-main" />
                <div className="current-line-label">Now {minuteToLabel(nowMinutes)}</div>
              </div>

              <div ref={timelineViewportRef} className="time-module-viewport">
                <div
                  className="timeline-inner"
                  style={{ height: `${TIMELINE_HEIGHT}px` }}
                >
                  {hours.map((min) => {
                    const y = (min - START_HOUR * 60) * PX_PER_MIN;
                    return (
                      <div
                        key={min}
                        className="hour-row"
                        style={{ top: `${y}px` }}
                      >
                        <div className="hour-label">{minuteToLabel(min)}</div>
                        <div className="hour-line" />
                      </div>
                    );
                  })}

                  {Array.from({ length: TOTAL_MINUTES / 10 }).map((_, i) => {
                    const min = START_HOUR * 60 + i * 10;
                    const y = (min - START_HOUR * 60) * PX_PER_MIN;
                    const isHour = min % 60 === 0;
                    return (
                      <div
                        key={`detail-${min}`}
                        className={`detail-line ${isHour ? "hidden-detail" : ""}`}
                        style={{ top: `${y}px` }}
                      />
                    );
                  })}

                  <div className="task-layer">
                    {scheduledTasks.map((task) => {
                      const top = (task.start - START_HOUR * 60) * PX_PER_MIN;
                      const height = Math.max(
                        (task.end - task.start) * PX_PER_MIN,
                        44
                      );

                      return (
                        <div
                          key={task.id}
                          className={`task-card scheduled-card ${
                            selectedTaskId === task.id ? "selected-card" : ""
                          }`}
                          style={{
                            top: `${top}px`,
                            height: `${height}px`,
                            ...taskGradient(task),
                          }}
                          onClick={() => setSelectedTaskId(task.id)}
                        >
                          <div
                            className="task-card-body"
                            onPointerDown={(e) => beginCardMove(e, task)}
                          >
                            <div className="drag-mark">⋮⋮</div>
                            <div className="task-card-content">
                              <div className="task-card-title">{task.title}</div>
                              <div className="task-card-time">
                                {minuteToLabel(task.start)} - {minuteToLabel(task.end)}
                              </div>
                              <div className="task-card-meta">
                                {task.progress}% done
                              </div>
                            </div>
                          </div>

                          <div
                            className="progress-handle"
                            style={{ left: `${task.progress}%` }}
                            onPointerDown={(e) => beginProgressAdjust(e, task)}
                            title="Drag to adjust completion"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {ghostTask && dragRef.current ? (
            <div
              className="drag-ghost"
              style={{
                left: `${dragRef.current.ghostX}px`,
                top: `${dragRef.current.ghostY}px`,
                width: `${dragRef.current.width}px`,
                height: `${dragRef.current.height}px`,
                ...taskGradient(ghostTask),
              }}
            >
              <div className="task-card-body compact-card-body">
                <div className="drag-mark">⋮⋮</div>
                <div className="task-card-content">
                  <div className="task-card-title">{ghostTask.title}</div>
                  <div className="task-card-meta">{ghostTask.progress}% done</div>
                </div>
              </div>
            </div>
          ) : null}
        </main>

        <aside className="right-column">
          <section className="task-module-card">
            <div className="module-header">
              <div>
                <div className="module-title">Task based module</div>
                <div className="module-subtitle">
                  Free tasks without fixed time binding
                </div>
              </div>
            </div>

            <div className="task-board" ref={taskBoardRef}>
              {poolTasks.map((task) => (
                <div
                  key={task.id}
                  className={`task-card pool-card ${
                    selectedTaskId === task.id ? "selected-card" : ""
                  }`}
                  style={{
                    left: `${task.poolX}px`,
                    top: `${task.poolY}px`,
                    width: "188px",
                    height: "86px",
                    ...taskGradient(task),
                  }}
                  onClick={() => setSelectedTaskId(task.id)}
                >
                  <div
                    className="task-card-body compact-card-body"
                    onPointerDown={(e) => beginCardMove(e, task)}
                  >
                    <div className="drag-mark">⋮⋮</div>
                    <div className="task-card-content">
                      <div className="task-card-title">{task.title}</div>
                      <div className="task-card-meta">{task.progress}% done</div>
                    </div>
                  </div>

                  <div
                    className="progress-handle"
                    style={{ left: `${task.progress}%` }}
                    onPointerDown={(e) => beginProgressAdjust(e, task)}
                    title="Drag to adjust completion"
                  />
                </div>
              ))}

              {!poolTasks.length ? (
                <div className="task-board-empty">
                  No floating tasks for this date.
                </div>
              ) : null}
            </div>

            <div className="task-module-footer">
              <div className="footer-title">Completion</div>

              {selectedTask ? (
                <div className="progress-detail-panel">
                  <div className="progress-detail-title">{selectedTask.title}</div>
                  <div className="progress-detail-value">{selectedTask.progress}%</div>

                  <label className="field">
                    <span>Completion slider</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={selectedTask.progress}
                      onChange={(e) =>
                        updateSelectedTask("progress", e.target.value)
                      }
                    />
                  </label>

                  <div className="progress-ruler">
                    <span>0</span>
                    <span>25</span>
                    <span>50</span>
                    <span>75</span>
                    <span>100</span>
                  </div>
                </div>
              ) : (
                <div className="empty-text">
                  Select a task to inspect and adjust completion.
                </div>
              )}
            </div>
          </section>

          <section className="panel drawer-shell">
            <div className="section-title">Edit task</div>
            <div className={`edit-drawer ${selectedTask ? "drawer-open" : ""}`}>
              {selectedTask ? (
                <div className="edit-form">
                  <label className="field">
                    <span>Title</span>
                    <input
                      value={selectedTask.title}
                      onChange={(e) => updateSelectedTask("title", e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>Date</span>
                    <input
                      type="date"
                      value={selectedTask.date}
                      onChange={(e) => updateSelectedTask("date", e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>Location</span>
                    <input
                      value={selectedTask.location || ""}
                      onChange={(e) => updateSelectedTask("location", e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>Start</span>
                    <input
                      type="time"
                      value={minuteToLabel(selectedTask.start)}
                      onChange={(e) => updateSelectedTask("start", e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>End</span>
                    <input
                      type="time"
                      value={minuteToLabel(selectedTask.end)}
                      onChange={(e) => updateSelectedTask("end", e.target.value)}
                    />
                  </label>

                  <label className="field">
                    <span>Color / priority axis</span>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={selectedTask.colorValue}
                      onChange={(e) =>
                        updateSelectedTask("colorValue", e.target.value)
                      }
                    />
                  </label>

                  <div className="button-row">
                    <button className="btn danger full-btn" onClick={deleteSelectedTask}>
                      Delete task
                    </button>
                  </div>
                </div>
              ) : (
                <div className="empty-text">Click a task to open the editor.</div>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}