import { ArrowLeft } from 'lucide-react'
import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export const FORM_DIALOG = 'flex max-h-[90svh] flex-col gap-0 overflow-hidden p-0'

export function FormBody({
  title,
  description,
  back,
  onSubmit,
  footer,
  children,
}: {
  title: string
  description: string
  back?: () => void
  onSubmit?: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit?.()
  }
  const Wrapper = onSubmit ? 'form' : 'div'
  return (
    <Wrapper onSubmit={onSubmit && submit} className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="border-b p-4 pr-12 text-left">
        {back && (
          <Button type="button" variant="ghost" size="sm" className="-ml-2 w-fit" onClick={back}>
            <ArrowLeft />
            Back
          </Button>
        )}
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
      <DialogFooter className="m-0 flex-row justify-end border-t p-4">{footer}</DialogFooter>
    </Wrapper>
  )
}
