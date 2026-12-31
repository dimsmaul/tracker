import { Monitor, Moon, Sun } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const THEMES = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
]

const subscribe = (change: () => void) => {
  window.addEventListener('themechange', change)
  window.addEventListener('storage', change)
  return () => {
    window.removeEventListener('themechange', change)
    window.removeEventListener('storage', change)
  }
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => localStorage.getItem('theme') ?? 'system')
  const choose = (next: string) => {
    localStorage.setItem('theme', next)
    window.dispatchEvent(new Event('themechange'))
  }
  return [theme, choose] as const
}

export function ThemeItems() {
  const [theme, choose] = useTheme()
  return (
    <DropdownMenuRadioGroup value={theme} onValueChange={choose}>
      {THEMES.map(({ id, label, icon: Icon }) => (
        <DropdownMenuRadioItem key={id} value={id}>
          <Icon />
          {label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function ThemeMenu() {
  const [open, setOpen] = useState(false)
  const [theme] = useTheme()
  const Current = THEMES.find((item) => item.id === theme)?.icon ?? Monitor
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label="Theme">
          <Current />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <ThemeItems />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
