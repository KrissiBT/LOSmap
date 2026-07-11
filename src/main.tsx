import { createRoot } from 'react-dom/client'
import 'maplibre-gl/dist/maplibre-gl.css'
import './styles/app.css'
import App from './App'
import { elevationService, initElevation } from './elevation'

initElevation()

if (import.meta.env.DEV) {
  // Dev-only handles for driving the app from browser automation / the console.
  void Promise.all([
    import('./store/usePlanStore'),
    import('./store/useUiStore'),
    import('./store/useLinkStore'),
    import('./store/useLiveStore'),
    import('./map/mapBus'),
  ]).then(([plan, ui, links, live, bus]) => {
    ;(window as unknown as Record<string, unknown>).__losmap = {
      plan: plan.usePlanStore,
      ui: ui.useUiStore,
      links: links.useLinkStore,
      live: live.useLiveStore,
      getMap: bus.getMapInstance,
      elevation: elevationService,
    }
  })
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />)
