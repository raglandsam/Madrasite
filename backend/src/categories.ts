export const ISSUE_CATEGORIES = [
  'garbage',
  'potholes',
  'damaged_poles',
  'water_logging',
] as const

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number]

export const ISSUE_CATEGORY_LABELS: Record<IssueCategory, { en: string; ta: string }> = {
  garbage: { en: 'Garbage', ta: 'குப்பை' },
  potholes: { en: 'Potholes', ta: 'சாலைக் குழிகள்' },
  damaged_poles: { en: 'Damaged poles', ta: 'சேதமடைந்த மின்கம்பங்கள்' },
  water_logging: { en: 'Waterlogging', ta: 'நீர்த் தேக்கம்' },
}
