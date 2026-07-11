import { useEffect } from 'react'
import MapView from './map/MapView'
import { initPersistence } from './persistence/localStore'
import { initLinkOrchestrator } from './store/useLinkStore'
import { usePlanStore } from './store/usePlanStore'
import { useUiStore } from './store/useUiStore'
import ProfilePanel from './ui/ProfilePanel'
import Sidebar from './ui/Sidebar'
import Toolbar from './ui/Toolbar'

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  )
}

export default function App() {
  useEffect(() => {
    const stopPersistence = initPersistence()
    const stopOrchestrator = initLinkOrchestrator()

    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return
      const ui = useUiStore.getState()
      switch (e.key) {
        case 'v':
        case 'V':
          ui.setMode('select')
          break
        case 'r':
        case 'R':
          ui.setMode('add-repeater')
          break
        case 'c':
        case 'C':
          ui.setMode('add-client')
          break
        case 'Escape':
          if (ui.selectedLinkKey) ui.selectLink(null)
          else if (ui.selectedNodeId) ui.selectNode(null)
          else if (ui.selectedLiveKey) ui.selectLive(null)
          else ui.setMode('select')
          break
        case 'Delete':
        case 'Backspace':
          if (ui.selectedNodeId) {
            usePlanStore.getState().removeNode(ui.selectedNodeId)
            ui.selectNode(null)
          }
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      stopPersistence()
      stopOrchestrator()
    }
  }, [])

  return (
    <div className="app">
      <MapView />
      <Toolbar />
      <Sidebar />
      <ProfilePanel />
    </div>
  )
}
