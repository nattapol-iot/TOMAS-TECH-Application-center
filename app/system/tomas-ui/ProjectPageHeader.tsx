"use client";
/*
 * The head of a project's page (task doc 5.2), on @tomas-tc/ui (owner 2026-11-25: "ใช้ Componance UI @tomas-tc/ui เป็นหลัก"):
 * back to the list, the number and name with the plan's health, the details (customer and main facts), the tabs, the
 * stage menu, Edit project and More, on one row. Everything it opens (Edit project, members, close, end user, delete) is the app's own
 * dialog, rendered by ProjectPage outside this island.
 */
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, NamedIcon, Tabs, TabsList, TabsTrigger } from "@tomas-tc/ui";
import type { ReactNode } from "react";
import { TONE_BADGE, type KitTone } from "./tones";
import { TomasUi } from "./TomasUi";

export type ProjectHeaderAction = { key: string; label: string; danger?: boolean; onSelect: () => void };

export type ProjectPageHeaderProps<Tab extends string> = {
  backLabel: string;
  onBack: () => void;
  title: string;
  health: { label: string; tone: KitTone };
  customer: string;
  stage: { label: string; menuLabel: string; busy: boolean; options: { value: string; label: string; onSelect: () => void }[] } | null;
  edit: { label: string; onSelect: () => void } | null;
  more: { label: string; actions: ProjectHeaderAction[] };
  detailsLabel: string;
  facts: { label: string; value: ReactNode }[];
  tabs: { id: Tab; label: string; guide?: string }[];
  activeTab: Tab;
  onTab: (tab: Tab) => void;
};

export function ProjectPageHeader<Tab extends string>(props: ProjectPageHeaderProps<Tab>) {
  /*
   * One row (owner 2026-12-09, "อยากลดพื้นที่ตรงนี้ลงไปอีก"): back, the title with its health and the details, the tabs,
   * then the buttons. The title starts from nothing and takes the room that is left, cut with an ellipsis, so a long
   * name never pushes the tabs or the buttons down a line; the full name and the customer are in its tooltip and in the
   * details. On a narrow window the tabs and the buttons wrap below, as one row each.
   */
  const fullTitle = props.customer ? `${props.title}\n${props.customer}` : props.title;
  return (
    <TomasUi className="project-page-head">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-guide="projectPage.header">
        <div className="flex min-w-0 flex-[1_1_0] basis-0 items-center gap-2" style={{ minWidth: "12rem" }}>
          <Button variant="ghost" size="sm" aria-label={props.backLabel} title={props.backLabel} onClick={props.onBack}>
            <NamedIcon name="chevron-left" />
          </Button>
          <h1 className="min-w-0 truncate text-base font-semibold leading-tight text-foreground" title={fullTitle}>
            {props.title}
          </h1>
          <Badge variant="outline" className={`shrink-0 ${TONE_BADGE[props.health.tone]}`}>
            {props.health.label}
          </Badge>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="shrink-0" aria-label={props.detailsLabel} title={props.detailsLabel} data-guide="projectPage.facts">
                <NamedIcon name="info" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-[min(32rem,90vw)] p-3">
              {props.customer ? <p className="mb-2 text-sm text-muted-foreground">{props.customer}</p> : null}
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2">
                {props.facts.map((fact) => (
                  <div key={fact.label} className="grid gap-0.5">
                    <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                    <dd className="text-sm font-medium text-foreground">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Tabs value={props.activeTab} onValueChange={(value) => props.onTab(value as Tab)} className="shrink-0">
          <TabsList className="h-auto max-w-full flex-wrap">
            {props.tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} data-tab={tab.id} data-guide={tab.guide}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
          {props.stage ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={props.stage.busy} aria-label={props.stage.menuLabel} data-guide="projectPage.stage">
                  {props.stage.label}
                  <NamedIcon name="chevron-down" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {props.stage.options.map((option) => (
                  <DropdownMenuItem key={option.value} onSelect={option.onSelect}>
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {props.edit ? (
            <Button data-guide="projectPage.edit" onClick={props.edit.onSelect}>
              <NamedIcon name="pencil" />
              {props.edit.label}
            </Button>
          ) : null}
          {props.more.actions.length ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" data-guide="projectPage.more">
                  <NamedIcon name="ellipsis" />
                  {props.more.label}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {props.more.actions.map((action, index) => (
                  <div key={action.key}>
                    {action.danger && index > 0 ? <DropdownMenuSeparator /> : null}
                    <DropdownMenuItem variant={action.danger ? "destructive" : "default"} onSelect={action.onSelect}>
                      {action.label}
                    </DropdownMenuItem>
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
    </TomasUi>
  );
}
