import type { Lang } from '../model/types'

/** Words that documents write themselves, in each language authors write in. */
const WORDS = {
  en: {
    figure: 'Fig.', figureLong: 'Figure', credit: 'Picture', missingPicture: 'Picture missing', step: 'Step', notes: 'Notes', equipment: 'Equipment', people: 'People and loads', contents: 'Contents',
    warning: 'Warning', note: 'Note', tip: 'Tip', todo: 'TODO', revision: 'Revision', validFrom: 'Valid from', approvedBy: 'Approved by', draft: 'Draft',
    missing: 'Drawing not found', unchosen: 'No drawing chosen yet', missingDoc: 'Document not found', unchosenDoc: 'No notice chosen yet', changed: 'Changed since release', pageBreak: 'Page break',
    untitled: 'Untitled method', untitledPart: 'Untitled', drawnWith: 'Drawn with RopeCanvas',
    part: 'Part', module: 'Module', chapter: 'Chapter', chapters: 'Chapters', page: 'p.', glossary: 'Glossary', brokenRef: 'missing reference', quoteOpen: '“', quoteClose: '”',
    revisions: 'Revisions', release: 'Release', date: 'Date', change: 'Change', notReleased: 'Not released yet.',
    forces: 'Forces are estimated for a system at rest, with {mass} kg in it. They do not say whether it is safe.', noBalance: 'No forces shown: no balance was found for this drawing.',
    pull: 'Pull: {force}.', pullStays: 'The loads stay where they are.', shifted: 'Loads go a short way and rest again: they are shown there.', notHeld: 'Loads that nothing holds are not counted.', through: 'Dark labels: the force through a piece of gear.',
    moving: 'Loads set off, and are shown once they speed up evenly. Wide arrows: the force that sets a load moving, and its acceleration.',
  },
  de: {
    figure: 'Abb.', figureLong: 'Abbildung', credit: 'Bild', missingPicture: 'Bild fehlt', step: 'Schritt', notes: 'Hinweise', equipment: 'Ausrüstung', people: 'Personen und Lasten', contents: 'Inhalt',
    warning: 'Warnung', note: 'Hinweis', tip: 'Tipp', todo: 'TODO', revision: 'Revision', validFrom: 'Gültig ab', approvedBy: 'Freigegeben von', draft: 'Entwurf',
    missing: 'Zeichnung nicht gefunden', unchosen: 'Noch keine Zeichnung gewählt', missingDoc: 'Dokument nicht gefunden', unchosenDoc: 'Noch kein Dokument gewählt', changed: 'Seit der Freigabe geändert', pageBreak: 'Seitenumbruch',
    untitled: 'Unbenannte Methode', untitledPart: 'Ohne Titel', drawnWith: 'Gezeichnet mit RopeCanvas',
    part: 'Teil', module: 'Modul', chapter: 'Kapitel', chapters: 'Kapitel', page: 'S.', glossary: 'Glossar', brokenRef: 'fehlender Verweis', quoteOpen: '„', quoteClose: '“',
    revisions: 'Änderungsverlauf', release: 'Freigabe', date: 'Datum', change: 'Änderung', notReleased: 'Noch nicht freigegeben.',
    forces: 'Kräfte geschätzt für ein ruhendes System mit {mass} kg. Sie sagen nicht, ob es sicher ist.', noBalance: 'Keine Kräfte gezeigt: Für diese Zeichnung wurde kein Gleichgewicht gefunden.',
    pull: 'Zug: {force}.', pullStays: 'Die Lasten bleiben, wo sie sind.', shifted: 'Lasten bewegen sich ein kurzes Stück und kommen wieder zur Ruhe: Sie sind dort gezeigt.', notHeld: 'Lasten, die nichts hält, sind nicht mitgerechnet.', through: 'Dunkle Felder: die Kraft, die durch ein Gerät geht.',
    moving: 'Lasten setzen sich in Bewegung und sind gezeigt, sobald sie gleichmäßig schneller werden. Breite Pfeile: die Kraft, die eine Last in Bewegung setzt, und ihre Beschleunigung.',
  },
} satisfies Record<Lang, Record<string, string>>

export type Word = keyof (typeof WORDS)['en']
export const wordsIn = (lang: Lang): Record<Word, string> => WORDS[lang]

/** A date as the reader writes it: German for German documents, else as the browser writes dates. */
export const dateIn = (lang: Lang, t: number) => new Date(t).toLocaleDateString(lang === 'de' ? 'de-DE' : undefined, { dateStyle: 'long' })
