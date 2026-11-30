/**
 * The formula language of notes-core (Notee: crates/notes-core/src/formula, Notion's functions of its formula 2.0):
 * what the formula editor offers, each with a one-line signature and an example. The examples only name the
 * properties `Name` (title), `Price`, `Qty` (numbers), `Done` (checkbox), `Due` (date), `Tags` (multi-select),
 * `Owner` (person) and `Tasks` (relation to rows with `Done`, `Points`, `Assignee`), so a host can check every one of
 * them against its engine (Notee does: apps/web tests/unit/notes-formula-catalog.test.ts).
 *
 * The block's own engine (memory-source.ts, demo and tests) understands only part of this language.
 */

export const FORMULA_GROUPS = ['syntax', 'general', 'text', 'number', 'date', 'list', 'logic', 'people'] as const
export type FormulaGroup = typeof FORMULA_GROUPS[number]

export interface FormulaFunction {
  /** The function (or syntax) name, as typed. */
  name: string
  group: FormulaGroup
  /** One line: `name(arg, …)`, its method form and accepted values. */
  sig: string
  example: string
  /** What a click inserts (default `name()` with the cursor inside), and how far back the cursor goes. */
  insert?: { text: string, back: number }
}

const bare = (text: string) => ({ text, back: 0 })

export const FORMULA_FUNCTIONS: FormulaFunction[] = [
  // ── syntax ──
  { name: '? :', group: 'syntax', sig: 'condition ? then : else', example: 'prop("Done") ? "Done" : "Open"', insert: bare(' ? : ') },
  { name: '[ ]', group: 'syntax', sig: '[a, b, …]  (a list)', example: '[1, 2, 3].sum()', insert: { text: '[]', back: 1 } },
  { name: 'current', group: 'syntax', sig: 'current  (the element, inside map / filter / …)', example: 'prop("Tasks").filter(current.prop("Done"))', insert: bare('current') },
  { name: 'index', group: 'syntax', sig: 'index  (its position from 0, inside map / filter / …)', example: 'prop("Tags").map(index + 1)', insert: bare('index') },
  { name: 'true', group: 'syntax', sig: 'true', example: 'true', insert: bare('true') },
  { name: 'false', group: 'syntax', sig: 'false', example: 'false', insert: bare('false') },
  // ── general ──
  { name: 'if', group: 'general', sig: 'if(condition, then, else)', example: 'if(prop("Done"), "✅", "⏳")' },
  { name: 'ifs', group: 'general', sig: 'ifs(cond1, value1, cond2, value2, …, else)', example: 'ifs(prop("Price") > 100, "High", prop("Price") > 10, "Mid", "Low")' },
  { name: 'let', group: 'general', sig: 'let(name, value, expression)', example: 'let(total, prop("Price") * prop("Qty"), total * 1.1)' },
  { name: 'lets', group: 'general', sig: 'lets(name1, value1, name2, value2, …, expression)', example: 'lets(a, prop("Qty"), b, a * 2, a + b)' },
  { name: 'empty', group: 'general', sig: 'empty(value)  ·  value.empty()', example: 'empty(prop("Due"))' },
  { name: 'length', group: 'general', sig: 'length(text | list)  ·  value.length()', example: 'prop("Name").length()' },
  { name: 'format', group: 'general', sig: 'format(value)  (as text)', example: 'format(prop("Price")) + " ₫"' },
  { name: 'toNumber', group: 'general', sig: 'toNumber(value)', example: 'toNumber("42")' },
  { name: 'id', group: 'general', sig: 'id()  ·  id(page)', example: 'id()' },
  // ── text ──
  { name: 'concat', group: 'text', sig: 'concat(text, …)  ·  concat(list, list, …)', example: 'concat(prop("Name"), " – ", format(prop("Qty")))' },
  { name: 'contains', group: 'text', sig: 'contains(text, search)', example: 'contains(prop("Name"), "bug")' },
  { name: 'test', group: 'text', sig: 'test(text, "regex")', example: 'test(prop("Name"), "\\\\d+")' },
  { name: 'match', group: 'text', sig: 'match(text, "regex")  (a list of matches)', example: 'match(prop("Name"), "[A-Z]+")' },
  { name: 'replace', group: 'text', sig: 'replace(text, "regex", with)  ($1, $& in with)', example: 'replace(prop("Name"), "(\\\\w+) (\\\\w+)", "$2 $1")' },
  { name: 'replaceAll', group: 'text', sig: 'replaceAll(text, "regex", with)', example: 'replaceAll(prop("Name"), "\\\\s+", "_")' },
  { name: 'slice', group: 'text', sig: 'slice(text | list, start, end?)', example: 'slice(prop("Name"), 0, 3)' },
  { name: 'substring', group: 'text', sig: 'substring(text, start, end?)', example: 'substring(prop("Name"), 0, 3)' },
  { name: 'upper', group: 'text', sig: 'upper(text)  ·  text.upper()', example: 'prop("Name").upper()' },
  { name: 'lower', group: 'text', sig: 'lower(text)', example: 'lower(prop("Name"))' },
  { name: 'trim', group: 'text', sig: 'trim(text)', example: 'trim(prop("Name"))' },
  { name: 'repeat', group: 'text', sig: 'repeat(text, times)', example: 'repeat("★", prop("Qty"))' },
  { name: 'padStart', group: 'text', sig: 'padStart(text, length, pad?)', example: 'padStart(format(prop("Qty")), 3, "0")' },
  { name: 'padEnd', group: 'text', sig: 'padEnd(text, length, pad?)', example: 'padEnd(prop("Name"), 10, ".")' },
  { name: 'split', group: 'text', sig: 'split(text, separator)  (a list)', example: 'split(prop("Name"), " ")' },
  { name: 'join', group: 'text', sig: 'join(list, separator)  ·  list.join(separator)', example: 'prop("Tags").join(" · ")' },
  { name: 'formatNumber', group: 'text', sig: 'formatNumber(number, "number" | "number_with_commas" | "percent" | "dollar" | "vnd" | …, decimals?)', example: 'formatNumber(prop("Price"), "vnd")' },
  { name: 'link', group: 'text', sig: 'link(label, url)', example: 'link("Notee", "https://notee.vn")' },
  { name: 'style', group: 'text', sig: 'style(text, "b" | "i" | "u" | "s" | "c" | color | color_background, …)', example: 'style(prop("Name"), "b", "red")' },
  { name: 'unstyle', group: 'text', sig: 'unstyle(text, style?)', example: 'unstyle(style(prop("Name"), "b"))' },
  // ── number ──
  { name: 'round', group: 'number', sig: 'round(number, digits?)', example: 'round(prop("Price") / 3, 2)' },
  { name: 'floor', group: 'number', sig: 'floor(number)', example: 'floor(prop("Price"))' },
  { name: 'ceil', group: 'number', sig: 'ceil(number)', example: 'ceil(prop("Price"))' },
  { name: 'abs', group: 'number', sig: 'abs(number)', example: 'abs(prop("Qty") - 10)' },
  { name: 'sqrt', group: 'number', sig: 'sqrt(number)', example: 'sqrt(16)' },
  { name: 'cbrt', group: 'number', sig: 'cbrt(number)', example: 'cbrt(27)' },
  { name: 'sign', group: 'number', sig: 'sign(number)  (−1, 0 or 1)', example: 'sign(prop("Qty") - 10)' },
  { name: 'exp', group: 'number', sig: 'exp(number)', example: 'exp(1)' },
  { name: 'ln', group: 'number', sig: 'ln(number)', example: 'ln(e())' },
  { name: 'log10', group: 'number', sig: 'log10(number)', example: 'log10(1000)' },
  { name: 'log2', group: 'number', sig: 'log2(number)', example: 'log2(8)' },
  { name: 'pow', group: 'number', sig: 'pow(base, exponent)  ·  base ^ exponent', example: 'pow(2, 10)' },
  { name: 'mod', group: 'number', sig: 'mod(a, b)  ·  a % b', example: 'mod(prop("Qty"), 2)' },
  { name: 'add', group: 'number', sig: 'add(a, b)  ·  a + b', example: 'add(prop("Price"), 1)' },
  { name: 'subtract', group: 'number', sig: 'subtract(a, b)  ·  a - b', example: 'subtract(prop("Price"), 1)' },
  { name: 'multiply', group: 'number', sig: 'multiply(a, b)  ·  a * b', example: 'multiply(prop("Price"), prop("Qty"))' },
  { name: 'divide', group: 'number', sig: 'divide(a, b)  ·  a / b', example: 'divide(prop("Price"), 4)' },
  { name: 'min', group: 'number', sig: 'min(number | list, …)', example: 'min(prop("Price"), 100)' },
  { name: 'max', group: 'number', sig: 'max(number | list, …)', example: 'max([1, 5, 3])' },
  { name: 'sum', group: 'number', sig: 'sum(number | list, …)', example: 'prop("Tasks").map(current.prop("Points")).sum()' },
  { name: 'mean', group: 'number', sig: 'mean(number | list, …)', example: 'mean(1, 2, 3)' },
  { name: 'median', group: 'number', sig: 'median(number | list, …)', example: 'median([3, 1, 2])' },
  { name: 'pi', group: 'number', sig: 'pi()', example: 'pi() * 2' },
  { name: 'e', group: 'number', sig: 'e()', example: 'e()' },
  // ── date ──
  { name: 'now', group: 'date', sig: 'now()', example: 'now()' },
  { name: 'today', group: 'date', sig: 'today()', example: 'dateBetween(prop("Due"), today(), "days")' },
  { name: 'parseDate', group: 'date', sig: 'parseDate("YYYY-MM-DD" | "YYYY-MM-DDTHH:mm[:ss][Z|±HH:MM]")', example: 'parseDate("2026-11-05")' },
  { name: 'fromTimestamp', group: 'date', sig: 'fromTimestamp(milliseconds)', example: 'fromTimestamp(1793836800000)' },
  { name: 'timestamp', group: 'date', sig: 'timestamp(date)  (milliseconds)', example: 'timestamp(prop("Due"))' },
  { name: 'dateAdd', group: 'date', sig: 'dateAdd(date, amount, "minutes" | "hours" | "days" | "weeks" | "months" | "quarters" | "years")', example: 'prop("Due").dateAdd(1, "quarters")' },
  { name: 'dateSubtract', group: 'date', sig: 'dateSubtract(date, amount, unit)', example: 'dateSubtract(prop("Due"), 2, "weeks")' },
  { name: 'dateBetween', group: 'date', sig: 'dateBetween(a, b, unit)  (whole units, a − b)', example: 'dateBetween(prop("Due"), now(), "months")' },
  { name: 'dateRange', group: 'date', sig: 'dateRange(start, end)', example: 'dateRange(prop("Due"), dateAdd(prop("Due"), 7, "days"))' },
  { name: 'dateStart', group: 'date', sig: 'dateStart(date range | date)', example: 'dateStart(prop("Due"))' },
  { name: 'dateEnd', group: 'date', sig: 'dateEnd(date range | date)', example: 'dateEnd(prop("Due"))' },
  { name: 'formatDate', group: 'date', sig: 'formatDate(date, "YYYY MM M DD D Do MMMM MMM dddd ddd HH hh h mm ss A [text]")', example: 'formatDate(prop("Due"), "dddd, D MMMM YYYY")' },
  { name: 'year', group: 'date', sig: 'year(date)', example: 'year(prop("Due"))' },
  { name: 'month', group: 'date', sig: 'month(date)  (1–12)', example: 'month(prop("Due"))' },
  { name: 'date', group: 'date', sig: 'date(date)  (day of the month)', example: 'date(prop("Due"))' },
  { name: 'day', group: 'date', sig: 'day(date)  (day of the month, as date())', example: 'day(prop("Due"))' },
  { name: 'weekday', group: 'date', sig: 'weekday(date)  (1 = Monday … 7 = Sunday)', example: 'weekday(prop("Due"))' },
  { name: 'hour', group: 'date', sig: 'hour(date)  (UTC)', example: 'hour(now())' },
  { name: 'minute', group: 'date', sig: 'minute(date)', example: 'minute(now())' },
  { name: 'week', group: 'date', sig: 'week(date)  (ISO week)', example: 'week(prop("Due"))' },
  // ── list ──
  { name: 'at', group: 'list', sig: 'at(list, index)  (negative from the end)', example: 'prop("Tags").at(0)' },
  { name: 'first', group: 'list', sig: 'first(list)', example: 'prop("Tasks").first().prop("Points")' },
  { name: 'last', group: 'list', sig: 'last(list)', example: 'last(prop("Tags"))' },
  { name: 'sort', group: 'list', sig: 'sort(list, key?)', example: 'prop("Tags").sort()' },
  { name: 'reverse', group: 'list', sig: 'reverse(list)', example: 'prop("Tags").reverse()' },
  { name: 'unique', group: 'list', sig: 'unique(list)', example: 'prop("Tasks").map(current.prop("Assignee")).flat().unique()' },
  { name: 'flat', group: 'list', sig: 'flat(list of lists)', example: 'prop("Tasks").map(current.prop("Assignee")).flat()' },
  { name: 'includes', group: 'list', sig: 'includes(list, value)', example: 'prop("Tags").includes("Urgent")' },
  { name: 'find', group: 'list', sig: 'find(list, condition)', example: 'prop("Tasks").find(current.prop("Points") > 3)' },
  { name: 'findIndex', group: 'list', sig: 'findIndex(list, condition)  (−1 when none)', example: 'prop("Tasks").findIndex(current.prop("Done"))' },
  { name: 'filter', group: 'list', sig: 'filter(list, condition)', example: 'prop("Tasks").filter(not current.prop("Done")).length()' },
  { name: 'some', group: 'list', sig: 'some(list, condition)', example: 'prop("Tasks").some(current.prop("Done"))' },
  { name: 'every', group: 'list', sig: 'every(list, condition)', example: 'prop("Tasks").every(current.prop("Done"))' },
  { name: 'map', group: 'list', sig: 'map(list, expression)', example: 'prop("Tasks").map(current.prop("Points") * 2)' },
  { name: 'count', group: 'list', sig: 'count(list, condition?)', example: 'prop("Tasks").count(current.prop("Done"))' },
  { name: 'splice', group: 'list', sig: 'splice(list, start, count, item, …)', example: 'splice([1, 2, 3], 1, 1, 9)' },
  // ── logic ──
  { name: 'and', group: 'logic', sig: 'a and b  ·  and(a, b, …)', example: 'prop("Done") and prop("Price") > 0', insert: bare(' and ') },
  { name: 'or', group: 'logic', sig: 'a or b  ·  or(a, b, …)', example: 'prop("Done") or prop("Qty") > 5', insert: bare(' or ') },
  { name: 'not', group: 'logic', sig: 'not a  ·  not(a)', example: 'not prop("Done")', insert: bare('not ') },
  { name: 'equal', group: 'logic', sig: 'equal(a, b)  ·  a == b', example: 'equal(prop("Qty"), 1)' },
  { name: 'unequal', group: 'logic', sig: 'unequal(a, b)  ·  a != b', example: 'unequal(prop("Qty"), 1)' },
  // ── people ──
  { name: 'name', group: 'people', sig: 'name(person | list of people)', example: 'prop("Owner").map(current.name()).join(", ")' },
  { name: 'email', group: 'people', sig: 'email(person | list of people)', example: 'email(prop("Owner").first())' },
]

/** Catalog entries whose name starts with `word` (case-insensitive), functions before syntax, at most `limit`. */
export function suggestFormulaFunctions(word: string, limit = 8): FormulaFunction[] {
  const w = word.toLowerCase()
  if (!w) return []
  return FORMULA_FUNCTIONS.filter(f => f.group !== 'syntax' && f.name.toLowerCase().startsWith(w)).slice(0, limit)
}
