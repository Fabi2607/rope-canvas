import { DefaultType, NewMenuEntryCategory, Permission, addNewFileMenuEntry, registerFileAction } from '@nextcloud/files'

// Runs in Nextcloud's own Files app: opens project files with RopeCanvas, and offers a new drawing in the New menu.
declare const OC: { generateUrl: (path: string) => string }

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M19 58V28a13 13 0 0 1 26 0v30" fill="none" stroke="currentColor" stroke-width="6"/><circle cx="32" cy="28" r="8" fill="currentColor"/></svg>'
const go = (what: 'file' | 'folder', path: string) => location.assign(`${OC.generateUrl('/apps/ropecanvas/')}?${what}=${encodeURIComponent(path)}`)

registerFileAction({
  id: 'ropecanvas-open',
  displayName: () => 'Open in RopeCanvas',
  iconSvgInline: () => ICON,
  enabled: ({ nodes }) => nodes.length === 1 && nodes[0].basename.endsWith('.ropecanvas.json') && !!(nodes[0].permissions & Permission.READ),
  exec: async ({ nodes }) => { go('file', nodes[0].path); return null },
  default: DefaultType.DEFAULT,
  order: -100,
})
addNewFileMenuEntry({
  id: 'ropecanvas-new',
  displayName: 'New rope drawing',
  category: NewMenuEntryCategory.CreateNew,
  iconSvgInline: ICON,
  enabled: (folder) => !!(folder.permissions & Permission.CREATE),
  handler: (folder) => go('folder', folder.path),
  order: 50,
})
