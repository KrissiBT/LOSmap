import { currentPlan, usePlanStore } from '../store/usePlanStore'
import { validatePlan } from './exportImport'

const KEY = 'losmap:plan:v1'
const BACKUP_KEY = 'losmap:plan:backup'
const SAVE_DEBOUNCE_MS = 500

export function initPersistence(): () => void {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const plan = validatePlan(JSON.parse(raw))
      usePlanStore.setState({ planName: plan.name, nodes: plan.nodes, settings: plan.settings })
    }
  } catch (err) {
    // Preserve the unreadable payload rather than destroying it.
    const raw = localStorage.getItem(KEY)
    if (raw) localStorage.setItem(BACKUP_KEY, raw)
    console.warn('LOSmap: could not restore saved plan, kept a backup', err)
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const unsub = usePlanStore.subscribe((s, prev) => {
    if (s.nodes === prev.nodes && s.settings === prev.settings && s.planName === prev.planName) {
      return
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(currentPlan()))
      } catch (err) {
        console.warn('LOSmap: autosave failed', err)
      }
    }, SAVE_DEBOUNCE_MS)
  })
  return () => {
    unsub()
    clearTimeout(timer)
  }
}
