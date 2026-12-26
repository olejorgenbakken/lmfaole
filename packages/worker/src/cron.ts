// Kept for the tests: `apps/jobs`' vercel.json schedules are checked against the times they must fire at with `matches`, since Vercel
// itself only reads the expression. The scheduler Worker that ran jobs by it is gone.
// Whether a cron expression (minute hour day-of-month month day-of-week, in UTC) matches a time. Fields take `*`, `*/n`, `a`, `a-b`, `a-b/n`
// and lists of those; Sunday is 0 or 7.

const FIELDS = [
  { min: 0, max: 59, of: (at: Date) => at.getUTCMinutes() },
  { min: 0, max: 23, of: (at: Date) => at.getUTCHours() },
  { min: 1, max: 31, of: (at: Date) => at.getUTCDate() },
  { min: 1, max: 12, of: (at: Date) => at.getUTCMonth() + 1 },
  { min: 0, max: 7, of: (at: Date) => at.getUTCDay() },
] as const

interface Field {
  readonly min: number
  readonly max: number
}

// One part of a field (`*`, `*` over n, `a`, `a-b`, `a-b` over n) as where it starts, ends and how far it steps.
function range(part: string, field: string, { min, max }: Field): { start: number; end: number; step: number } {
  const match = /^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(part)
  if (match === null) throw new SyntaxError(`not a cron field: ${field}`)
  const [, all, from, to, step] = match
  const start = all === "*" ? min : Number(from)
  const end = all === "*" || (step !== undefined && to === undefined) ? max : Number(to ?? from)
  const stepped = { start, end, step: Number(step ?? 1) }
  if (!within(stepped, { min, max })) throw new RangeError(`out of range: ${field}`)
  return stepped
}

function within({ start, end, step }: { start: number; end: number; step: number }, { min, max }: Field): boolean {
  return start >= min && end <= max && start <= end && step !== 0
}

function values(field: string, bounds: Field): Set<number> {
  const out = new Set<number>()
  for (const part of field.split(",")) {
    const { start, end, step } = range(part, field, bounds)
    for (let value = start; value <= end; value += step) out.add(value)
  }
  return out
}

export function matches(expression: string, at: Date): boolean {
  const fields = expression.trim().split(/\s+/)
  if (fields.length !== 5) throw new SyntaxError(`not a cron expression: ${expression}`)
  const set = (i: 0 | 1 | 2 | 3 | 4): Set<number> => values(fields[i] ?? "", FIELDS[i])
  const [minute, hour, day, month, weekday] = [set(0), set(1), set(2), set(3), set(4)]
  if (weekday.has(7)) weekday.add(0)
  const time = minute.has(at.getUTCMinutes()) && hour.has(at.getUTCHours()) && month.has(at.getUTCMonth() + 1)
  // As in cron: with both days restricted, either may match.
  const dayRestricted = fields[2] !== "*",
    weekdayRestricted = fields[4] !== "*"
  const dayOk = day.has(at.getUTCDate()),
    weekdayOk = weekday.has(at.getUTCDay())
  return time && (dayRestricted && weekdayRestricted ? dayOk || weekdayOk : dayOk && weekdayOk)
}
