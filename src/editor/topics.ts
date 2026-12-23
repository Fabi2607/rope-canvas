import { getDocState, setDocState } from '../document/store'
import type { Doc } from '../model/documents'
import { topicFrom } from '../model/file-format'
import { amend } from '../model/history'
import type { Design } from '../model/types'
import { saveDesign, saveDoc } from '../storage/db'
import { getState, set } from './store'

/*
 * Filing under a topic. It changes nothing a reader sees, so it is no undo step, an approved document stays approved,
 * and the time of the last change stays. An open design or document is changed in its editor too, or that would save
 * the old topic over the new one, and so is the library an open document is exported from.
 */
const under = (topic: string) => <T extends { topic?: string }>(x: T): T => { const out = { ...x }; delete out.topic; return { ...out, ...topicFrom(topic) } }

function refile(id: string, put: <T extends { topic?: string }>(x: T) => T) {
  const open = getDocState()
  if (!open) return
  const each = <T extends { id: string; topic?: string }>(all: T[]) => (all.some((x) => x.id === id) ? all.map((x) => (x.id === id ? put(x) : x)) : all)
  setDocState({ lib: { ...open.lib, designs: each(open.lib.designs), docs: each(open.lib.docs) } })
}

export async function fileDesign(d: Design, topic: string): Promise<void> {
  const put = under(topic), { history } = getState()
  if (history.now.id === d.id) set({ history: amend(history, put), draft: null })
  await saveDesign(history.now.id === d.id ? getState().history.now : put(d))
  refile(d.id, put)
}

export async function fileDoc(d: Doc, topic: string): Promise<void> {
  const put = under(topic), open = getDocState()
  if (open?.history.now.id === d.id) { const history = amend(open.history, put); setDocState({ history }); await saveDoc(history.now) }
  else { await saveDoc(put(d)); refile(d.id, put) }
}
