import { minuteToLabel, getWeekdayLabel, clamp } from "./utils";
import { START_HOUR, END_HOUR, TOTAL_MINUTES } from "./constants";

const TYPE_LABELS = {
  deep: "Deep work",
  meeting: "Meeting",
  flexible: "Flexible",
  admin: "Admin",
  life: "Life",
};

const IMPORTANCE_LABELS = { 1: "Low", 2: "Medium", 3: "High" };

export function buildTaskContext({
  scheduledTasks,
  poolTasks,
  loadResult,
  nowMinutes,
  selectedDate,
  currentTask,
}) {
  const lines = [];

  // ── Header ──
  const weekday = getWeekdayLabel(selectedDate);
  lines.push(`## 任务数据总览`);
  lines.push(`- 日期: ${selectedDate} (${weekday})`);
  lines.push(`- 负荷评分: ${loadResult.score} / 100 (${loadResult.status})`);

  const all = [...scheduledTasks, ...poolTasks];
  const totalDone = all.filter((t) => t.progress >= 100).length;
  const avgProgress =
    all.length > 0
      ? Math.round(all.reduce((s, t) => s + (t.progress ?? 0), 0) / all.length)
      : 0;
  const totalScheduledMin = scheduledTasks.reduce(
    (s, t) => s + (t.end - t.start),
    0
  );
  const totalScheduledH = Math.round(totalScheduledMin / 60);

  lines.push(`- 任务总数: ${all.length} (已排程 ${scheduledTasks.length}, 自由 ${poolTasks.length})`);
  lines.push(`- 已排程总时长: 约 ${totalScheduledH} 小时`);
  lines.push(`- 平均进度: ${avgProgress}%`);
  lines.push(`- 已完成: ${totalDone} 条`);
  lines.push("");

  // ── Scheduled tasks ──
  if (scheduledTasks.length) {
    lines.push("### 已排程任务");
    lines.push("| 时间 | 标题 | 类型 | 进度 | 重要性 |");
    lines.push("|------|------|------|------|--------|");
    for (const t of scheduledTasks) {
      const time = `${minuteToLabel(t.start)}-${minuteToLabel(t.end)}`;
      const type = TYPE_LABELS[t.type] || t.type;
      const imp = IMPORTANCE_LABELS[t.importance] || t.importance;
      lines.push(`| ${time} | ${t.title} | ${type} | ${t.progress}% | ${imp} |`);
    }
    lines.push("");
  }

  // ── Pool tasks ──
  if (poolTasks.length) {
    lines.push("### 自由任务");
    lines.push("| 标题 | 类型 | 进度 |");
    lines.push("|------|------|------|");
    for (const t of poolTasks) {
      const type = TYPE_LABELS[t.type] || t.type;
      lines.push(`| ${t.title} | ${type} | ${t.progress}% |`);
    }
    lines.push("");
  }

  // ── Type distribution ──
  const typeCount = {};
  for (const t of all) {
    typeCount[t.type] = (typeCount[t.type] || 0) + 1;
  }
  lines.push("### 类型分布");
  for (const [type, count] of Object.entries(typeCount)) {
    const label = TYPE_LABELS[type] || type;
    lines.push(`- ${label}: ${count} 条`);
  }
  lines.push("");

  // ── Overlap detection ──
  const overlaps = [];
  const sorted = [...scheduledTasks].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[i].end > sorted[j].start) {
        overlaps.push(
          `"${sorted[i].title}" (${minuteToLabel(sorted[i].start)}-${minuteToLabel(sorted[i].end)}) 与 "${sorted[j].title}" (${minuteToLabel(sorted[j].start)}-${minuteToLabel(sorted[j].end)}) 重叠`
        );
      }
    }
  }
  if (overlaps.length) {
    lines.push("### 时间冲突");
    for (const o of overlaps) {
      lines.push(`- ${o}`);
    }
    lines.push("");
  }

  // ── Current timeline status ──
  lines.push("### 当前时间线状态");
  lines.push(`- 当前时间: ${minuteToLabel(nowMinutes)}`);
  if (currentTask) {
    const remaining = currentTask.end - nowMinutes;
    lines.push(
      `- 活跃任务: "${currentTask.title}" (${minuteToLabel(currentTask.start)}-${minuteToLabel(currentTask.end)}, 剩余 ${remaining} 分钟, 进度 ${currentTask.progress}%)`
    );
  } else {
    lines.push("- 活跃任务: 无");
  }

  const dayProgress = Math.round(
    ((clamp(nowMinutes, START_HOUR * 60, END_HOUR * 60) - START_HOUR * 60) /
      TOTAL_MINUTES) *
      100
  );
  lines.push(`- 今日已过: ${dayProgress}%`);

  // ── Remaining workload ──
  const incompleteScheduled = scheduledTasks.filter((t) => t.progress < 100);
  if (incompleteScheduled.length) {
    const remainingMin = incompleteScheduled.reduce((s, t) => {
      const doneMin = ((t.progress ?? 0) / 100) * (t.end - t.start);
      return s + (t.end - t.start - doneMin);
    }, 0);
    const remainingH = Math.round(remainingMin / 60);
    lines.push(`- 剩余排程工作量: 约 ${remainingH} 小时`);
  }

  return lines.join("\n");
}
