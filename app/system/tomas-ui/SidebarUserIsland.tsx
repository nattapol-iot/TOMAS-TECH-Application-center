"use client";

import { DropdownMenuItem, NamedIcon, SidebarProvider, SidebarUserMenu } from "@tomas-tc/ui";
import { useState } from "react";
import { TomasUi } from "./TomasUi";
import type { SidebarUserIslandProps } from "./sidebar-user.types";

export function SidebarUserIsland({
  name,
  department,
  role,
  avatarUrl,
  collapsed,
  profileLabel,
  signatureLabel,
  manualLabel,
  guidesLabel,
  onProfile,
  onSignature,
  onManual,
  onGuides,
  onLogOut,
}: SidebarUserIslandProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const detail = [department, role].filter(Boolean).join(" · ");
  const avatar =
    avatarUrl && failedUrl !== avatarUrl ? (
      // eslint-disable-next-line @next/next/no-img-element -- authenticated binary proxy endpoint on the API origin
      <img src={avatarUrl} alt="" crossOrigin="use-credentials" className="size-full object-cover" onError={() => setFailedUrl(avatarUrl)} />
    ) : undefined;
  return (
    <TomasUi className="mt-auto">
      <SidebarProvider open={!collapsed} remember={false} className="min-h-0 w-full">
        <div data-state={collapsed ? "collapsed" : "expanded"} data-collapsible={collapsed ? "icon" : ""} className="group peer w-full border-t border-[var(--sidebar-border)] p-2">
          <SidebarUserMenu name={name} subtitle={detail} detail={detail} avatar={avatar} onLogOut={onLogOut}>
            <DropdownMenuItem className="text-xs" onSelect={onProfile}>
              <NamedIcon name="user" className="size-4" />
              {profileLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" onSelect={onSignature}>
              <NamedIcon name="pen-line" className="size-4" />
              {signatureLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" onSelect={onManual}>
              <NamedIcon name="book-open" className="size-4" />
              {manualLabel}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-xs" onSelect={onGuides}>
              <NamedIcon name="play" className="size-4" />
              {guidesLabel}
            </DropdownMenuItem>
          </SidebarUserMenu>
        </div>
      </SidebarProvider>
    </TomasUi>
  );
}
