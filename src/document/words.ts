import type { Lang } from '../model/types'

/** Words that documents write themselves, in each language authors write in. */
const WORDS = {
  en: {
    figure: 'Fig.', figureLong: 'Figure', credit: 'Picture', missingPicture: 'Picture missing', step: 'Step', notes: 'Notes', equipment: 'Equipment', people: 'People and loads', contents: 'Contents',
    warning: 'Warning', note: 'Note', tip: 'Tip', revision: 'Revision', validFrom: 'Valid from', approvedBy: 'Approved by', draft: 'Draft',
    missing: 'Drawing not found', unchosen: 'No drawing chosen yet', missingDoc: 'Document not found', unchosenDoc: 'No notice chosen yet', changed: 'Changed since release', pageBreak: 'Page break',
    untitled: 'Untitled method', untitledPart: 'Untitled', drawnWith: 'Drawn with RopeCanvas',
    part: 'Part', module: 'Module', chapter: 'Chapter', chapters: 'Chapters', page: 'p.', glossary: 'Glossary', brokenRef: 'missing reference', quoteOpen: '“', quoteClose: '”',
    revisions: 'Revisions', release: 'Release', date: 'Date', change: 'Change', notReleased: 'Not released yet.',
  },
  de: {
    figure: 'Abb.', figureLong: 'Abbildung', credit: 'Bild', missingPicture: 'Bild fehlt', step: 'Schritt', notes: 'Hinweise', equipment: 'Ausrüstung', people: 'Personen und Lasten', contents: 'Inhalt',
    warning: 'Warnung', note: 'Hinweis', tip: 'Tipp', revision: 'Revision', validFrom: 'Gültig ab', approvedBy: 'Freigegeben von', draft: 'Entwurf',
    missing: 'Zeichnung nicht gefunden', unchosen: 'Noch keine Zeichnung gewählt', missingDoc: 'Dokument nicht gefunden', unchosenDoc: 'Noch kein Dokument gewählt', changed: 'Seit der Freigabe geändert', pageBreak: 'Seitenumbruch',
    untitled: 'Unbenannte Methode', untitledPart: 'Ohne Titel', drawnWith: 'Gezeichnet mit RopeCanvas',
    part: 'Teil', module: 'Modul', chapter: 'Kapitel', chapters: 'Kapitel', page: 'S.', glossary: 'Glossar', brokenRef: 'fehlender Verweis', quoteOpen: '„', quoteClose: '“',
    revisions: 'Änderungsverlauf', release: 'Freigabe', date: 'Datum', change: 'Änderung', notReleased: 'Noch nicht freigegeben.',
  },
} satisfies Record<Lang, Record<string, string>>

export type Word = keyof (typeof WORDS)['en']
export const wordsIn = (lang: Lang): Record<Word, string> => WORDS[lang]

/** A date as the reader writes it: German for German documents, else as the browser writes dates. */
export const dateIn = (lang: Lang, t: number) => new Date(t).toLocaleDateString(lang === 'de' ? 'de-DE' : undefined, { dateStyle: 'long' })
