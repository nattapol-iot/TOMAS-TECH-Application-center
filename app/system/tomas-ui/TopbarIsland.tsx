"use client";

import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  NamedIcon,
  Popover,
  PopoverContent,
  PopoverTrigger,
  TooltipHint,
} from "@tomas-tc/ui";
import { useState } from "react";
import { TomasUi } from "./TomasUi";
import type { TopbarIslandProps } from "./shell-controls.types";

export function TopbarIsland({
  sidebarCollapsed,
  toggleLabel,
  onToggleSidebar,
  language,
  languages,
  languageLabel,
  onLanguageChange,
  helpLabel,
  manualLabel,
  guidesLabel,
  copyLinkLabel,
  reportProblemLabel,
  issuesLabel,
  downloadsLabel,
  onOpenManual,
  onOpenGuides,
  onCopyLink,
  onReportProblem,
  onOpenIssues,
  onOpenDownloads,
  notificationsLabel,
  unreadCount,
  unreadLabel,
  markAllReadLabel,
  emptyNotificationsLabel,
  notifications,
  onOpenNotifications,
  onMarkAllRead,
  onSelectNotification,
}: TopbarIslandProps) {
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <TomasUi className="flex w-full items-center gap-2">
      <TooltipHint label={toggleLabel}>
        <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={toggleLabel} aria-expanded={!sidebarCollapsed} onClick={onToggleSidebar}>
          <NamedIcon name="panel-left" className="size-4" />
        </Button>
      </TooltipHint>

      <div className="ml-auto flex items-center gap-1.5">
        <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5" role="group" aria-label={languageLabel}>
          {languages.map((code) => (
            <Button
              key={code}
              type="button"
              size="xs"
              variant={language === code ? "secondary" : "ghost"}
              className={language === code ? "h-6 px-2 text-xs font-semibold text-primary" : "h-6 px-2 text-xs text-muted-foreground"}
              aria-pressed={language === code}
              onClick={() => onLanguageChange(code)}
            >
              {code}
            </Button>
          ))}
        </div>

        <DropdownMenu>
          <TooltipHint label={helpLabel}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="size-8" data-guide="nav.help" aria-label={helpLabel}>
                <NamedIcon name="circle-help" className="size-4" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipHint>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem className="text-xs" data-guide="nav.manual" onSelect={onOpenManual}>
              <NamedIcon name="book-open" className="size-4" />
              {manualLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" onSelect={onOpenGuides}>
              <NamedIcon name="play" className="size-4" />
              {guidesLabel}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs" onSelect={onCopyLink}>
              <NamedIcon name="link" className="size-4" />
              {copyLinkLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" data-guide="topbar.report" onSelect={onReportProblem}>
              <NamedIcon name="inbox" className="size-4" />
              {reportProblemLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" data-guide="nav.support" onSelect={onOpenIssues}>
              <NamedIcon name="inbox" className="size-4" />
              {issuesLabel}
            </DropdownMenuItem>
            {downloadsLabel && onOpenDownloads ? (
              <DropdownMenuItem className="text-xs" onSelect={onOpenDownloads}>
                <NamedIcon name="download" className="size-4" />
                {downloadsLabel}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover
          open={notifOpen}
          onOpenChange={(open) => {
            setNotifOpen(open);
            if (open) onOpenNotifications();
          }}
        >
          <TooltipHint label={notificationsLabel}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="relative size-8" aria-label={notificationsLabel}>
                <NamedIcon name="bell" className="size-4" />
                {unreadCount > 0 ? (
                  <Badge variant="destructive" className="pointer-events-none absolute -top-0.5 -right-0.5 h-4 min-w-4 justify-center rounded-full px-1 text-[10px] leading-none">
                    {Math.min(99, unreadCount)}
                  </Badge>
                ) : null}
              </Button>
            </PopoverTrigger>
          </TooltipHint>
          <PopoverContent
            align="end"
            collisionPadding={8}
            className="flex max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[var(--radix-popover-content-available-width)] flex-col overflow-hidden p-0"
          >
            <div className="flex shrink-0 items-center justify-between border-b px-3 py-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold">{notificationsLabel}</div>
                <div className="text-[11px] text-muted-foreground">
                  {unreadCount} {unreadLabel}
                </div>
              </div>
              <Button type="button" variant="ghost" size="xs" disabled={!unreadCount} onClick={onMarkAllRead}>
                {markAllReadLabel}
              </Button>
            </div>
            {notifications.length ? (
              <div data-slot="topbar-notification-list" className="min-h-0 max-h-80 divide-y overflow-x-hidden overflow-y-auto overscroll-contain">
                {notifications.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={
                      row.isRead
                        ? "flex w-full items-start gap-2.5 px-3 py-2.5 text-left text-xs hover:bg-accent"
                        : "flex w-full items-start gap-2.5 bg-primary/5 px-3 py-2.5 text-left text-xs hover:bg-accent"
                    }
                    onClick={() => {
                      setNotifOpen(false);
                      onSelectNotification(row.key);
                    }}
                  >
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <NamedIcon name={row.isMaterial ? "package" : "bell"} className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{row.title}</span>
                      {row.detail ? <span className="block line-clamp-2 text-[11px] text-muted-foreground [overflow-wrap:anywhere]">{row.detail}</span> : null}
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">{row.time}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5 py-6 text-xs text-muted-foreground">
                <NamedIcon name="check-circle-2" className="size-5 text-muted-foreground/70" />
                <span>{emptyNotificationsLabel}</span>
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </TomasUi>
  );
}
