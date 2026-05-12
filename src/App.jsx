import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import {
  START_HOUR,
  END_HOUR,
  TIMELINE_START_HOUR,
  TIMELINE_END_HOUR,
  PX_PER_MIN,
  TIMELINE_HEIGHT,
  TOTAL_MINUTES,
  TASK_TYPES,
} from "./constants";
import {
  clamp,
  minuteToLabel,
  formatDateKey,
  addDays,
  isToday,
  getNowMinutes,
  getMorandiChoice,
  taskStyle,
  analyzeLoad,
  computeOverlapLayout,
  inferImportance,
  importanceToColorValue,
} from "./utils";
import { parseWithLLM } from "./llm";
import { todayKey, initialTasks } from "./data";
import LeftColumn from "./components/LeftColumn";
import CenterModules from "./components/CenterModules";
import RightColumn from "./components/RightColumn";

function normalizePoolOrder(tasks, date) {
  const poolTasks = tasks.filter((t) => !t.scheduled && t.date === date);
  const otherTasks = tasks.filter((t) => t.scheduled || t.date !== date);

  if (poolTasks.length <= 1) return tasks;

  poolTasks.sort((a, b) => a.poolY - b.poolY);

  const spacing = 102;
  const startY = 18;
  const normalized = poolTasks.map((t, i) => ({
    ...t,
    poolX: 18,
    poolY: startY + i * spacing,
  }));

  return [...otherTasks, ...normalized];
}

export default function App() {
  const [nowMinutes, setNowMinutes] = useState(getNowMinutes());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [tasks, setTasks] = useState(() => {
    try {
      const saved = localStorage.getItem("tf_tasks");
      return saved ? JSON.parse(saved) : initialTasks;
    } catch {
      return initialTasks;
    }
  });
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [redLineOffset, setRedLineOffset] = useState(300);
  const [scrollVersion, setScrollVersion] = useState(0);

  const [editorDraft, setEditorDraft] = useState({
    title: "",
    type: "flexible",
    colorValue: 50,
  });

  const [aiInput, setAiInput] = useState("");
  const [aiTags, setAiTags] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [apiKey, setApiKey] = useState(
    () => localStorage.getItem("tf_api_key") || ""
  );
  const [dragProgress, setDragProgress] = useState(null);
  const [ghostPos, setGhostPos] = useState(null);
  const ghostRef = useRef(null);
  const resizeRef = useRef(null);

  const timelineFrameRef = useRef(null);
  const timelineViewportRef = useRef(null);
  const taskBoardRef = useRef(null);
  const centerRef = useRef(null);
  const dragRef = useRef(null);
  const leftColumnRef = useRef(null);
  const lastSyncedTaskIdRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMinutes(getNowMinutes()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    localStorage.setItem("tf_tasks", JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    if (ghostPos && ghostRef.current && dragRef.current?.mode === "move") {
      ghostRef.current.style.left = `${dragRef.current.ghostX}px`;
      ghostRef.current.style.top = `${dragRef.current.ghostY}px`;
    }
  }, [ghostPos]);

  useEffect(() => {
    function updateCenterLine() {
      if (!timelineFrameRef.current) return;
      const frameHeight = timelineFrameRef.current.clientHeight;
      const baseCenter = frameHeight / 2;

      if (isToday(selectedDate) && nowMinutes >= 23 * 60 && nowMinutes <= 24 * 60) {
        const progress = (nowMinutes - 23 * 60) / 60;
        const maxDrift = 60 * PX_PER_MIN;
        setRedLineOffset(baseCenter + progress * maxDrift);
      } else {
        setRedLineOffset(baseCenter);
      }
    }
    updateCenterLine();
    const observer = new ResizeObserver(updateCenterLine);
    if (timelineFrameRef.current) observer.observe(timelineFrameRef.current);
    window.addEventListener("resize", updateCenterLine);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateCenterLine);
    };
  }, [nowMinutes, selectedDate]);

  const tasksForSelectedDate = useMemo(() => {
    const filtered = tasks.filter((task) => task.date === selectedDate);
    console.warn("[filter] tasks total:", tasks.length, "selectedDate:", selectedDate, "filtered:", filtered.length, "dates in tasks:", [...new Set(tasks.map(t => t.date))]);
    return filtered.sort((a, b) => a.start - b.start);
  }, [tasks, selectedDate]);

  const scheduledTasks = tasksForSelectedDate.filter((task) => task.scheduled);
  const poolTasks = tasksForSelectedDate.filter((task) => !task.scheduled);
  const overlapLayout = useMemo(
    () => computeOverlapLayout(scheduledTasks),
    [scheduledTasks]
  );
  const selectedTask =
    tasks.find((task) => task.id === selectedTaskId) || null;
  const loadResult = useMemo(
    () => analyzeLoad(tasksForSelectedDate),
    [tasksForSelectedDate]
  );

  useEffect(() => {
    if (selectedTask?.id !== lastSyncedTaskIdRef.current) {
      lastSyncedTaskIdRef.current = selectedTask?.id ?? null;
      if (selectedTask) {
        setEditorDraft({
          title: selectedTask.title,
          type: selectedTask.type,
          colorValue: selectedTask.colorValue,
        });
      } else {
        setEditorDraft({
          title: "",
          type: "flexible",
          colorValue: 50,
        });
      }
    }
  }, [selectedTask]);

  function applyEditorChange(partial) {
    if (!selectedTask) return;
    const updated = { ...selectedTask, ...partial };
    if (partial.colorValue != null) {
      const choice = getMorandiChoice(partial.colorValue);
      updated.color = choice.color;
      updated.importance = choice.importance;
    } else if (partial.title != null || partial.type != null) {
      const choice = getMorandiChoice(selectedTask.colorValue);
      updated.color = choice.color;
      updated.importance = choice.importance;
    }
    setTasks((prev) =>
      prev.map((t) => (t.id === selectedTask.id ? updated : t))
    );
  }

  const visibleLineMinute = clamp(
    isToday(selectedDate) ? nowMinutes : 9 * 60,
    START_HOUR * 60,
    END_HOUR * 60
  );

  useEffect(() => {
    if (!timelineViewportRef.current) return;
    const viewportHeight = timelineViewportRef.current.clientHeight;
    const rawScroll =
      (visibleLineMinute - TIMELINE_START_HOUR * 60) * PX_PER_MIN - viewportHeight / 2;
    const maxScroll = TIMELINE_HEIGHT - viewportHeight;
    timelineViewportRef.current.scrollTop = clamp(
      rawScroll,
      0,
      Math.max(0, maxScroll)
    );
  }, [visibleLineMinute, selectedDate, scrollVersion]);

  const currentTask = isToday(selectedDate)
    ? scheduledTasks.find(
        (task) => nowMinutes >= task.start && nowMinutes < task.end
      )
    : null;

  const nextTasks = isToday(selectedDate)
    ? scheduledTasks.filter((task) => task.start > nowMinutes).slice(0, 3)
    : scheduledTasks.slice(0, 3);

  const editorColorChoice = getMorandiChoice(editorDraft.colorValue);

  function createTaskFromEditor() {
    const choice = getMorandiChoice(editorDraft.colorValue);
    const existingPools = tasks.filter(
      (t) => !t.scheduled && t.date === selectedDate
    );
    const nextPoolY =
      existingPools.length > 0
        ? Math.max(...existingPools.map((t) => t.poolY)) + 102
        : 18;
    const newTask = {
      id: Date.now(),
      title: editorDraft.title.trim() || "New task",
      date: selectedDate,
      start: clamp(nowMinutes + 30, START_HOUR * 60, END_HOUR * 60 - 45),
      end: clamp(nowMinutes + 75, START_HOUR * 60 + 45, END_HOUR * 60),
      progress: 0,
      scheduled: false,
      poolX: 18,
      poolY: nextPoolY,
      colorValue: editorDraft.colorValue,
      color: choice.color,
      importance: choice.importance,
      type: editorDraft.type,
      location: "",
      columnPriority: 0,
    };
    setTasks((prev) => [...prev, newTask]);
    setSelectedTaskId(newTask.id);
  }

  function deleteSelectedTask() {
    if (!selectedTask) return;
    setTasks((prev) => prev.filter((task) => task.id !== selectedTask.id));
    setSelectedTaskId(null);
  }

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!selectedTask) return;
      e.preventDefault();
      deleteSelectedTask();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedTask]);

  function jumpToNow() {
    setNowMinutes(getNowMinutes());
    setSelectedDate(todayKey);
    setScrollVersion((v) => v + 1);
  }

  function beginMoveCard(e, task) {
    e.preventDefault();
    e.stopPropagation();

    const rootRect = centerRef.current?.getBoundingClientRect();
    const cardElement = e.currentTarget.closest(".task-card");
    if (!rootRect || !cardElement) return;
    const cardRect = cardElement.getBoundingClientRect();

    const initialX = cardRect.left - rootRect.left;
    const initialY = cardRect.top - rootRect.top;

    dragRef.current = {
      mode: "move",
      taskId: task.id,
      offsetX: e.clientX - cardRect.left,
      offsetY: e.clientY - cardRect.top,
      ghostX: initialX,
      ghostY: initialY,
      width: cardRect.width,
      height: cardRect.height,
      originScheduled: task.scheduled,
      originStart: task.start,
      originEnd: task.end,
      originPoolX: task.poolX,
      originPoolY: task.poolY,
    };

    setGhostPos({ x: initialX, y: initialY });
    setSelectedTaskId(task.id);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function beginResize(e, task, edge) {
    e.preventDefault();
    e.stopPropagation();

    const cardEl = e.currentTarget.closest(".task-card");
    if (!cardEl) return;

    resizeRef.current = cardEl;

    dragRef.current = {
      mode: edge === "top" ? "resize-start" : "resize-end",
      taskId: task.id,
      startY: e.clientY,
      originalStart: task.start,
      originalEnd: task.end,
    };

    setSelectedTaskId(task.id);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function beginProgressAdjust(e, task) {
    e.preventDefault();
    e.stopPropagation();

    const cardEl = e.currentTarget.closest(".task-card");
    const cardRect = cardEl?.getBoundingClientRect();

    const initialProgress = task.progress ?? 0;

    dragRef.current = {
      mode: "progress",
      taskId: task.id,
      cardLeft: cardRect?.left ?? 0,
      cardWidth: cardRect?.width ?? 1,
      lastProgress: initialProgress,
    };

    setDragProgress({ taskId: task.id, value: initialProgress });
    setSelectedTaskId(task.id);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  }

  function handlePointerMove(e) {
    if (!dragRef.current) return;
    const info = dragRef.current;

    if (info.mode === "progress") {
      const relativeX = e.clientX - info.cardLeft;
      const rawProgress = (relativeX / info.cardWidth) * 100;
      const newProgress = Math.round(rawProgress / 5) * 5;
      const clamped = clamp(newProgress, 0, 100);

      info.lastProgress = clamped;
      setDragProgress({ taskId: info.taskId, value: clamped });
      return;
    }

    if (info.mode === "resize-start" || info.mode === "resize-end") {
      const dy = e.clientY - info.startY;
      // 1-minute precision during drag for smooth movement
      const deltaMinutes = Math.round(dy / PX_PER_MIN);

      let previewStart, previewEnd;

      if (info.mode === "resize-start") {
        previewStart = clamp(
          info.originalStart + deltaMinutes,
          START_HOUR * 60,
          info.originalEnd - 15
        );
        previewEnd = info.originalEnd;
      } else {
        previewStart = info.originalStart;
        previewEnd = clamp(
          info.originalEnd + deltaMinutes,
          info.originalStart + 15,
          END_HOUR * 60
        );
      }

      info._previewStart = previewStart;
      info._previewEnd = previewEnd;

      // Direct DOM for 60fps updates — suppress CSS transitions
      const cardEl = resizeRef.current;
      if (cardEl) {
        const top = (previewStart - TIMELINE_START_HOUR * 60) * PX_PER_MIN;
        const height = Math.max((previewEnd - previewStart) * PX_PER_MIN, 48);
        cardEl.style.transition = "none";
        cardEl.style.top = `${top}px`;
        cardEl.style.height = `${height}px`;
      }
      return;
    }

    if (info.mode === "move" && centerRef.current) {
      const rootRect = centerRef.current.getBoundingClientRect();
      const x = e.clientX - rootRect.left - info.offsetX;
      const y = e.clientY - rootRect.top - info.offsetY;
      dragRef.current.ghostX = x;
      dragRef.current.ghostY = y;

      // Direct DOM for 60fps ghost movement
      if (ghostRef.current) {
        ghostRef.current.style.left = `${x}px`;
        ghostRef.current.style.top = `${y}px`;
      }
    }
  }

  function handlePointerUp(e) {
    if (!dragRef.current) return;
    const info = dragRef.current;

    if (info.mode === "progress") {
      const finalProgress = info.lastProgress;
      setDragProgress(null);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === info.taskId ? { ...t, progress: finalProgress } : t
        )
      );
    }

    if (info.mode === "resize-start" || info.mode === "resize-end") {
      if (info._previewStart != null && info._previewEnd != null) {
        // Snap to 5-minute grid on release
        const snappedStart = Math.round(info._previewStart / 5) * 5;
        const snappedEnd = Math.round(info._previewEnd / 5) * 5;

        const finalStart = clamp(snappedStart, START_HOUR * 60, info.originalEnd - 15);
        const finalEnd = clamp(
          info.mode === "resize-start"
            ? info.originalEnd
            : snappedEnd,
          (info.mode === "resize-start" ? finalStart : info.originalStart) + 15,
          END_HOUR * 60
        );

        // Set inline styles to final values so the card stays in place,
        // then re-enable CSS transitions for React to take over
        if (resizeRef.current) {
          const finalTop = (finalStart - TIMELINE_START_HOUR * 60) * PX_PER_MIN;
          const finalHeight = Math.max((finalEnd - finalStart) * PX_PER_MIN, 48);
          resizeRef.current.style.transition = "";
          resizeRef.current.style.top = `${finalTop}px`;
          resizeRef.current.style.height = `${finalHeight}px`;
          resizeRef.current = null;
        }

        setTasks((prev) =>
          prev.map((t) =>
            t.id === info.taskId
              ? { ...t, start: finalStart, end: finalEnd }
              : t
          )
        );
      }
    }

    if (info.mode === "move") {
      const task = tasks.find((t) => t.id === info.taskId);
      if (!task) {
        setGhostPos(null);
        dragRef.current = null;
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        return;
      }

      // Ghost top-left in viewport (from live pointer + grab offset)
      const ghostTopX = e.clientX - info.offsetX;
      const ghostTopY = e.clientY - info.offsetY;
      // Ghost center X for column detection
      const ghostCenterX = ghostTopX + info.width / 2;

      // Use native hit-testing: ghost has pointer-events:none,
      // so e.target is the element UNDER the ghost
      const overTimelineCard = e.target.closest(".time-module-card");
      const overBoardCard = e.target.closest(".task-module-card");

      let zone = null;
      if (overTimelineCard && !overBoardCard) {
        zone = "timeline";
      } else if (overBoardCard && !overTimelineCard) {
        zone = "board";
      } else {
        // Ambiguous (gap between cards, or overlapping) —
        // fall back to nearest-card by pointer coordinates
        const timeCardRect = overTimelineCard
          ? overTimelineCard.getBoundingClientRect()
          : timelineFrameRef.current
              ?.closest(".time-module-card")
              ?.getBoundingClientRect();
        const taskCardRect = overBoardCard
          ? overBoardCard.getBoundingClientRect()
          : taskBoardRef.current
              ?.closest(".task-module-card")
              ?.getBoundingClientRect();

        const distToRect = (px, py, r) => {
          const cx = Math.max(r.left, Math.min(px, r.right));
          const cy = Math.max(r.top, Math.min(py, r.bottom));
          return Math.hypot(px - cx, py - cy);
        };

        const dTimeline = timeCardRect
          ? distToRect(e.clientX, e.clientY, timeCardRect)
          : Infinity;
        const dBoard = taskCardRect
          ? distToRect(e.clientX, e.clientY, taskCardRect)
          : Infinity;
        zone = dTimeline <= dBoard ? "timeline" : "board";
      }

      const timeRect = timelineFrameRef.current?.getBoundingClientRect();
      const boardRect = taskBoardRef.current?.getBoundingClientRect();

      if (zone === "timeline" && timeRect) {
        const scrollTop = timelineViewportRef.current?.scrollTop || 0;
        const relativeY = ghostTopY - timeRect.top + scrollTop;
        const snappedMinute =
          START_HOUR * 60 + Math.round(relativeY / PX_PER_MIN / 5) * 5;
        const duration =
          task.scheduled
            ? task.end - task.start
            : Math.max(task.end - task.start, 45);
        const nextStart = clamp(
          snappedMinute,
          START_HOUR * 60,
          END_HOUR * 60 - duration
        );
        const nextEnd = nextStart + duration;

        // Detect column from ghost horizontal position within the task layer
        const taskLayerLeft = timeRect.left + 86;
        const taskLayerRight = timeRect.right - 20;
        const taskLayerWidth = taskLayerRight - taskLayerLeft;
        const ghostPctInLayer =
          taskLayerWidth > 0
            ? ((ghostCenterX - taskLayerLeft) / taskLayerWidth) * 100
            : 0;

        setTasks((prev) => {
          const scheduledOnDate = prev.filter(
            (t) => t.date === selectedDate && t.scheduled
          );

          // Build the overlap group for the new time range
          const group = scheduledOnDate.filter(
            (t) =>
              t.id !== task.id &&
              t.start < nextEnd &&
              t.end > nextStart
          );

          // Assign visual positions and sort left-to-right
          const withPositions = [];
          for (const t of group) {
            const ol = overlapLayout.get(t.id) || {
              column: 0,
              totalColumns: 1,
            };
            const colW =
              (100 - (ol.totalColumns - 1) * 1.2) / ol.totalColumns;
            const center = ol.column * (colW + 1.2) + colW / 2;
            withPositions.push({ id: t.id, visualX: center });
          }
          withPositions.push({ id: task.id, visualX: ghostPctInLayer });
          withPositions.sort((a, b) => a.visualX - b.visualX);

          const priorityMap = {};
          withPositions.forEach((item, index) => {
            priorityMap[item.id] = index;
          });

          return prev.map((t) => {
            if (t.id === task.id) {
              return {
                ...t,
                scheduled: true,
                start: nextStart,
                end: nextEnd,
                columnPriority: priorityMap[task.id] ?? 0,
              };
            }
            if (priorityMap[t.id] != null) {
              return { ...t, columnPriority: priorityMap[t.id] };
            }
            return t;
          });
        });
      } else if (zone === "board" && boardRect) {
        const boardTop = boardRect.top;
        const rawPoolY = ghostTopY - boardTop;

        setTasks((prev) => {
          const withUpdated = prev.map((t) =>
            t.id === task.id
              ? { ...t, scheduled: false, poolX: 18, poolY: rawPoolY }
              : t
          );
          return normalizePoolOrder(withUpdated, selectedDate);
        });
      } else {
        // fallback: keep card in its origin if no zone matched
        if (!info.originScheduled) {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === task.id
                ? { ...t, scheduled: false, poolX: info.originPoolX, poolY: info.originPoolY }
                : t
            )
          );
        }
      }

      setGhostPos(null);
    }

    dragRef.current = null;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
  }

  async function handleAiGenerate() {
    setAiError(null);
    setAiLoading(true);
    try {
      const tags = await parseWithLLM(aiInput, selectedDate);
      setAiTags(tags);
    } catch (err) {
      setAiError(err.message || "AI generation failed");
    } finally {
      setAiLoading(false);
    }
  }

  function toggleTag(tagId) {
    setAiTags((prev) =>
      prev.map((tag) =>
        tag.id === tagId ? { ...tag, selected: !tag.selected } : tag
      )
    );
  }

  function mergeSelectedTags() {
    const selected = aiTags.filter((tag) => tag.selected);
    if (selected.length < 2) return;

    const merged = {
      id: `merged-${Date.now()}`,
      text: selected.map((tag) => tag.text).join(" · "),
      selected: true,
      date: selected[0].date,
      start: selected[0].start,
      end: selected[0].end,
      type: selected[0].type || "flexible",
    };

    setAiTags((prev) => [...prev.filter((tag) => !tag.selected), merged]);
  }

  function transferSelectedTags() {
    const selected = aiTags.filter((tag) => tag.selected);
    if (!selected.length) {
      setAiError("No tags selected. Click tags to select them first.");
      return;
    }

    console.warn("[transfer] selected tags:", selected.map(t => ({ text: t.text, date: t.date, start: t.start, end: t.end, type: t.type, selected: t.selected })));
    console.warn("[transfer] selectedDate:", selectedDate);

    const created = selected.map((tag, index) => {
      const hasTime = tag.start != null && tag.end != null;
      const importance = inferImportance(tag.type, tag.start, tag.end);
      const cv = importanceToColorValue(importance, tag.text);
      const choice = getMorandiChoice(cv);
      return {
        id: Date.now() + Math.random(),
        title: tag.text,
        date: tag.date,
        start: hasTime ? tag.start : 9 * 60,
        end: hasTime ? tag.end : 10 * 60,
        progress: 0,
        scheduled: hasTime,
        poolX: 18,
        poolY: 18 + index * 102,
        colorValue: cv,
        color: choice.color,
        importance: choice.importance,
        type: tag.type || (hasTime ? "meeting" : "flexible"),
        location: "",
        columnPriority: 0,
      };
    });

    console.warn("[transfer] created tasks:", created.map(t => ({ title: t.title, date: t.date, scheduled: t.scheduled, poolY: t.poolY })));

    setTasks((prev) => {
      const merged = [...prev, ...created];
      const result = normalizePoolOrder(merged, selectedDate);
      console.warn("[transfer] prev tasks:", prev.length, "merged:", merged.length, "result:", result.length);
      console.warn("[transfer] pool tasks in result:", result.filter(t => !t.scheduled && t.date === selectedDate).length);
      return result;
    });
    setAiTags((prev) => prev.filter((tag) => !tag.selected));
    setSelectedTaskId(created[0]?.id ?? null);
    console.log("[transfer] first created task id:", created[0]?.id);
  }

  const dayProgress = isToday(selectedDate)
    ? Math.round(
        ((clamp(nowMinutes, START_HOUR * 60, END_HOUR * 60) -
          START_HOUR * 60) /
          TOTAL_MINUTES) *
          100
      )
    : null;

  const draggingTaskId =
    dragRef.current?.mode === "move"
      ? dragRef.current.taskId
      : null;

  const ghostTask =
    draggingTaskId != null
      ? tasks.find((t) => t.id === draggingTaskId)
      : null;

  return (
    <div className="app-shell">
      <div className="layout smart-layout">
        <LeftColumn
          ref={leftColumnRef}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          nowMinutes={nowMinutes}
          dayProgress={dayProgress}
          loadResult={loadResult}
          currentTask={currentTask}
          selectedTask={selectedTask}
          editorDraft={editorDraft}
          setEditorDraft={setEditorDraft}
          editorColorChoice={editorColorChoice}
          createTaskFromEditor={createTaskFromEditor}
          applyEditorChange={applyEditorChange}
          deleteSelectedTask={deleteSelectedTask}
          jumpToNow={jumpToNow}
        />

        <main className="main-center" ref={centerRef}>
          <CenterModules
            timelineFrameRef={timelineFrameRef}
            timelineViewportRef={timelineViewportRef}
            taskBoardRef={taskBoardRef}
            redLineOffset={redLineOffset}
            nowMinutes={nowMinutes}
            currentTask={currentTask}
            scheduledTasks={scheduledTasks}
            poolTasks={poolTasks}
            overlapLayout={overlapLayout}
            selectedTaskId={selectedTaskId}
            setSelectedTaskId={setSelectedTaskId}
            selectedTask={selectedTask}
            beginMoveCard={beginMoveCard}
            beginResize={beginResize}
            beginProgressAdjust={beginProgressAdjust}
            dragProgress={dragProgress}
            dayProgress={dayProgress}
            draggingTaskId={draggingTaskId}
          />

          {ghostTask && ghostPos ? (
            <div
              className="drag-ghost"
              ref={ghostRef}
              style={{
                width: `${dragRef.current?.width ?? 200}px`,
                height: `${dragRef.current?.height ?? 92}px`,
                ...taskStyle(ghostTask),
              }}
            >
              <div className="task-card-body compact-card-body">
                <div className="drag-mark">⋮⋮</div>
                <div className="task-card-content">
                  <div className="task-card-title">{ghostTask.title}</div>
                  <div className="task-card-meta">
                    {ghostTask.progress}% done
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </main>

        <RightColumn
          aiInput={aiInput}
          setAiInput={setAiInput}
          aiTags={aiTags}
          aiLoading={aiLoading}
          aiError={aiError}
          apiKey={apiKey}
          setApiKey={setApiKey}
          handleAiGenerate={handleAiGenerate}
          toggleTag={toggleTag}
          mergeSelectedTags={mergeSelectedTags}
          transferSelectedTags={transferSelectedTags}
          scheduledTasks={scheduledTasks}
          poolTasks={poolTasks}
          loadResult={loadResult}
          nowMinutes={nowMinutes}
          selectedDate={selectedDate}
          currentTask={currentTask}
        />
      </div>

    </div>
  );

}