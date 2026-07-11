import { elevationService } from './ElevationProvider'
import { terrariumProvider } from './terrariumProvider'
import { localDemProvider } from './localDemProvider'

export function initElevation(): void {
  refreshProviderChain()
}

/** Local DEM (when loaded) takes priority; terrarium answers everything else. */
export function refreshProviderChain(): void {
  elevationService.setProviders(
    localDemProvider.isLoaded ? [localDemProvider, terrariumProvider] : [terrariumProvider],
  )
}

export { elevationService } from './ElevationProvider'
