export const START_HOUR = 6;
export const END_HOUR = 24;
export const PADDING_BOTTOM_HOURS = 3;
export const TIMELINE_START_HOUR = START_HOUR;
export const TIMELINE_END_HOUR = END_HOUR + PADDING_BOTTOM_HOURS;
export const PX_PER_MIN = 1.6;
export const TOTAL_MINUTES = (END_HOUR - START_HOUR) * 60;
export const TOTAL_TIMELINE_MINUTES = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * 60;
export const TIMELINE_HEIGHT = TOTAL_TIMELINE_MINUTES * PX_PER_MIN;

export const MORANDI_STOPS = [
  { pos: 0, color: "#ddd6cc", name: "Warm Ivory", importance: 1 },
  { pos: 20, color: "#c4cdc2", name: "Pale Sage", importance: 1 },
  { pos: 40, color: "#a2b2b8", name: "Soft Slate", importance: 2 },
  { pos: 60, color: "#938d9e", name: "Dusty Lavender", importance: 2 },
  { pos: 80, color: "#877880", name: "Muted Mauve", importance: 3 },
  { pos: 100, color: "#6b5e68", name: "Deep Plum", importance: 3 },
];

export const PROGRESS_LIGHT_RATIO = 0.35;
export const PROGRESS_BORDER_RATIO = 0.2;

export const TASK_TYPES = [
  { value: "flexible", label: "Flexible", coeff: 1.0 },
  { value: "deep", label: "Deep work", coeff: 1.35 },
  { value: "meeting", label: "Meeting", coeff: 1.1 },
  { value: "admin", label: "Admin", coeff: 0.85 },
  { value: "life", label: "Life", coeff: 0.65 },
];
