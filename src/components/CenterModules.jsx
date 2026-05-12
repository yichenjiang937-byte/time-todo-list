import { minuteToLabel, taskStyle, isColorDark } from "../utils";
import { START_HOUR, END_HOUR, TIMELINE_START_HOUR, TIMELINE_END_HOUR, PX_PER_MIN, TIMELINE_HEIGHT, TOTAL_MINUTES } from "../constants";

const hours = [];
for (let h = TIMELINE_START_HOUR; h <= TIMELINE_END_HOUR; h += 1) {
  hours.push(h * 60);
}

export default function CenterModules({
  timelineFrameRef,
  timelineViewportRef,
  taskBoardRef,
  redLineOffset,
  nowMinutes,
  currentTask,
  scheduledTasks,
  poolTasks,
  overlapLayout,
  selectedTaskId,
  setSelectedTaskId,
  selectedTask,
  beginMoveCard,
  beginResize,
  beginProgressAdjust,
  dragProgress,
  dayProgress,
  draggingTaskId,
}) {
  return (
    <div className="main-grid">
      <section className="time-module-card">
        <div className="module-header">
          <div>
            <div className="module-title">Time based module</div>
            <div className="module-subtitle">
              Scheduled tasks on the daily timeline
            </div>
          </div>
          <div className="module-note">Current line = real time</div>
        </div>

        <div className="time-module-frame" ref={timelineFrameRef}>
          <div className="now-indicator" style={{ top: redLineOffset }}>
            <div className="now-track" />
            <div
              className="now-marker"
              style={{ left: `${dayProgress ?? 100}%` }}
            >
              <span className="now-time">{minuteToLabel(nowMinutes)}</span>
            </div>
          </div>

          <div ref={timelineViewportRef} className="time-module-viewport">
            <div
              className="timeline-inner"
              style={{ height: `${TIMELINE_HEIGHT}px` }}
            >
              {hours.map((min) => {
                const y = (min - TIMELINE_START_HOUR * 60) * PX_PER_MIN;
                const h = min / 60;
                const isTaskHour = h >= START_HOUR && h <= END_HOUR;
                const isLast = h === TIMELINE_END_HOUR;
                const showLabel = isTaskHour || isLast;
                return (
                  <div key={min} className={`hour-row${!showLabel ? " hour-row-padding" : ""}`} style={{ top: `${y}px` }}>
                    {isTaskHour && <div className="hour-label">{minuteToLabel(min)}</div>}
                    {isLast && <div className="hour-label hour-label-anchor">7:00</div>}
                    <div className="hour-line" />
                  </div>
                );
              })}

              {Array.from({ length: TOTAL_MINUTES / 10 }).map((_, i) => {
                const min = START_HOUR * 60 + i * 10;
                const y = (min - TIMELINE_START_HOUR * 60) * PX_PER_MIN;
                if (min % 60 === 0) return null;
                return (
                  <div
                    key={min}
                    className="detail-line"
                    style={{ top: `${y}px` }}
                  />
                );
              })}

              <div className="task-layer">
                {scheduledTasks.map((task) => {
                  const top = (task.start - TIMELINE_START_HOUR * 60) * PX_PER_MIN;
                  const height = Math.max(
                    (task.end - task.start) * PX_PER_MIN,
                    48
                  );
                  const ol = overlapLayout.get(task.id) || {
                    column: 0,
                    totalColumns: 1,
                  };
                  const gapPct = 1.2;
                  const colWidth =
                    (100 - (ol.totalColumns - 1) * gapPct) / ol.totalColumns;
                  const leftPct = ol.column * (colWidth + gapPct);
                  const isDragging = dragProgress?.taskId === task.id;
                  const displayTask = isDragging
                    ? { ...task, progress: dragProgress.value }
                    : task;

                  return (
                    <div
                      key={task.id}
                      className={`task-card scheduled-card ${isColorDark(task.color) ? "card-dark" : ""} ${selectedTaskId === task.id ? "selected-card" : ""} ${draggingTaskId === task.id ? "is-dragging" : ""} ${currentTask?.id === task.id ? "current-task-card" : ""}`}
                      style={{
                        top: `${top}px`,
                        height: `${height}px`,
                        left: `${leftPct}%`,
                        width: `${colWidth}%`,
                        ...taskStyle(displayTask),
                      }}
                      onClick={() => setSelectedTaskId(task.id)}
                    >
                      <div
                        className="resize-handle top"
                        onPointerDown={(e) => beginResize(e, task, "top")}
                      />
                      <div
                        className="task-card-body"
                        onPointerDown={(e) => beginMoveCard(e, task)}
                      >
                        <div className="drag-mark">⋮⋮</div>
                        <div className="task-card-content">
                          <div className="task-card-title">{task.title}</div>
                          <div className="task-card-time">
                            {minuteToLabel(task.start)} -{" "}
                            {minuteToLabel(task.end)}
                          </div>
                          <div className="task-card-meta">
                            {task.type} · {displayTask.progress}% done
                          </div>
                        </div>
                      </div>
                      <div
                        className="progress-zone"
                        style={{ left: `${displayTask.progress}%` }}
                        onPointerDown={(e) => beginProgressAdjust(e, task)}
                      >
                        <div className="progress-divider" />
                      </div>
                      <div
                        className="resize-handle bottom"
                        onPointerDown={(e) => beginResize(e, task, "bottom")}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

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
          {poolTasks.length ? (
            poolTasks.map((task) => {
              const isDragging = dragProgress?.taskId === task.id;
              const displayTask = isDragging
                ? { ...task, progress: dragProgress.value }
                : task;
              return (
                <div
                  key={task.id}
                  className={`task-card pool-card ${isColorDark(task.color) ? "card-dark" : ""} ${selectedTaskId === task.id ? "selected-card" : ""} ${draggingTaskId === task.id ? "is-dragging" : ""}`}
                  style={{
                    left: "18px",
                    top: `${task.poolY}px`,
                    width: "calc(100% - 36px)",
                    height: "92px",
                    ...taskStyle(displayTask),
                  }}
                  onClick={() => setSelectedTaskId(task.id)}
                >
                  <div
                    className="task-card-body compact-card-body"
                    onPointerDown={(e) => beginMoveCard(e, task)}
                  >
                    <div className="drag-mark">⋮⋮</div>
                    <div className="task-card-content">
                      <div className="task-card-title">{task.title}</div>
                      <div className="task-card-meta">
                        {task.type} · {displayTask.progress}% done
                      </div>
                    </div>
                  </div>
                  <div
                    className="progress-zone"
                    style={{ left: `${displayTask.progress}%` }}
                    onPointerDown={(e) => beginProgressAdjust(e, task)}
                  >
                    <div className="progress-divider" />
                  </div>
                </div>
              );
            })
          ) : (
            <div className="task-board-empty">
              <span className="task-board-empty-icon">+</span>
              <span className="task-board-empty-text">
                An empty canvas. Drag tasks from the timeline or create new ones.
              </span>
            </div>
          )}
        </div>

        <div className="task-module-footer">
          <div className="footer-title">Task Space</div>
          {poolTasks.length ? (
            <div className="pool-summary">
              <span className="pool-count">{poolTasks.length}</span>
              <span className="pool-label">
                {poolTasks.length === 1 ? "floating task" : "floating tasks"}
              </span>
            </div>
          ) : (
            <span className="empty-text" style={{ fontSize: 10 }}>
              Free tasks live here — drag from the timeline or create below.
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
