"use client";
/*
 * The head of a project's page (task doc 5.2), on @tomas-tc/ui (owner 2026-11-25: "ใช้ Componance UI @tomas-tc/ui เป็นหลัก"):
 * back to the list, the number and name with the plan's health and the customer, the stage menu, Edit project and More,
 * the main facts, and the tabs. Everything it opens (Edit project, members, close, end user, delete) is the app's own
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
  facts: { label: string; value: ReactNode }[];
  tabs: { id: Tab; label: string; guide?: string }[];
  activeTab: Tab;
  onTab: (tab: Tab) => void;
};

export function ProjectPageHeader<Tab extends string>(props: ProjectPageHeaderProps<Tab>) {
  return (
    <TomasUi className="project-page-head">
      <div className="grid min-w-0 gap-4 rounded-lg border bg-card p-4" data-guide="projectPage.header">
        <div>
          <Button variant="outline" size="sm" onClick={props.onBack}>
            <NamedIcon name="chevron-left" />
            {props.backLabel}
          </Button>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="break-words text-xl font-semibold text-foreground">{props.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="outline" className={TONE_BADGE[props.health.tone]}>
                {props.health.label}
              </Badge>
              {props.customer ? <span className="break-words">{props.customer}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-md bg-muted/50 p-3 sm:grid-cols-4">
          {props.facts.map((fact) => (
            <div key={fact.label} className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">{fact.label}</dt>
              <dd className="text-sm font-medium text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <Tabs className="min-w-0 overflow-x-auto" value={props.activeTab} onValueChange={(value) => props.onTab(value as Tab)}>
          <TabsList className="w-max min-w-full justify-start">
            {props.tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} data-tab={tab.id} data-guide={tab.guide}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
    </TomasUi>
  );
}
