import type { Lang } from '../model/types'

/*
 * Names in the equipment list, in the languages documents are written in. Keys are the English names the equipment
 * list uses (catalog names and the few it makes up). Product names are names, not words, and are never translated.
 */
const GEAR: Partial<Record<Lang, Record<string, string>>> = {
  de: {
    Rope: 'Seil',
    'Cord or sling': 'Reepschnur oder Schlinge', 'Webbing sling or lanyard': 'Bandschlinge oder Verbindungsmittel',
    'Natural anchor (boulder)': 'Naturanker (Felsblock)',
    'Natural anchor (tree)': 'Naturanker (Baum)',
    'Natural anchor (rock spike)': 'Naturanker (Felszacken)', 'Natural anchor (rock thread)': 'Naturanker (Sanduhr)', 'Natural anchor (stalagmite)': 'Naturanker (Stalagmit)',
    'Rock spike': 'Felszacken', 'Rock thread': 'Sanduhr', Stalagmite: 'Stalagmit', Nut: 'Klemmkeil', 'Camming device': 'Klemmgerät', 'Bolt with fixed ring': 'Bohrhaken mit Ring',
    'Expansion bolt and hanger, side view': 'Expansionsanker mit Lasche', 'Self-drilling anchor with cone, side view': 'Selbstbohranker mit Konus', 'Removable bolt, side view': 'Wiederentfernbarer Bohranker',
    'Bolt hanger': 'Bohrhakenlasche',
    'Glue-in ring': 'Klebehaken',
    'Glue-in anchor, side view': 'Klebehaken',
    'Rigging plate, 4 holes': 'Verteilerplatte, 4 Löcher',
    'Rigging plate, 8 holes': 'Verteilerplatte, 8 Löcher',
    'Rigging plate, 12 holes': 'Verteilerplatte, 12 Löcher',
    'Ice screw': 'Eisschraube',
    Tripod: 'Dreibein',
    Carabiner: 'Karabiner',
    'Carabiner, gate open': 'Karabiner',
    'Locking carabiner': 'Verschlusskarabiner',
    Maillon: 'Schraubglied',
    'Semicircular maillon': 'Halbrundes Schraubglied',
    Swivel: 'Wirbel',
    'Pear-shaped locking carabiner': 'HMS-Verschlusskarabiner',
    'D-shaped locking carabiner': 'D-Verschlusskarabiner',
    'Braking carabiner': 'Bremskarabiner',
    Pulley: 'Seilrolle',
    'Double pulley': 'Doppelseilrolle',
    'Progress-capture pulley': 'Seilrolle mit Rücklaufsperre',
    'Tyrolean trolley': 'Seilbahnrolle',
    'Edge roller': 'Kantenrolle',
    'Self-braking descender': 'Selbstbremsendes Abseilgerät',
    'Bobbin descender': 'Rollen-Abseilgerät',
    'Figure-eight descender': 'Abseilachter',
    'Belay plate': 'Sicherungsplatte',
    'Belay plate, guide mode': 'Sicherungsplatte, Guide-Modus',
    'Belay and rigging plate': 'Sicherungs- und Verteilerplatte',
    'Hand ascender': 'Handsteigklemme',
    'Chest ascender': 'Bruststeigklemme',
    'Rope clamp': 'Seilklemme',
    'Rope grab with lever': 'Seilklemme mit Hebel', 'Lanyard adjuster': 'Längenversteller', 'Quickdraw sling': 'Expressschlinge', 'Foot loop': 'Trittschlinge', 'Rope protector': 'Seilschutz',
    'Foot ascender': 'Fußsteigklemme',
    'Rescuer, standing': 'Einsatzkraft, stehend',
    'Rescuer, hauling': 'Einsatzkraft, ziehend',
    'Rescuer, on rope': 'Einsatzkraft am Seil',
    'Stretcher with bridle': 'Trage mit Anschlagspinne',
    Stretcher: 'Trage', 'Stretcher with two hangers': 'Trage mit zwei Aufhängungen', 'Stretcher, from above': 'Trage, von oben', 'Rescue sled with handles': 'Akja',
    'Patient in a rescue bag': 'Patient im Bergesack', 'Patient in a rescue triangle': 'Patient im Bergedreieck', 'Patient in a rescue sling': 'Patient in der Rettungsschlinge',
    'Person, sitting': 'Person, sitzend', 'Person, lying': 'Person, liegend', 'Person, crawling': 'Person, kriechend',
    Spineboard: 'Spineboard', 'Scoop stretcher': 'Schaufeltrage', 'Vacuum mattress': 'Vakuummatratze',
    'Stretcher, vertical': 'Trage, senkrecht',
    'Stretcher with bridle, inclined': 'Trage mit Anschlagspinne, schräg',
    Load: 'Last',
    'Rope bag': 'Seilsack',
    Drill: 'Bohrmaschine',
    'Radio node': 'Funkknoten',
  },
}

/** An equipment name in `lang`; names it does not know, such as products, stay as they are. */
export const gearIn = (lang: Lang, name: string): string => GEAR[lang]?.[name] ?? name
export const gearWordsKnown = (lang: Lang) => Object.keys(GEAR[lang] ?? {})
