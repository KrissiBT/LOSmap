import { create } from 'zustand'
import { subscribeWithSelector } from 'zustand/middleware'

export type MapMode = 'select' | 'add-repeater' | 'add-client'
export type SidebarTab = 'nodes' | 'inspector' | 'settings'

interface UiState {
  mode: MapMode
  selectedNodeId: string | null
  selectedLinkKey: string | null
  /** public_key of a selected live (tracker) node. */
  selectedLiveKey: string | null
  sidebarTab: SidebarTab
  sidebarOpen: boolean
  demFileName: string | null
  setMode(mode: MapMode): void
  selectNode(id: string | null): void
  selectLink(key: string | null): void
  selectLive(key: string | null): void
  setSidebarTab(tab: SidebarTab): void
  setSidebarOpen(open: boolean): void
  setDemFileName(name: string | null): void
}

export const useUiStore = create<UiState>()(
  subscribeWithSelector((set) => ({
    mode: 'select',
    selectedNodeId: null,
    selectedLinkKey: null,
    selectedLiveKey: null,
    sidebarTab: 'nodes',
    sidebarOpen: true,
    demFileName: null,

    setMode(mode) {
      set({ mode })
    },

    selectNode(id) {
      set((s) => ({
        selectedNodeId: id,
        selectedLinkKey: id ? null : s.selectedLinkKey,
        selectedLiveKey: id ? null : s.selectedLiveKey,
        sidebarTab: id ? 'inspector' : s.sidebarTab,
      }))
    },

    selectLink(key) {
      set((s) => ({
        selectedLinkKey: key,
        selectedNodeId: key ? null : s.selectedNodeId,
        selectedLiveKey: key ? null : s.selectedLiveKey,
      }))
    },

    selectLive(key) {
      set((s) => ({
        selectedLiveKey: key,
        selectedNodeId: key ? null : s.selectedNodeId,
        selectedLinkKey: key ? null : s.selectedLinkKey,
        sidebarTab: key ? 'inspector' : s.sidebarTab,
      }))
    },

    setSidebarTab(tab) {
      set({ sidebarTab: tab })
    },

    setSidebarOpen(open) {
      set({ sidebarOpen: open })
    },

    setDemFileName(name) {
      set({ demFileName: name })
    },
  })),
)
