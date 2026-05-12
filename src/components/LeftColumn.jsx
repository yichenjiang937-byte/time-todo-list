import { forwardRef } from "react";
import {
  getWeekdayLabel,
  isToday,
  minuteToLabel,
} from "../utils";
import { TASK_TYPES } from "../constants";
import MonthCalendar from "./MonthCalendar";

const LeftColumn = forwardRef(function LeftColumn(
  {
    selectedDate,
    setSelectedDate,
    nowMinutes,
    dayProgress,
    loadResult,
    currentTask,
    selectedTask,
    editorDraft,
    setEditorDraft,
    editorColorChoice,
    createTaskFromEditor,
    applyEditorChange,
    deleteSelectedTask,
    jumpToNow,
  },
  ref
) {
  return (
    <aside className="left-column" ref={ref}>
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

      <MonthCalendar
        selectedDate={selectedDate}
        setSelectedDate={setSelectedDate}
      />

      <div className="panel compact-panel">
        <div className="section-title">Capacity check</div>
        <div className="capacity-row">
          <span
            className={`capacity-pill ${loadResult.status.toLowerCase().replace(/\s+/g, "-")}`}
          >
            {loadResult.status}
          </span>
          <span className="capacity-score">{loadResult.score}</span>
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

      <div className="panel compact-panel editor-panel">
        <div className="section-title">Task editor</div>
        <div className="edit-form compact-form">
          <label className="field">
            <span>Title</span>
            <input
              value={editorDraft.title}
              onChange={(e) => {
                const title = e.target.value;
                setEditorDraft((prev) => ({ ...prev, title }));
                if (applyEditorChange) applyEditorChange({ title });
              }}
              placeholder="Task title"
            />
          </label>

          <label className="field">
            <span>Type</span>
            <select
              value={editorDraft.type}
              onChange={(e) => {
                const type = e.target.value;
                setEditorDraft((prev) => ({ ...prev, type }));
                if (applyEditorChange) applyEditorChange({ type });
              }}
            >
              {TASK_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Morandi color / priority axis</span>
            <input
              type="range"
              min="0"
              max="100"
              value={editorDraft.colorValue}
              onChange={(e) => {
                const colorValue = Number(e.target.value);
                setEditorDraft((prev) => ({ ...prev, colorValue }));
                if (applyEditorChange) applyEditorChange({ colorValue });
              }}
            />
          </label>

          <div className="color-axis-meta">
            <div className="color-preview">
              <span
                className="color-dot"
                style={{ background: editorColorChoice.color }}
              />
              <span>{editorColorChoice.name}</span>
            </div>
            <div className="color-priority">
              {editorColorChoice.importance === 1
                ? "Low"
                : editorColorChoice.importance === 2
                ? "Medium"
                : "High"}
            </div>
          </div>

          <div className="button-column">
            {selectedTask ? (
              <button
                className="btn danger full-btn"
                onClick={deleteSelectedTask}
              >
                Delete task
              </button>
            ) : (
              <button
                className="btn primary full-btn"
                onClick={createTaskFromEditor}
              >
                Create task
              </button>
            )}
            <button className="btn full-btn" onClick={jumpToNow}>
              Back to now
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
});

export default LeftColumn;
