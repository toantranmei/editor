---
"@toantranmei/database-block": minor
---

Formula errors and the full function catalog:

- A source may give `formulaErrors` (`Ref<Record<propId, FormulaCellError>>`: `message`, `start`, `end`, `code`,
  `propId`): the cells of a formula that does not compile show the error and where it is (`⚠ Unknown function 'x' (at
  6–12)`, or `in “Other formula”` when the error is in a formula it reads) instead of an empty value.
- `FormulaCheck` errors may carry `end`: the formula editor highlights the part of the expression the error is about
  (`position` … `end`) under the text area.
- The formula editor's catalog is the whole formula language (new `formula-catalog` module, also exported as
  `@toantranmei/database-block/formula-catalog` and from the root: `FORMULA_FUNCTIONS`, `FORMULA_GROUPS`,
  `suggestFormulaFunctions`): syntax (`? :`, `[ ]`, `current`, `index`), lists and lambdas, text (regex, padding,
  styles, links, number formats), math, dates (`parseDate`, `fromTimestamp`, `timestamp`, `weekday`, `date`,
  `quarters`, Moment `formatDate` tokens), logic and people (`name`, `email`), each with a one-line signature and an
  example; group names in vi / en / zh. Typing a name suggests the functions it starts (a click completes the word).
- A formula with `config.replace_literal` (a host's older formula whose `replace` / `replaceAll` patterns are plain
  text) shows a note in the property editor with "Use regex", which sets `replace_literal: false` and checks again.
- `FormulaCheck` errors may carry `propId` (the error is in another formula this one reads): the editor names it
  instead of marking the expression. Suggestions read words with any letters (`việc`) and stay off inside a text
  literal.
