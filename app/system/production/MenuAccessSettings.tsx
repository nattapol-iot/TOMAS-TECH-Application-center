"use client";

import { useEffect, useId, useState } from "react";
import type { MenuAccessRule, MenuAccessSettings as Settings, MenuAudience } from "../../../backend-node/src/menu-access-model";
import { ApiClientError, apiRequest } from "../api-client";
import { useT } from "../i18n";
import { Modal, Panel, SearchInput, Toolbar } from "../ui";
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
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<MenuAccessOption | null>(null);
  const [changes, setChanges] = useState<MenuAudience | null>(null);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const formId = useId();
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
  const saved = editing ? rules.get(editing.view) : undefined;
  const draft = changes ?? saved ?? ANY_AUDIENCE;
  const query = search.trim().toLocaleLowerCase();
  const rows = menus
    .map((menu) => ({ menu, label: t(menu.label), group: t(menu.group ?? "MenuAccess.homeGroup") }))
    .filter(({ label, group }) => `${label} ${group}`.toLocaleLowerCase().includes(query));
  const dirty = JSON.stringify(draft.teams) !== JSON.stringify(saved?.teams ?? []) || JSON.stringify(draft.levels) !== JSON.stringify(saved?.levels ?? []);
  const openEditor = (menu: MenuAccessOption) => {
    setChanges(null);
    setConflict(false);
    setEditing(menu);
  };
  const reload = () => {
    setData(null);
    setLoadError(false);
    setConflict(false);
    setChanges(null);
    setLoadVersion((version) => version + 1);
  };
  const save = async () => {
    if (!data || !editing || !dirty || saving || conflict) return;
    const { view } = editing;
    setSaving(true);
    try {
      const rule = await apiRequest<MenuAccessRule>(`${API}/${encodeURIComponent(view)}`, {
        method: "PUT",
        body: JSON.stringify({ teams: draft.teams, levels: draft.levels, rowVersion: saved?.rowVersion ?? null }),
      });
      setData({ ...data, rules: [...data.rules.filter((item) => item.view !== view), rule] });
      setEditing(null);
      notify(t("MenuAccess.saved"));
      void refreshBootstrap().catch(() => notify(t("MenuAccess.refresh")));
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
        <>
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="MenuAccess.search" />
          </Toolbar>
          <div className="table-wrap" data-guide="access.menu">
            <table className="menu-access-table" aria-label={t("MenuAccess.tab")}>
              <thead>
                <tr>
                  <th scope="col">{t("MenuAccess.menu")}</th>
                  <th scope="col">{t("MenuAccess.teams")}</th>
                  <th scope="col">{t("MenuAccess.levels")}</th>
                  <th scope="col" className="menu-access-edit-column">
                    {t("Actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ menu, label, group }) => {
                  const rule = rules.get(menu.view);
                  return (
                    <tr key={menu.view}>
                      <td className="wrap">
                        <strong>{label}</strong>
                        <div className="muted">{group}</div>
                      </td>
                      <td className="wrap">{rule?.teams.join(", ") || t("MenuAccess.anyTeam")}</td>
                      <td className="wrap">{rule?.levels.join(", ") || t("MenuAccess.anyLevel")}</td>
                      <td>
                        <button type="button" className="btn default sm" aria-label={`${t("Edit")} · ${label}`} onClick={() => openEditor(menu)}>
                          {t("Edit")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty">
                      {t("MenuAccess.noMatch")}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {editing ? (
            <Modal
              title="MenuAccess.edit"
              subtitle={t(editing.label)}
              onClose={() => {
                if (!saving) setEditing(null);
              }}
              footer={
                <>
                  <button type="button" className="btn ghost" disabled={saving} onClick={() => setEditing(null)}>
                    {t("Cancel")}
                  </button>
                  <button type="submit" form={formId} data-guide="access.save" className="btn primary" disabled={saving || !dirty || conflict}>
                    {t("MenuAccess.save")}
                  </button>
                </>
              }
            >
              <form
                id={formId}
                noValidate
                className="menu-access-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <fieldset className="menu-access-fields form-grid two" disabled={saving}>
                  <MenuAudienceField
                    label="MenuAccess.teams"
                    anyLabel="MenuAccess.anyTeam"
                    guide="access.teams"
                    options={data.teams}
                    selected={draft.teams}
                    onChange={(teams) => setChanges({ teams, levels: draft.levels })}
                  />
                  <MenuAudienceField
                    label="MenuAccess.levels"
                    anyLabel="MenuAccess.anyLevel"
                    guide="access.levels"
                    options={data.levels}
                    selected={draft.levels}
                    onChange={(levels) => setChanges({ teams: draft.teams, levels })}
                  />
                </fieldset>
                {conflict ? <p role="alert">{t("MenuAccess.conflict")}</p> : <p className="muted">{t("MenuAccess.refresh")}</p>}
                <div className="menu-access-actions">
                  <button type="button" className="btn ghost" disabled={saving || !(draft.teams.length || draft.levels.length)} onClick={() => setChanges(ANY_AUDIENCE)}>
                    {t("MenuAccess.restore")}
                  </button>
                  {conflict ? (
                    <button type="button" className="btn ghost" onClick={reload}>
                      {t("MenuAccess.reload")}
                    </button>
                  ) : null}
                </div>
              </form>
            </Modal>
          ) : null}
        </>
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
