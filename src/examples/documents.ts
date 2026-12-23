import type { Block, Doc, Library } from '../model/documents'
import type { Design, Words } from '../model/types'

/**
 * Our own sample documents. They follow no publication, so every build contains them. Each is a bundle: the document,
 * the notices it includes and the designs it shows. Opening one copies the bundle (`copyOfBundle`).
 */
export interface OwnDocExample { id: string; root: string; lib: Library }

const w = (en: string, de: string): Words => ({ en, de })
const EXAMPLE = w('Example document. Not operational guidance.', 'Beispieldokument. Keine Einsatzanweisung.')
const meta: Doc['meta'] = { author: 'RopeCanvas example', revision: '', status: 'draft', approvedBy: '', validFrom: '', organisation: '' }
const doc = (id: string, kind: Doc['kind'], title: Words, blocks: Block[]): Doc =>
  ({ id, kind, title, languages: ['en', 'de'], topic: 'Hauling and lowering', blocks, meta, updated: 0 })

/** German for a design: its title, notes and steps in order, and the words in its drawing by their English wording. */
function inGerman(d: Design, title: string, steps: [title: string, text: string][], items: Record<string, string>): Design {
  const de: Record<string, string> = { title, notes: 'Beispielzeichnung. Keine Einsatzanweisung.' }
  d.steps.forEach((s, i) => {
    const [t, x] = steps[i] ?? []
    if (t) de[`${s.id}.title`] = t
    if (x) de[`${s.id}.text`] = x
  })
  for (const [en, word] of Object.entries(items)) de[`text:${en}`] = word
  return { ...d, translations: { ...d.translations, de } }
}

/** The designs the documents show, by example id. */
export interface Drawings { zRig: Design; tripod: Design; dropLoop: Design }

export function ownDocExamples(drawings: Drawings): OwnDocExample[] {
  const zRig = inGerman(drawings.zRig, '3:1-Flaschenzug über eine Kante', [
    ['System aufbauen', 'Den Anschlag bauen und die Seilrolle mit Rücklaufsperre einhängen.\nDas Hauptseil über die Kantenrolle führen.\nDie Seilklemme nahe der Kante setzen und die Laufrolle einlegen.'],
    ['Ziehen', 'Das Zugteam zieht auf Kommando. Die Laufrolle bewegt sich zum Anschlag, und die Trage steigt.'],
    ['Umsetzen', 'Die Seilrolle mit Rücklaufsperre hält die Last. Die Seilklemme zurück an die Kante schieben, dann weiter ziehen.'],
  ], { 'Progress capture': 'Rücklaufsperre', 'STRETCHER ATTACHED': 'TRAGE EINGEHÄNGT', PULL: 'ZIEHEN', 'STRETCHER CLEAR': 'TRAGE FREI', RESET: 'UMSETZEN' })
  const tripod = inGerman(drawings.tripod, 'Ablassen vom Dreibein an zwei Seilen', [
    ['Beide Seile belasten', 'Jedes Seil hat eine eigene Seilrolle, einen eigenen Anschlag, ein eigenes Abseilgerät und eine eigene Bedienperson.\nDie Einsatzkraft setzt sich über dem Schacht in die Seile. Beide Bedienpersonen halten.'],
    ['Ablassen', 'Die Bedienperson am Hauptseil lässt gleichmäßig ab. Das zweite Seil wird ohne Schlappseil nachgegeben.'],
  ], { 'Main rope': 'Hauptseil', 'Second rope': 'Zweites Seil' })
  const dropLoop = inGerman(drawings.dropLoop, '2:1-Flaschenzug mit abgelassener Schlaufe', [
    ['Schlaufe ablassen', 'Das Seilende am Anschlag fixieren. Den anderen Strang durch eine Seilrolle mit Rücklaufsperre führen.\nDie Schlaufe mit einer Seilrolle darin ablassen.'],
    ['Last einhängen', 'Die Hilfsperson hängt die Seilrolle an der Trage ein. Kein Seilende muss die Last erreichen.'],
    ['Ziehen', 'Zwei Stränge tragen die Last. Für 1 m Hub kommen 2 m Seil herein. Die Seilrolle mit Rücklaufsperre hält zwischen den Zügen.'],
  ], { PULL: 'ZIEHEN' })
  const [rig, haul, reset] = zRig.steps

  const lowering = doc('example-tripod-notice', 'notice', w('Lowering from a tripod', 'Ablassen vom Dreibein'), [
    { type: 'paragraph', id: 'intro', text: w(
      'A rescuer is lowered into a shaft from a tripod on two ropes. Each rope runs from its own anchor through a descender and over its own pulley on the tripod head.',
      'Eine Einsatzkraft wird an zwei Seilen von einem Dreibein in einen Schacht abgelassen. Jedes Seil läuft von einem eigenen Anschlag durch ein Abseilgerät und über eine eigene Seilrolle am Dreibeinkopf.') },
    { type: 'callout', id: 'example', tone: 'note', text: EXAMPLE },
    { type: 'method', id: 'method', design: tripod.id },
    { type: 'equipment', id: 'equipment' },
  ])

  // These two are shown only in the handbook, which says it is an example.
  const haulNotice = doc('example-z-rig-notice', 'notice', w('3:1 haul over an edge', '3:1-Flaschenzug über eine Kante'), [
    { type: 'paragraph', id: 'intro', text: w(
      'Three strands pull on the travelling pulley, so the haul team takes in about 3 m of rope for every metre the stretcher rises. [[ref:rig]] shows the system rigged at the edge.',
      'Drei Stränge ziehen an der Laufrolle: Für jeden Meter, den die Trage steigt, holt das Zugteam etwa 3 m Seil ein. [[ref:rig]] zeigt das an der Kante aufgebaute System.') },
    { type: 'figure', id: 'rig', ref: { design: zRig.id, step: rig.id }, caption: {} },
    { type: 'heading', id: 'cycle', level: 2, text: w('Hauling and resetting', 'Ziehen und Umsetzen') },
    { type: 'paragraph', id: 'cycle-text', text: w(
      'A pull ends when the travelling pulley reaches the anchor. The progress-capture pulley then holds the load while the rope clamp goes back to the edge ([[ref:cycle-figures]]).',
      'Ein Zug endet, wenn die Laufrolle den Anschlag erreicht. Dann hält die Seilrolle mit Rücklaufsperre die Last, während die Seilklemme zurück an die Kante kommt ([[ref:cycle-figures]]).') },
    { type: 'compare', id: 'cycle-figures', figures: [{ ref: { design: zRig.id, step: haul.id }, caption: {} }, { ref: { design: zRig.id, step: reset.id }, caption: {} }] },
    { type: 'heading', id: 'forces', level: 2, text: w('Forces while holding', 'Kräfte beim Halten') },
    { type: 'paragraph', id: 'forces-text', text: w(
      'With the stretcher and the attendant on the rope, the team holds about a third of their weight. The edge roller carries the most, as the rope turns there with its whole tension ([[ref:forces-figure]]).',
      'Hängen Trage und Begleitperson am Seil, hält das Zugteam etwa ein Drittel ihres Gewichts. Am meisten trägt die Kantenrolle, denn dort wird das Seil mit seiner ganzen Spannung umgelenkt ([[ref:forces-figure]]).') },
    { type: 'figure', id: 'forces-figure', ref: { design: zRig.id, step: haul.id }, caption: w('Forces while the team holds', 'Kräfte, während das Zugteam hält'), loads: 'drawn' },
  ])

  const loopNotice = doc('example-drop-loop-notice', 'notice', w('2:1 haul with a dropped loop', '2:1-Flaschenzug mit abgelassener Schlaufe'), [
    { type: 'paragraph', id: 'intro', text: w(
      'When no rope end can reach the load, a loop with a pulley in it is lowered instead, and the helper below clips the pulley to the stretcher.',
      'Wenn kein Seilende die Last erreicht, wird stattdessen eine Schlaufe mit einer Seilrolle darin abgelassen, und die Hilfsperson unten hängt die Seilrolle an der Trage ein.') },
    { type: 'method', id: 'method', design: dropLoop.id },
  ])

  const term = (en: [string, string], de: [string, string]) => ({ term: w(en[0], de[0]), text: w(en[1], de[1]) })
  const handbook = doc('example-handbook', 'handbook', w('Hauling and lowering', 'Ziehen und Ablassen'), [
    { type: 'paragraph', id: 'intro', text: w(
      'This short handbook puts three notices together as its chapters. Hauling over an edge is in [[ref:ch-haul]], lowering from a tripod in [[ref:ch-lower]].',
      'Dieses kurze Handbuch fasst drei Merkblätter als Kapitel zusammen. Das Ziehen über eine Kante steht in [[ref:ch-haul]], das Ablassen vom Dreibein in [[ref:ch-lower]].') },
    { type: 'callout', id: 'example', tone: 'note', text: EXAMPLE },
    { type: 'contents', id: 'contents' },
    { type: 'include', id: 'ch-haul', doc: haulNotice.id },
    { type: 'include', id: 'ch-loop', doc: loopNotice.id },
    { type: 'include', id: 'ch-lower', doc: lowering.id },
    { type: 'pageBreak', id: 'before-index' },
    { type: 'equipment', id: 'equipment' },
    { type: 'glossary', id: 'glossary', entries: [
      term(['Progress capture', 'A device that lets rope run one way only, so the load stays where it is between pulls.'], ['Rücklaufsperre', 'Ein Gerät, das das Seil nur in eine Richtung laufen lässt, sodass die Last zwischen den Zügen an ihrem Platz bleibt.']),
      term(['Travelling pulley', 'The pulley that moves with the rope clamp and gives the haul its advantage.'], ['Laufrolle', 'Die Seilrolle, die mit der Seilklemme wandert und dem Flaschenzug seine Übersetzung gibt.']),
      term(['Edge roller', 'Rollers at the edge that keep the rope off the rock.'], ['Kantenrolle', 'Rollen an der Kante, die das Seil vom Fels fernhalten.']),
      term(['Descender', 'A device that brakes the rope by friction, for lowering.'], ['Abseilgerät', 'Ein Gerät, das das Seil durch Reibung bremst, zum Ablassen.']),
    ] },
  ])

  const designs = [zRig, tripod, dropLoop]
  return [
    { id: 'example-tripod-notice', root: lowering.id, lib: { designs: [tripod], docs: [lowering], releases: [], pictures: [] } },
    { id: 'example-handbook', root: handbook.id, lib: { designs, docs: [handbook, haulNotice, loopNotice, lowering], releases: [], pictures: [] } },
  ]
}
