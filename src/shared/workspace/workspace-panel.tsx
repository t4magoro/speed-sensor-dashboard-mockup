import { useId, type ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function WorkspacePanel({ title, description, actions, className, bodyClassName, children }: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  const titleId = useId()

  return <Card role="region" aria-labelledby={titleId} className={cn('min-w-0 gap-0 rounded-xl py-0 shadow-none', className)}>
    <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="grid min-w-0 gap-1">
        <CardTitle><h2 id={titleId} className="text-base leading-snug font-semibold tracking-tight">{title}</h2></CardTitle>
        {description && <CardDescription className="text-xs leading-relaxed sm:text-sm">{description}</CardDescription>}
      </div>
      {actions}
    </CardHeader>
    <CardContent className={cn('min-w-0 px-4 pb-4 sm:px-5 sm:pb-5', bodyClassName)}>{children}</CardContent>
  </Card>
}
