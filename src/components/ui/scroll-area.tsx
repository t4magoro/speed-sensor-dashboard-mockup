"use client"

import * as React from "react"
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

type ViewportProps = Omit<React.ComponentProps<typeof ScrollAreaPrimitive.Viewport>, "children"> & {
  "data-scroll-restoration-id"?: string
}

function ScrollArea({
  className,
  children,
  orientation = "vertical",
  type = "scroll",
  scrollHideDelay = 650,
  viewportProps,
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & {
  orientation?: "vertical" | "horizontal" | "both"
  viewportProps?: ViewportProps
}) {
  const { className: viewportClassName, ...viewport } = viewportProps ?? {}

  return (
    <ScrollAreaPrimitive.Root data-slot="scroll-area" type={type} scrollHideDelay={scrollHideDelay} className={cn("relative min-w-0", className)} {...props}>
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className={cn("size-full rounded-[inherit] focus-visible:outline-offset-[-2px]", orientation === "vertical" && "[&>div]:block!", viewportClassName)}
        {...viewport}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      {orientation !== "horizontal" && <ScrollBar />}
      {orientation !== "vertical" && <ScrollBar orientation="horizontal" />}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "z-10 flex touch-none select-none p-0.5",
        orientation === "vertical" ? "h-full w-2.5" : "h-2.5 flex-col",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb data-slot="scroll-area-thumb" className="relative flex-1 rounded-full bg-muted-foreground/50 hover:bg-muted-foreground/75" />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  )
}

export { ScrollArea, ScrollBar }
