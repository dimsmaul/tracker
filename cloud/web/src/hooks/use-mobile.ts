import * as React from "react"

function useMedia(query: string) {
  const subscribe = React.useCallback(
    (change: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", change)
      return () => media.removeEventListener("change", change)
    },
    [query],
  )
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

export const useIsMobile = () => useMedia("(max-width: 767px)")

export const useIsNarrow = () => useMedia("(max-width: 1279px)")
