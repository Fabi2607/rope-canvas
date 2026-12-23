import type { PackStyle } from '../model/packs'

/**
 * The CSS of a style from a content pack, scoped to `.document.style-<className>`. Every value was checked when the
 * pack was read (colours, font stacks, font files), so none can leave its rule.
 */
export function styleCss(className: string, s: PackStyle): string {
  const at = `.document.style-${className}`
  const c = s.colors, f = s.fonts, p = s.page
  const rules = [
    ...s.faces.map((x) => `@font-face { font-family: '${x.family}'; font-style: ${x.style}; font-weight: ${x.weight}; font-display: swap; src: url("${x.src}"); }`),
    `${at} { --doc-accent: ${c.accent}; --doc-warn: ${c.warn}; --line: ${c.line}; --soft: ${c.soft}; }`,
    `${at} .paper { font-family: ${f.body}; font-size: ${f.bodySize}pt; line-height: ${f.lineHeight}; color: ${c.text}; padding: ${p.top}mm ${p.right}mm ${p.bottom}mm ${p.left}mm; }`,
    `${at} .document .paragraph, ${at} .paragraph { line-height: ${f.lineHeight}; }`,
    `${at} .running { left: ${p.left}mm; right: ${p.right}mm; top: ${Math.max(5, p.top / 2 - 2)}mm; font-size: ${Math.max(7, f.bodySize - 2)}pt; }`,
    `${at} .paper footer { left: ${p.left}mm; bottom: ${Math.max(5, p.bottom / 2 - 3)}mm; font-size: ${Math.max(7, f.bodySize - 2)}pt; }`,
    `${at} .paper h1 { font-size: ${f.titleSize}pt; line-height: 1.27; }`,
    `${at} .block-figure figcaption, ${at} .compare figcaption { font-size: ${f.captionSize}pt; line-height: 1.25; ${s.captions === 'accent' ? `color: ${c.accent};` : ''} }`,
    `${at} .paper td:last-child { color: ${c.soft}; }`,
    `${at} .paper h1, ${at} .paper h2, ${at} .paper h3, ${at} .paper h4, ${at} .paper caption, ${at} .heading, ${at} .chapter { font-family: ${f.headings}; font-weight: ${f.headingWeight}; color: ${c.headings}; }`,
    `${at} .paper .chapter { border-bottom: 0.3mm solid ${c.accent}; }`,
    `${at} .paper .chapter.opener { font-size: ${Math.round(f.titleSize * 1.1)}pt; border-bottom-width: 0.8mm; }`,
    `${at} .paper .division { font-size: ${Math.round(f.titleSize * 1.4)}pt; } ${at} .paper .division.part { font-size: ${Math.round(f.titleSize * 1.7)}pt; }`,
    s.cover
      ? `${at} .paper.page-cover h1 { font-size: ${s.cover.titleSize}pt; line-height: ${s.cover.lineHeight}; } ${at} .paper.page-cover { --cover-picture: ${s.cover.pictureHeight}mm; }`
      : `${at} .paper.page-cover h1 { font-size: ${Math.round(f.titleSize * 1.7)}pt; }`,
    ...(s.chapters?.look === 'plain' ? [
      `${at} .paper .chapter.opener { margin: 0 0 3mm; padding-bottom: 0; border-bottom: 0; font-size: ${s.chapters.size}pt; line-height: ${s.chapters.lineHeight}; }`,
      `${at} .paper .chapter.opener .chapter-no { display: inline-block; min-width: 0; margin: 0 0.6em 0 0; font-size: inherit; line-height: inherit; }`,
    ] : s.chapters ? [`${at} .paper .chapter.opener { font-size: ${s.chapters.size}pt; line-height: ${s.chapters.lineHeight}; }`] : []),
    ...(s.lead ? [`${at} .paper .paragraph.lead { font-family: ${f.headings}; font-weight: ${s.lead.weight}; font-size: ${s.lead.size}pt; line-height: ${s.lead.lineHeight}; color: ${c.headings}; }`] : []),
    ...(s.titleRule ? [] : [`${at} .paper.page-cover .cover-head { border-top: 0; padding-top: 0; }`]),
    ...(f.subheadingsInBody ? [`${at} .paper h3.heading, ${at} .paper h4.heading, ${at} .figures figcaption h3 { font-family: ${f.body}; font-weight: 700; font-size: ${f.bodySize}pt; line-height: ${f.lineHeight}; }`] : []),
    ...(s.titleRule ? [] : [`${at} .paper .doc-head { border-bottom: 0; padding-bottom: 5mm; }`]),
    ...(s.callouts === 'outline' ? [
      `${at} .callout, ${at} .callout.warning, ${at} .callout.tip { background: #fff; }`,
      `${at} .callout.warning > b { color: ${c.text}; }`,
      `${at} .callout.note, ${at} .callout.tip { border-color: ${c.accent}; }`,
      `${at} .callout.note > b, ${at} .callout.tip > b { color: ${c.accent}; }`,
    ] : []),
  ]
  return rules.join('\n')
}
