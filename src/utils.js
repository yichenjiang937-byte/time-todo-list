import { MORANDI_STOPS, TASK_TYPES, PROGRESS_LIGHT_RATIO, PROGRESS_BORDER_RATIO } from "./constants";

export function clamp(value, min, max) {
  const v = Number(value);
  if (isNaN(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function pad(num) {
  return String(num).padStart(2, "0");
}

export function minuteToLabel(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${pad(h)}:${pad(m)}`;
}

export function labelToMinute(label) {
  const [h, m] = label.split(":").map(Number);
  return h * 60 + m;
}

export function formatDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(dateKey, offset) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return formatDateKey(dt);
}

export function getWeekdayLabel(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dt.getDay()];
}

export function isToday(dateKey) {
  return dateKey === formatDateKey(new Date());
}

export function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function getMorandiChoice(value) {
  const v = clamp(Number(value), 0, 100);
  let nearest = MORANDI_STOPS[0];
  for (const stop of MORANDI_STOPS) {
    if (Math.abs(stop.pos - v) < Math.abs(nearest.pos - v)) nearest = stop;
  }
  return nearest;
}

export function isColorDark(hex) {
  const clean = (hex || "#aebdc1").replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

export function mixWithWhite(hex, ratio) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const nr = Math.round(r + (255 - r) * ratio);
  const ng = Math.round(g + (255 - g) * ratio);
  const nb = Math.round(b + (255 - b) * ratio);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function taskStyle(task) {
  const base = task.color || "#aebdc1";
  const progress = clamp(task.progress ?? 0, 0, 100);
  const border = mixWithWhite(base, PROGRESS_BORDER_RATIO);
  const gradStart = mixWithWhite(base, 0.18);
  const gradEnd = mixWithWhite(base, -0.04);

  return {
    backgroundImage: `
      linear-gradient(90deg, transparent 0%, transparent ${progress}%, rgba(255,255,255,${PROGRESS_LIGHT_RATIO}) ${progress}%, rgba(255,255,255,${PROGRESS_LIGHT_RATIO}) 100%),
      linear-gradient(155deg, ${gradStart} 0%, ${gradEnd} 100%)
    `,
    backgroundSize: "100% 100%, 100% 100%",
    backgroundPosition: "center, center",
    borderColor: border,
  };
}

export function analyzeLoad(dayTasks) {
  let load = 0;
  for (const task of dayTasks) {
    const duration = task.scheduled ? Math.max((task.end - task.start) / 60, 0.5) : 1.1;
    const importanceCoeff = task.importance === 3 ? 1.35 : task.importance === 2 ? 1.0 : 0.75;
    const typeCoeff = TASK_TYPES.find((t) => t.value === task.type)?.coeff ?? 1;
    const remainingCoeff = 0.3 + (1 - (task.progress ?? 0) / 100) * 0.7;
    load += duration * 13 * importanceCoeff * typeCoeff * remainingCoeff;
  }
  if (load > 100) return { status: "Overloaded", score: Math.round(load) };
  if (load > 82) return { status: "Near limit", score: Math.round(load) };
  return { status: "Within capacity", score: Math.round(load) };
}

export function inferImportance(type, start, end) {
  if (start != null && end != null) {
    const duration = end - start;
    if ((type === "deep" || type === "meeting") && duration >= 90) return 3;
    if (duration >= 150) return 3;
    if ((type === "life" || type === "admin") && duration <= 45) return 1;
    if (type === "flexible" && duration <= 30) return 1;
  }
  // No time info — type-based
  if (type === "deep") return 3;
  if (type === "life" || type === "admin") return 1;
  return 2; // flexible, meeting → medium
}

export function importanceToColorValue(importance, seed = "") {
  // Hash the seed into a 0–1 offset
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100;
  }
  const spread = 10;
  const offset = (hash % (spread * 2 + 1)) - spread; // -10 … +10

  if (importance === 3) return clamp(84 + offset, 74, 100);
  if (importance === 1) return clamp(16 + offset, 0, 26);
  return clamp(58 + offset, 40, 70); // medium
}

export function computeOverlapLayout(tasks) {
  if (!tasks.length) return new Map();
  const sorted = [...tasks].sort((a, b) => a.start - b.start);
  const groups = [];
  let currentGroup = [];
  let groupEnd = 0;

  for (const task of sorted) {
    if (currentGroup.length === 0 || task.start < groupEnd) {
      currentGroup.push(task);
      groupEnd = Math.max(groupEnd, task.end);
    } else {
      groups.push(currentGroup);
      currentGroup = [task];
      groupEnd = task.end;
    }
  }
  if (currentGroup.length > 0) groups.push(currentGroup);

  const layout = new Map();

  for (const group of groups) {
    if (group.length === 1) {
      layout.set(group[0].id, { column: 0, totalColumns: 1 });
      continue;
    }

    const byId = [...group].sort((a, b) => (a.columnPriority ?? 0) - (b.columnPriority ?? 0) || a.id - b.id);
    const totalColumns = byId.length;
    byId.forEach((task, i) => {
      layout.set(task.id, { column: i, totalColumns });
    });
  }

  return layout;
}

