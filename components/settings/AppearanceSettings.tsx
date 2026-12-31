"use client";
import BrandMark from "@/components/BrandMark";
// Settings → Appearance: light/dark mode, preset themes, primary and
// secondary colors, optional background/card colors, a live preview, saved
// custom themes, and reset. Changes are a draft shown in the preview until
// "Save & apply"; then they apply everywhere and save to the account (and
// this device, so they load without a flash).

import { useEffect, useState } from "react";
import Card from "@/components/Card";
import ConfirmButton from "@/components/ui/ConfirmButton";
import SegmentedControl from "@/components/ui/SegmentedControl";
import {
  getThemeSettings,
  saveThemeSettings,
  themeError,
} from "@/lib/data/theme";
import { applySettings, cachedSettings } from "@/lib/theme";
import {
  adjustedColors,
  DEFAULT_SETTINGS,
  isHex,
  matchTheme,
  nameConflict,
  visiblePresets,
  PRESETS,
  selectionColor,
  SWATCHES,
  themeVars,
  validateThemeName,
  type ThemeColors,
  type ThemeMode,
  type ThemeSettings,
} from "@/lib/themeColors";

type PreviewMode = "light" | "dark";

const systemMode = (): PreviewMode =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

export default function AppearanceSettings() {
  const [saved, setSaved] = useState<ThemeSettings>(cachedSettings);
  const [draft, setDraft] = useState<ThemeSettings>(saved);
  const [preview, setPreview] = useState<PreviewMode>(() =>
    saved.mode === "system" ? systemMode() : saved.mode,
  );
  const [name, setName] = useState("");
  // Set when the typed name is taken: asks before replacing that theme.
  const [replacing, setReplacing] = useState<ReturnType<typeof nameConflict>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // The account's copy wins over this device's cache.
  useEffect(() => {
    getThemeSettings()
      .then((s) => {
        if (!s) return;
        setSaved(s);
        setDraft(s);
        setPreview(s.mode === "system" ? systemMode() : s.mode);
      })
      .catch((err: Error) => setNotice(err.message));
  }, []);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  function update(next: Partial<ThemeSettings>) {
    setDraft((d) => ({ ...d, ...next }));
    setError("");
  }

  function setColors(colors: ThemeColors) {
    update({ colors, theme: matchTheme(colors, draft.saved) });
  }

  function setMode(mode: ThemeMode) {
    update({ mode });
    setPreview(mode === "system" ? systemMode() : mode);
  }

  /** Applies + saves `next`; `draftAfter` keeps unsaved edits (e.g. after deleting a theme). */
  async function save(
    next: ThemeSettings,
    done?: string,
    draftAfter?: ThemeSettings,
  ) {
    setBusy(true);
    setError("");
    applySettings(next); // this device, right away
    try {
      await saveThemeSettings(next);
      setNotice(done ?? "Saved ✓");
    } catch (err) {
      setNotice(
        `Applied on this device. ${themeError((err as Error).message)}`,
      );
    } finally {
      setSaved(next);
      setDraft(draftAfter ?? next);
      setBusy(false);
    }
  }

  function saveAsTheme() {
    setError("");
    const conflict = nameConflict(name, draft.saved);
    if (conflict) return setReplacing(conflict);
    const problem = validateThemeName(name, draft.saved);
    if (problem) return setError(problem);
    const id = `saved-${Date.now().toString(36)}`;
    const next: ThemeSettings = {
      ...draft,
      theme: id,
      saved: [...draft.saved, { id, name: name.trim(), colors: draft.colors }],
    };
    setName("");
    save(next, `Saved "${name.trim()}" ✓`);
  }

  /** Saves under a name that's taken: updates your own theme, or adds one that replaces a built-in theme. */
  function replaceTheme() {
    if (!replacing) return;
    const target = replacing;
    setReplacing(null);
    if (target.kind === "saved") {
      const next: ThemeSettings = {
        ...draft,
        theme: target.id,
        saved: draft.saved.map((t) => (t.id === target.id ? { ...t, colors: draft.colors } : t)),
      };
      setName("");
      save(next, `Updated "${target.name}" ✓`);
      return;
    }
    if (draft.saved.length >= 20) return setError("You can save up to 20 themes. Delete one first.");
    const id = `saved-${Date.now().toString(36)}`;
    const next: ThemeSettings = {
      ...draft,
      theme: id,
      saved: [...draft.saved, { id, name: target.name, colors: draft.colors }],
    };
    setName("");
    save(next, `Your "${target.name}" replaces the built-in one ✓ Delete it to bring the original back.`);
  }

  function deleteSaved(id: string) {
    // Deleting only removes it from the list; the current colors stay.
    const savedList = draft.saved.filter((t) => t.id !== id);
    const drop = (s: ThemeSettings): ThemeSettings => ({
      ...s,
      saved: savedList,
      theme: s.theme === id ? "custom" : s.theme,
    });
    save(drop(saved), "Theme deleted ✓", drop(draft));
  }

  const vars = themeVars(draft.colors, preview);
  const adjusted =
    draft.theme === "default" || PRESETS.some((p) => p.id === draft.theme)
      ? []
      : adjustedColors(draft.colors);
  const themes = [
    ...visiblePresets(draft.saved).map((p) => ({ ...p, custom: false })),
    ...draft.saved.map((t) => ({ ...t, custom: true })),
  ];

  return (
    <Card id="setting-appearance" title="Appearance">
      <div className="appearance-grid">
        <div className="stack">
          <SegmentedControl<ThemeMode>
            name="theme-mode"
            label="Mode"
            value={draft.mode}
            onChange={setMode}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />

          <fieldset className="field">
            <legend>Theme</legend>
            <div className="theme-options">
              {themes.map((t) => (
                <div
                  key={t.id}
                  className={
                    draft.theme === t.id
                      ? "theme-option selected"
                      : "theme-option"
                  }
                >
                  <button
                    type="button"
                    className="theme-option-pick"
                    aria-pressed={draft.theme === t.id}
                    onClick={() => update({ theme: t.id, colors: t.colors })}
                  >
                    <span className="theme-dots" aria-hidden="true">
                      <span style={{ background: t.colors.primary }} />
                      <span style={{ background: t.colors.secondary }} />
                      <span style={{ background: selectionColor(t.colors) }} />
                    </span>
                    {t.name}
                  </button>
                  {t.custom && (
                    <ConfirmButton
                      label="×"
                      question={`Delete "${t.name}"?`}
                      confirmLabel="Delete"
                      danger
                      small
                      className="theme-delete"
                      onConfirm={() => deleteSaved(t.id)}
                    />
                  )}
                </div>
              ))}
              {draft.theme === "custom" && (
                <div className="theme-option selected">
                  <span className="theme-option-pick">
                    <span className="theme-dots" aria-hidden="true">
                      <span style={{ background: draft.colors.primary }} />
                      <span style={{ background: draft.colors.secondary }} />
                      <span style={{ background: selectionColor(draft.colors) }} />
                    </span>
                    Custom
                  </span>
                </div>
              )}
            </div>
          </fieldset>

          <ColorField
            label="Primary color"
            hint="Buttons, links, navigation, charts"
            value={draft.colors.primary}
            onChange={(primary) => setColors({ ...draft.colors, primary })}
          />
          <ColorField
            label="Secondary color"
            hint="Progress bars, badges, highlights"
            value={draft.colors.secondary}
            onChange={(secondary) => setColors({ ...draft.colors, secondary })}
          />
          <ColorField
            label="Selection color"
            hint="The chosen option in choice buttons (Run / Walk, weekdays)"
            value={selectionColor(draft.colors)}
            onChange={(selection) => setColors({ ...draft.colors, selection })}
            onClear={
              draft.colors.selection
                ? () => {
                    const { selection: _unused, ...rest } = draft.colors;
                    void _unused;
                    setColors(rest);
                  }
                : undefined
            }
            clearLabel="Match primary"
          />

          <details className="advanced-colors">
            <summary>Advanced: background and card colors</summary>
            <p className="muted small">
              Text colors adjust automatically to stay readable.
            </p>
            {(["light", "dark"] as const).map((m) => (
              <div key={m} className="advanced-row">
                <strong className="small">
                  {m === "light" ? "Light mode" : "Dark mode"}
                </strong>
                {(["bg", "surface"] as const).map((k) => (
                  <ColorField
                    key={k}
                    label={k === "bg" ? "Background" : "Cards"}
                    value={draft.colors[m]?.[k]}
                    compact
                    onChange={(v) => {
                      setColors({
                        ...draft.colors,
                        [m]: { ...draft.colors[m], [k]: v },
                      });
                      setPreview(m);
                    }}
                    onClear={() => {
                      const rest = { ...draft.colors[m] };
                      delete rest[k];
                      setColors({ ...draft.colors, [m]: rest });
                      setPreview(m);
                    }}
                  />
                ))}
              </div>
            ))}
          </details>

          <div className="field">
            <span>Save these colors as a theme</span>
            <div className="inline-form">
              <input
                className="input"
                placeholder="e.g. Game day"
                value={name}
                maxLength={30}
                onChange={(e) => {
                  setName(e.target.value);
                  setReplacing(null);
                }}
              />
              <button
                type="button"
                className="btn"
                disabled={busy || !name.trim()}
                onClick={saveAsTheme}
              >
                Save theme
              </button>
            </div>
            {replacing && (
              <div className="confirm-box" role="group" aria-label="Replace theme">
                <span className="confirm-question small">
                  {replacing.kind === "saved"
                    ? `You already have a theme named "${replacing.name}". Replace its colors with these?`
                    : `"${replacing.name}" is a built-in theme. Replace it with your colors? Delete yours later to bring the original back.`}
                </span>
                <button type="button" className="btn btn-primary btn-small" disabled={busy} onClick={replaceTheme}>
                  Replace
                </button>
                <button type="button" className="btn btn-small" onClick={() => setReplacing(null)}>
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="preview-column">
          <label className="logo-option" style={vars as React.CSSProperties}>
            <BrandMark match={!!draft.matchLogo} />
            <span>Match logo to theme<small>Only inside the app. Your Home Screen icon stays green.</small></span>
            <input type="checkbox" checked={!!draft.matchLogo}
              onChange={(e) => update({ matchLogo: e.target.checked })} />
          </label>
          <div className="preview-head">
            <strong className="small">Preview</strong>
            <SegmentedControl<PreviewMode>
              name="preview-mode"
              label="Preview mode"
              value={preview}
              onChange={setPreview}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>
          <ThemePreview vars={vars} />
          {adjusted.length > 0 && (
            <p className="muted small">
              Your {adjusted.join(" and ")} color was adjusted slightly in the
              preview so text stays readable.
            </p>
          )}
        </div>
      </div>

      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}

      {dirty ? (
        <div className="card-actions save-bar">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => save(draft)}
          >
            {busy ? "Saving…" : "Save & apply"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => setDraft(saved)}
          >
            Discard
          </button>
          <span className="muted small">
            The preview shows your changes. Save to apply them everywhere.
          </span>
        </div>
      ) : (
        <div className="card-actions">
          <ConfirmButton
            label="Reset to default"
            question="Reset appearance to the Eucalyptus theme and System mode? Saved themes are kept."
            confirmLabel="Reset"
            disabled={busy}
            onConfirm={() =>
              save(
                { ...DEFAULT_SETTINGS, saved: saved.saved },
                "Reset to default ✓",
              )
            }
          />
          {notice && <span className="muted small">{notice}</span>}
        </div>
      )}
    </Card>
  );
}

function ColorField({
  label,
  hint,
  value,
  compact = false,
  onChange,
  onClear,
  clearLabel = "Use default",
}: {
  label: string;
  hint?: string;
  value: string | undefined;
  compact?: boolean;
  onChange: (hex: string) => void;
  onClear?: () => void;
  clearLabel?: string;
}) {
  return (
    <div className="field color-field">
      <span>
        {label}
        {hint && <span className="muted small"> · {hint}</span>}
      </span>
      <div className="color-row">
        {!compact &&
          SWATCHES.map((s) => (
            <button
              key={s}
              type="button"
              className={
                value?.toLowerCase() === s ? "swatch selected" : "swatch"
              }
              style={{ background: s }}
              aria-label={`Use ${s}`}
              aria-pressed={value?.toLowerCase() === s}
              onClick={() => onChange(s)}
            />
          ))}
        <label className="color-picker" title="Pick any color">
          <input
            type="color"
            value={isHex(value) ? value : "#ffffff"}
            aria-label={`${label}: pick any color`}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
        <HexInput label={label} value={value} onChange={onChange} />
        {onClear && isHex(value) && (
          <button type="button" className="link-button small" onClick={onClear}>
            {clearLabel}
          </button>
        )}
      </div>
    </div>
  );
}

// CSS variables pass through as-is; "color-scheme" needs React's camelCase name.
function toStyle(vars: Record<string, string>): React.CSSProperties {
  const { "color-scheme": colorScheme, ...rest } = vars;
  return { ...rest, colorScheme } as React.CSSProperties;
}

/** A small mock page drawn with the draft's variables (inline, so only it changes). */
function ThemePreview({ vars }: { vars: Record<string, string> }) {
  return (
    <div className="theme-preview" style={toStyle(vars)}>
      <div className="theme-preview-bar">
        <strong>MOMENTM</strong>
        <span className="theme-preview-nav">Today</span>
      </div>
      <div className="theme-preview-card">
        <div className="theme-preview-row">
          <strong>Drink water</strong>
          <span className="badge">Challenge goal</span>
        </div>
        <span className="muted small">64 / 100 oz</span>
        <div className="progress-bar" aria-hidden="true">
          <span style={{ width: "64%" }} />
        </div>
        <div className="theme-preview-row">
          <span className="status-pill pill-done">Goal met</span>
          <span className="theme-preview-danger small">Over limit</span>
          <span className="link-button small">View details</span>
        </div>
        <div className="segmented theme-preview-choice" aria-hidden="true">
          <span className="label selected">Run</span>
          <span className="label">Walk</span>
          <span className="label">Swim</span>
        </div>
        <div className="theme-preview-row">
          <span className="btn btn-primary btn-small">Log it</span>
          <span className="btn btn-small">Cancel</span>
        </div>
      </div>
    </div>
  );
}

/** "#2563eb", "2563EB", or "#26e" → "#2563eb"; anything else → null. */
export function parseHex(text: string): string | null {
  const t = text.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`;
  if (/^[0-9a-f]{3}$/.test(t))
    return `#${[...t].map((ch) => ch + ch).join("")}`;
  return null;
}

/** Typed hex code: applies as soon as it's a valid color; resets on blur if not. */
function HexInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (hex: string) => void;
}) {
  const shown = isHex(value) ? value : "";
  const [text, setText] = useState(shown);
  const [synced, setSynced] = useState(shown);
  // Follow changes made elsewhere (swatches, the picker, picking a theme).
  if (shown !== synced) {
    setSynced(shown);
    setText(shown);
  }
  const valid = text.trim() === "" || parseHex(text) !== null;

  return (
    <input
      className={valid ? "input hex-input" : "input hex-input invalid"}
      value={text}
      placeholder="Default"
      maxLength={7}
      spellCheck={false}
      autoComplete="off"
      aria-label={`${label} hex code`}
      aria-invalid={!valid}
      onChange={(e) => {
        setText(e.target.value);
        const hex = parseHex(e.target.value);
        if (hex) {
          setSynced(hex);
          onChange(hex);
        }
      }}
      onBlur={() => setText(shown)}
    />
  );
}
