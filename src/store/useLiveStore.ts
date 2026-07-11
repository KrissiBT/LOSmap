import { create } from 'zustand'
import { fetchLiveNodes, type LiveNode } from '../live/liveNodes'

type LiveStatus = 'idle' | 'loading' | 'ok' | 'error'

interface LiveState {
  nodes: LiveNode[]
  status: LiveStatus
  fetchedAt: string | null
  error: string | null
  refresh(): Promise<void>
  /** Fetch once on first enable; later calls are no-ops unless refresh() is used. */
  ensureLoaded(): void
}

export const useLiveStore = create<LiveState>()((set, get) => ({
  nodes: [],
  status: 'idle',
  fetchedAt: null,
  error: null,

  async refresh() {
    set({ status: 'loading', error: null })
    try {
      const { nodes, fetchedAt } = await fetchLiveNodes()
      set({ nodes, fetchedAt, status: 'ok' })
    } catch (err) {
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    }
  },

  ensureLoaded() {
    if (get().status === 'idle') void get().refresh()
  },
}))
