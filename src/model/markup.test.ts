import { describe, expect, it } from 'vitest'
import { parseInline, plainText, toggleEmphasis, type Inline } from './markup'

const show = (xs: Inline[]): string => xs.map((x) => (x.kind === 'text' ? x.text : x.kind === 'ref' ? `{${x.id}}` : x.kind === 'link' ? `<${x.href}|${show(x.of)}>` : x.kind === 'strong' ? `<b>${show(x.of)}</b>` : `<i>${show(x.of)}</i>`)).join('')
const read = (t: string) => show(parseInline(t))

describe('emphasis in text', () => {
  it('reads bold, italic and both', () => {
    expect(read('Do **not** let go')).toBe('Do <b>not</b> let go')
    expect(read('see *Knots* and _Ropes_, __never__')).toBe('see <i>Knots</i> and <i>Ropes</i>, <b>never</b>')
    expect(read('***both***')).toBe('<i><b>both</b></i>')
    expect(read('**bold with *italic* in it**')).toBe('<b>bold with <i>italic</i> in it</b>')
    expect(read('*italic with **bold** in it*')).toBe('<i>italic with <b>bold</b> in it</i>')
    expect(read('**Ab**seilen, (**„Halt“**).')).toBe('<b>Ab</b>seilen, (<b>„Halt“</b>).')
  })
  it('keeps signs that are no marks', () => {
    for (const t of ['2 * 3 * 4', '2*3*4 m', 'RettD 604 R*)', '**open', 'a ** b **', 'EG_RDPIR_4', 'Name: ______', '*'])
      expect(read(t)).toBe(t)
    expect(read('\\*not\\* italic, C:\\temp')).toBe('*not* italic, C:\\temp')
  })
  it('ends emphasis with its paragraph, not with its line', () => {
    expect(read('**one\ntwo**')).toBe('<b>one\ntwo</b>')
    expect(read('**one\n\ntwo**')).toBe('**one\n\ntwo**')
  })
  it('makes web addresses links, without the punctuation around them', () => {
    expect(read('See https://example.org/a_b_c?x=1#y.')).toBe('See <https://example.org/a_b_c?x=1#y|https://example.org/a_b_c?x=1#y>.')
    expect(read('(www.example.org), http://example.org/a_(b);')).toBe('(<https://www.example.org|www.example.org>), <http://example.org/a_(b)|http://example.org/a_(b)>;')
    expect(read('**www.example.org** and *https://example.org/x*')).toBe('<b><https://www.example.org|www.example.org></b> and <i><https://example.org/x|https://example.org/x></i>')
    for (const t of ['https://', 'www.', 'a@www.example.org', 'xwww.example.org']) expect(read(t)).toBe(t)
  })
  it('makes text a link, to web and mail addresses only', () => {
    expect(read('Read [the **manual**](https://example.org/m_(1)) first')).toBe('Read <https://example.org/m_(1)|the <b>manual</b>> first')
    expect(read('[www.example.org](https://example.org) [write](mailto:a@example.org)')).toBe('<https://example.org|www.example.org> <mailto:a@example.org|write>')
    for (const t of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](file.html)', '[1] (see)']) expect(read(t)).toBe(t)
    expect(plainText('[the manual](https://example.org) at www.example.org')).toBe('the manual at www.example.org')
  })
  it('holds cross-references, whose ids may have underscores', () => {
    expect(read('**see [[ref:a_b_c]]** or [[ref:_x_]]')).toBe('<b>see {a_b_c}</b> or {_x_}')
    expect(plainText('**see [[ref:a]]** *now*', (id) => `Fig. ${id}`)).toBe('see Fig. a now')
  })
})

describe('making text bold or italic', () => {
  const at = (t: string, as: 'strong' | 'em') => {
    const start = t.indexOf('‹'), end = t.indexOf('›') - 1
    const r = toggleEmphasis(t.replace(/[‹›]/g, ''), start, end, as)
    return `${r.text.slice(0, r.start)}‹${r.text.slice(r.start, r.end)}›${r.text.slice(r.end)}`
  }
  it('puts marks on, and takes them off again', () => {
    expect(at('do ‹not› go', 'strong')).toBe('do **‹not›** go')
    expect(at('do **‹not›** go', 'strong')).toBe('do ‹not› go')
    expect(at('do ‹**not**› go', 'strong')).toBe('do ‹not› go')
    expect(at('do **‹not›** go', 'em')).toBe('do ***‹not›*** go')
    expect(at('do ***‹not›*** go', 'strong')).toBe('do *‹not›* go')
    expect(at('do *‹not›* go', 'em')).toBe('do ‹not› go')
  })
  it('leaves spaces outside, and puts the cursor between the marks without a selection', () => {
    expect(at('do‹ not ›go', 'em')).toBe('do *‹not›* go')
    expect(at('do ‹›', 'strong')).toBe('do **‹›**')
  })
})
