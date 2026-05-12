import { useEffect, useMemo, useState } from "react";
import { addDays, formatDateKey } from "../utils";

function getWeekDays(centerDateKey) {
  const [y, m, d] = centerDateKey.split("-").map(Number);
  const center = new Date(y, m - 1, d);
  const dow = center.getDay();
  const sunday = addDays(centerDateKey, -dow);
  const days = [];
  for (let i = 0; i < 7; i += 1) {
    days.push(addDays(sunday, i));
  }
  return days;
}

function getMonthDays(year, month) {
  const firstDay = new Date(year, month, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];

  const prevMonthDays = new Date(year, month, 0).getDate();
  for (let i = startDow - 1; i >= 0; i -= 1) {
    const d = prevMonthDays - i;
    const dt = new Date(year, month - 1, d);
    cells.push({ day: d, dateKey: formatDateKey(dt), muted: true });
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(year, month, d);
    cells.push({ day: d, dateKey: formatDateKey(dt), muted: false });
  }

  let nd = 1;
  while (cells.length % 7 !== 0) {
    const dt = new Date(year, month + 1, nd);
    cells.push({ day: nd, dateKey: formatDateKey(dt), muted: true });
    nd += 1;
  }

  return cells;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
const DAY_HEADERS = ["S", "M", "T", "W", "T", "F", "S"];

export default function MonthCalendar({ selectedDate, setSelectedDate }) {
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    return { year: y, month: m - 1 };
  });

  useEffect(() => {
    const [y, m] = selectedDate.split("-").map(Number);
    setView({ year: y, month: m - 1 });
  }, [selectedDate]);

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);
  const monthDays = useMemo(
    () => getMonthDays(view.year, view.month),
    [view]
  );

  function goMonth(delta) {
    const dt = new Date(view.year, view.month + delta, 1);
    setView({ year: dt.getFullYear(), month: dt.getMonth() });
  }

  function pickDate(dateKey) {
    setSelectedDate(dateKey);
    setExpanded(false);
  }

  const todayKey = formatDateKey(new Date());
  const selectedMonthIdx = Number(selectedDate.split("-")[1]) - 1;

  return (
    <div className={`panel compact-panel week-calendar ${expanded ? "cal-expanded" : ""}`}>
      <div className="cal-header">
        <button
          className="cal-month-label"
          onClick={() => {
            if (!expanded) {
              const [y, m] = selectedDate.split("-").map(Number);
              setView({ year: y, month: m - 1 });
            }
            setExpanded(!expanded);
          }}
        >
          {expanded ? `${MONTHS[view.month]} ${view.year}` : MONTHS[selectedMonthIdx]}
          <svg
            className={`cal-chevron ${expanded ? "cal-chevron-up" : ""}`}
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
          >
            <path
              d="M2.5 4L5 6.5 7.5 4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {expanded && (
          <div className="cal-nav-group">
            <button className="cal-nav" onClick={() => goMonth(-1)}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M7.5 2.5L4 6l3.5 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            <button className="cal-nav" onClick={() => goMonth(1)}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M4.5 2.5L8 6l-3.5 3.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>
        )}
      </div>

      {expanded ? (
        <div className="cal-grid">
          {DAY_HEADERS.map((dh, i) => (
            <div key={`${dh}-${i}`} className="cal-day-header">{dh}</div>
          ))}
          {monthDays.map((cell) => {
            const isSel = cell.dateKey === selectedDate;
            const today = cell.dateKey === todayKey;
            return (
              <button
                key={cell.dateKey}
                className={`cal-day ${cell.muted ? "cal-day-muted" : ""} ${isSel ? "cal-day-sel" : ""} ${today ? "cal-day-today" : ""}`}
                onClick={() => pickDate(cell.dateKey)}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="week-strip">
          {DAY_HEADERS.map((dh, i) => (
            <div key={`${dh}-${i}`} className="week-day-header">{dh}</div>
          ))}
          {weekDays.map((dateKey) => {
            const isSel = dateKey === selectedDate;
            const today = dateKey === todayKey;
            const dayNum = Number(dateKey.split("-")[2]);
            // Check if this day is in the selected month
            const dayMonth = Number(dateKey.split("-")[1]) - 1;
            const muted = dayMonth !== selectedMonthIdx;

            return (
              <button
                key={dateKey}
                className={`week-day ${muted ? "week-day-muted" : ""} ${isSel ? "week-day-sel" : ""} ${today ? "week-day-today" : ""}`}
                onClick={() => pickDate(dateKey)}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
