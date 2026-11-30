"use client";

import { useEffect, useState } from "react";
import type { MenuAccessRule, MenuAccessSettings as Settings, MenuAudience } from "../../../backend-node/src/menu-access-model";
import { ApiClientError, apiRequest } from "../api-client";
import { useT } from "../i18n";
import { Panel } from "../ui";
import { failureDialog } from "./form-bubbles";
import "./menu-access.css";

export type MenuAccessOption = { view: string; label: string; group?: string };
const ANY_AUDIENCE: MenuAudience = { teams: [], levels: [] };
const API = "/api/v1/admin/menu-access";

function MenuAudienceField({
  label,
  anyLabel,
  guide,
  options,
  selected,
  onChange,
}: {
  label: string;
  anyLabel: string;
  guide: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const t = useT();
  return (
    <fieldset className="menu-access-audience" data-guide={guide}>
      <legend>{t(label)}</legend>
      <div className="menu-access-choices">
        <label className="checkbox-row">
          <input type="checkbox" checked={selected.length === 0} disabled={selected.length === 0} onChange={() => onChange([])} />
          {t(anyLabel)}
        </label>
        {[...new Set([...options, ...selected])].map((value) => (
          <label className="checkbox-row" key={value}>
            <input type="checkbox" checked={selected.includes(value)} onChange={(event) => onChange(event.target.checked ? [...selected, value].sort() : selected.filter((item) => item !== value))} />
            {value}
          </label>
        ))}
        {options.length === 0 && selected.length === 0 ? <p className="muted">{t("MenuAccess.noneAvailable")}</p> : null}
      </div>
    </fieldset>
  );
}

export function MenuAccessSettings({ menus, notify, refreshBootstrap }: { menus: readonly MenuAccessOption[]; notify: (message: string) => void; refreshBootstrap: () => Promise<void> }) {
  const t = useT();
  const [data, setData] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadVersion, setLoadVersion] = useState(0);
  const [view, setView] = useState(menus[0]?.view ?? "");
  const [drafts, setDrafts] = useState<Record<string, MenuAudience>>({});
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    let active = true;
    void apiRequest<Settings>(API).then(
      (settings) => {
        if (active) setData(settings);
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [loadVersion]);
  const rules = new Map(data?.rules.map((rule) => [rule.view, rule]));
  const saved = rules.get(view);
  const draft = drafts[view] ?? saved ?? ANY_AUDIENCE;
  const groups = [...new Set(menus.map((menu) => menu.group))];
  const dirty = JSON.stringify(draft.teams) !== JSON.stringify(saved?.teams ?? []) || JSON.stringify(draft.levels) !== JSON.stringify(saved?.levels ?? []);
  const change = (next: MenuAudience) => setDrafts((current) => ({ ...current, [view]: { teams: next.teams, levels: next.levels } }));
  const reload = () => {
    setData(null);
    setLoadError(false);
    setConflict(false);
    setDrafts({});
    setLoadVersion((version) => version + 1);
  };
  const save = async () => {
    if (!data || !view || !dirty || saving || conflict) return;
    setSaving(true);
    try {
      const rule = await apiRequest<MenuAccessRule>(`${API}/${encodeURIComponent(view)}`, {
        method: "PUT",
        body: JSON.stringify({ teams: draft.teams, levels: draft.levels, rowVersion: saved?.rowVersion ?? null }),
      });
      setData({ ...data, rules: [...data.rules.filter((item) => item.view !== view), rule] });
      setDrafts((current) => {
        const next = { ...current };
        delete next[view];
        return next;
      });
      notify(t("MenuAccess.saved"));
      await refreshBootstrap();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 409) setConflict(true);
      else void failureDialog(error instanceof Error ? error.message : t("MenuAccess.reload"), t("MenuAccess.tab"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel title="MenuAccess.tab" subtitle="MenuAccess.description">
      {data ? (
        <form
          noValidate
          className="menu-access-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="field" data-guide="access.menu">
            <span>{t("MenuAccess.menu")}</span>
            <select value={view} disabled={saving} onChange={(event) => setView(event.target.value)}>
              {groups.map((group) => (
                <optgroup key={group ?? "main"} label={t(group ?? "MenuAccess.homeGroup")}>
                  {menus
                    .filter((menu) => menu.group === group)
                    .map((menu) => {
                      const rule = rules.get(menu.view);
                      const restricted = !!(rule?.teams.length || rule?.levels.length);
                      return (
                        <option key={menu.view} value={menu.view}>
                          {t(menu.label)}
                          {restricted ? ` · ${t("MenuAccess.restricted")}` : ""}
                        </option>
                      );
                    })}
                </optgroup>
              ))}
            </select>
          </label>
          <fieldset className="menu-access-fields form-grid two" disabled={saving}>
            <MenuAudienceField
              label="MenuAccess.teams"
              anyLabel="MenuAccess.anyTeam"
              guide="access.teams"
              options={data.teams}
              selected={draft.teams}
              onChange={(teams) => change({ ...draft, teams })}
            />
            <MenuAudienceField
              label="MenuAccess.levels"
              anyLabel="MenuAccess.anyLevel"
              guide="access.levels"
              options={data.levels}
              selected={draft.levels}
              onChange={(levels) => change({ ...draft, levels })}
            />
          </fieldset>
          {conflict ? <p role="alert">{t("MenuAccess.conflict")}</p> : <p className="muted">{t("MenuAccess.refresh")}</p>}
          <div className="menu-access-actions">
            <button type="submit" data-guide="access.save" className="btn primary" disabled={saving || !dirty || conflict}>
              {t("MenuAccess.save")}
            </button>
            <button type="button" className="btn ghost" disabled={saving || !(draft.teams.length || draft.levels.length)} onClick={() => change(ANY_AUDIENCE)}>
              {t("MenuAccess.restore")}
            </button>
            {conflict ? (
              <button type="button" className="btn ghost" onClick={reload}>
                {t("MenuAccess.reload")}
              </button>
            ) : null}
          </div>
        </form>
      ) : loadError ? (
        <button type="button" className="btn ghost" onClick={reload}>
          {t("MenuAccess.reload")}
        </button>
      ) : (
        <div role="status" className="empty">
          <span className="spinner" />
          {t("Loading…")}
        </div>
      )}
    </Panel>
  );
}
