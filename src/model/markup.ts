/*
 * Text of documents may be bold and italic, written as in Markdown: **bold**, *italic*, ***both***, or with underscores.
 * A backslash before a mark keeps it as a sign (\*). A web address is a link, as is [text](https://…). Everything else of
 * Markdown stays as written. Cross-references
 * (`REF`) stand as they are inside or beside it.
 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'ref'; id: string }
  | { kind: 'strong' | 'em'; of: Inline[] }
  /** `bare` when the text is the address itself. */
  | { kind: 'link'; href: string; of: Inline[]; bare?: true }

type Run = { kind: 'run'; mark: string; n: number; opens: boolean; closes: boolean }

// In order: a cross-reference, a mark kept as a sign, a link with its text, a web address, marks.
const TOKEN = /\[\[ref:([A-Za-z0-9_-]+)\]\]|\\([*_])|\[([^[\]\n]+)\]\(((?:https?:\/\/|mailto:|www\.)(?:[^\s()]|\([^\s()]*\))+)\)|(?<![\p{L}\d@./])((?:https?:\/\/|www\.)[\p{L}\d][^\s<>"„“”|]*)|\*+|_+/gu
/** Only web and mail addresses become links. One without its scheme is a web address. */
const hrefOf = (address: string) => (address.startsWith('www.') ? `https://${address}` : address).replace(/\u200b/g, '')
/** An address without the punctuation of the sentence around it. */
function addressIn(found: string): string {
  let a = found
  for (;;) {
    const open = a.split('(').length, closed = a.split(')').length
    const next = a.endsWith(')') && closed > open ? a.slice(0, -1) : a.replace(/[.,;:!?'’*_…\]\u200b]+$/u, '')
    if (next === a) return a
    a = next
  }
}
const SPACE = /^\s?$/u, SIGN = /[\p{P}\p{S}]/u, DIGIT = /\d/

/** Whether a run of marks can start or end emphasis, by the characters beside it, as Markdown has it. */
function run(mark: string, before: string, after: string): Run {
  const n = mark.length, ch = mark[0]
  const left = !SPACE.test(after) && (!SIGN.test(after) || SPACE.test(before) || SIGN.test(before))
  const right = !SPACE.test(before) && (!SIGN.test(before) || SPACE.test(after) || SIGN.test(after))
  // Four or more are a line to write on, and an asterisk between digits multiplies them.
  if (n > 3 || (mark === '*' && DIGIT.test(before) && DIGIT.test(after))) return { kind: 'run', mark: ch, n, opens: false, closes: false }
  // An underscore inside a word is part of it.
  if (ch === '_') return { kind: 'run', mark: ch, n, opens: left && (!right || SIGN.test(before)), closes: right && (!left || SIGN.test(after)) }
  return { kind: 'run', mark: ch, n, opens: left, closes: right }
}

/** Text with its emphasis and cross-references told apart. Marks without a partner stay as written. */
export function parseInline(text: string, links = true): Inline[] {
  if (!/\[\[ref:|[*_]|https?:|www\.|\]\(/.test(text)) return text ? [{ kind: 'text', text }] : []
  let out: (Inline | Run)[] = []
  const settle = (xs: (Inline | Run)[]): Inline[] => {
    const done: Inline[] = []
    for (const x of xs) {
      const y: Inline = x.kind === 'run' ? { kind: 'text', text: x.mark.repeat(x.n) } : x
      const last = done[done.length - 1]
      if (y.kind === 'text' && last?.kind === 'text') done[done.length - 1] = { kind: 'text', text: last.text + y.text }
      else done.push(y)
    }
    return done
  }
  const write = (t: string) => {
    if (!t) return
    out.push({ kind: 'text', text: t })
    // Emphasis ends with its paragraph.
    if (/\n\s*\n/.test(t)) out = settle(out)
  }
  const close = (r: Run) => {
    while (r.n > 0) {
      let at = out.length - 1
      for (; at >= 0; at--) {
        const o = out[at]
        if (o.kind !== 'run' || o.mark !== r.mark || !o.opens) continue
        // Markdown's rule of three: in *a**b* the pair in the middle is not two single marks.
        if ((o.closes || r.opens) && (o.n + r.n) % 3 === 0 && o.n % 3 !== 0) continue
        break
      }
      if (at < 0) return
      const o = out[at] as Run, take = o.n > 1 && r.n > 1 ? 2 : 1
      const of = settle(out.splice(at + 1))
      out.pop()
      if (o.n > take) out.push({ ...o, n: o.n - take })
      out.push({ kind: take === 2 ? 'strong' : 'em', of })
      r.n -= take
    }
  }
  let at = 0
  const token = new RegExp(TOKEN)
  for (let m = token.exec(text); m; m = token.exec(text)) {
    write(text.slice(at, m.index))
    at = m.index + m[0].length
    if (m[4]) {
      const of = parseInline(m[3], false)
      if (links) out.push({ kind: 'link', href: hrefOf(m[4]), of })
      else out.push(...of)
      continue
    }
    if (m[5]) {
      const address = addressIn(m[5])
      // What follows the address is read as text again: marks may end there.
      token.lastIndex = at = m.index + address.length
      if (links) out.push({ kind: 'link', href: hrefOf(address), of: [{ kind: 'text', text: address }], bare: true })
      else write(address)
      continue
    }
    if (m[1]) { out.push({ kind: 'ref', id: m[1] }); continue }
    if (m[2]) { write(m[2]); continue }
    const r = run(m[0], text[m.index - 1] ?? '', text[at] ?? '')
    if (r.closes) close(r)
    if (r.n > 0) out.push(r)
  }
  write(text.slice(at))
  return settle(out)
}

/** The words alone, without marks: for a contents, a list of references, a picture's description. */
export function plainText(text: string, ref: (id: string) => string = () => ''): string {
  const words = (xs: Inline[]): string => xs.map((x) => (x.kind === 'text' ? x.text : x.kind === 'ref' ? ref(x.id) : words(x.of))).join('')
  return words(parseInline(text))
}

export type Emphasis = 'strong' | 'em'
/**
 * Makes the text from `start` to `end` bold or italic, or plain again if it is. Without a selection the marks go in with
 * the cursor between them.
 */
export function toggleEmphasis(text: string, start: number, end: number, as: Emphasis): { text: string; start: number; end: number } {
  const mark = as === 'strong' ? '**' : '*', size = mark.length
  // Marks stand at the words, not at the spaces around them.
  while (start < end && /\s/.test(text[start])) start++
  while (end > start && /\s/.test(text[end - 1])) end--
  while (end - start > 2 && text[start] === '*' && text[end - 1] === '*') { start++; end-- }
  let around = 0
  while (text[start - 1 - around] === '*' && text[end + around] === '*') around++
  const has = as === 'strong' ? around >= 2 : around % 2 === 1
  const cut = has ? size : 0, put = has ? '' : mark
  const at = start - cut + put.length
  return { text: text.slice(0, start - cut) + put + text.slice(start, end) + put + text.slice(end + cut), start: at, end: at + end - start }
}
