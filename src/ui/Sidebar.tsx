import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { useLiveStore } from '../store/useLiveStore'
import { usePlanStore } from '../store/usePlanStore'
import { useUiStore, type SidebarTab } from '../store/useUiStore'
import ClientResults from './ClientResults'
import LiveNodeCard from './LiveNodeCard'
import NodeEditor from './NodeEditor'
import NodeList from './NodeList'
import SettingsPanel from './SettingsPanel'

const TABS: Array<{ id: SidebarTab; label: string }> = [
  { id: 'nodes', label: 'Nodes' },
  { id: 'inspector', label: 'Inspector' },
  { id: 'settings', label: 'Settings' },
]

function Inspector() {
  const selectedNodeId = useUiStore((s) => s.selectedNodeId)
  const selectedLinkKey = useUiStore((s) => s.selectedLinkKey)
  const selectedLiveKey = useUiStore((s) => s.selectedLiveKey)
  const node = usePlanStore((s) => s.nodes.find((n) => n.id === selectedNodeId))
  const liveNode = useLiveStore((s) =>
    selectedLiveKey ? s.nodes.find((n) => n.publicKey === selectedLiveKey) : undefined,
  )

  if (node) {
    return (
      <>
        <NodeEditor node={node} />
        {node.kind === 'client' && (
          <>
            <h3>Line of sight to repeaters</h3>
            <ClientResults client={node} />
          </>
        )}
      </>
    )
  }
  if (liveNode) {
    return <LiveNodeCard node={liveNode} />
  }
  if (selectedLinkKey) {
    return <p className="muted">Link selected — see the profile panel at the bottom.</p>
  }
  return <p className="muted">Select a node or a link line on the map to inspect it.</p>
}

export default function Sidebar() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen)
  const setSidebarOpen = useUiStore((s) => s.setSidebarOpen)
  const sidebarTab = useUiStore((s) => s.sidebarTab)
  const setSidebarTab = useUiStore((s) => s.setSidebarTab)
  const nodeCount = usePlanStore((s) => s.nodes.length)

  if (!sidebarOpen) {
    return (
      <button className="sidebar-reopen" title="Open panel" onClick={() => setSidebarOpen(true)}>
        <PanelRightOpen size={18} />
      </button>
    )
  }

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <span className="app-title">LOSmap</span>
        <span className="muted small">{nodeCount} nodes</span>
        <button className="icon-btn" title="Collapse panel" onClick={() => setSidebarOpen(false)}>
          <PanelRightClose size={16} />
        </button>
      </div>
      <div className="tab-row">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${sidebarTab === t.id ? 'active' : ''}`}
            onClick={() => setSidebarTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="sidebar-content">
        {sidebarTab === 'nodes' && <NodeList />}
        {sidebarTab === 'inspector' && <Inspector />}
        {sidebarTab === 'settings' && <SettingsPanel />}
      </div>
    </div>
  )
}
