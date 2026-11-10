import type { PadSettings } from "@/pad/pad.js";
import type { Pad } from "@/pad/pad.js";
import { RECORDING_STATES } from "@/pad/pad.js";
import { signal, effect } from "@/signals.js";
import { listAudioInputs } from "@/input-devices.js";

export const settingsPressed = signal(false);
export const selectedPad = signal<number | null>(null);

type Section = "playback" | "recording" | "snap" | "advanced";

type SettingsField =
  | { kind: "checkbox"; section: Section; name: keyof PadSettings; label: string }
  | { kind: "number"; section: Section; name: keyof PadSettings; label: string; step: number; min?: number; unit?: string }
  | { kind: "range"; section: Section; name: keyof PadSettings; label: string; min: number; max: number; step: number; unit?: string }
  | { kind: "select"; section: Section; name: keyof PadSettings; label: string; options: { value: string; label: string }[] };

const FIELDS: SettingsField[] = [
  { kind: "checkbox", section: "playback", name: "sync", label: "Sync" },
  {
    kind: "select", section: "playback", name: "playingPressBehavior", label: "Press while playing",
    options: [{ value: "stop", label: "Stop" }, { value: "restart", label: "Restart" }],
  },
  {
    kind: "select", section: "recording", name: "startTrigger", label: "Start recording on",
    options: [{ value: "press", label: "Press" }, { value: "sound", label: "First sound" }],
  },
  {
    kind: "select", section: "recording", name: "endTrigger", label: "Stop recording at",
    options: [{ value: "press", label: "Press" }, { value: "sound", label: "Last sound" }],
  },
  { kind: "range", section: "snap", name: "recordStartBackPct", label: "Record start", min: 0, max: 100, step: 1, unit: "%" },
  { kind: "range", section: "snap", name: "recordEndBackPct", label: "Record end", min: 0, max: 100, step: 1, unit: "%" },
  { kind: "range", section: "snap", name: "playStartBackPct", label: "Play start", min: 0, max: 100, step: 1, unit: "%" },
  { kind: "number", section: "advanced", name: "triggerMarginDb", label: "Trigger margin", step: 1, unit: "dB" },
  { kind: "number", section: "advanced", name: "releaseMarginDb", label: "Release margin", step: 1, unit: "dB" },
  { kind: "number", section: "advanced", name: "debounceFrames", label: "Debounce", step: 1, min: 1, unit: "frames" },
  { kind: "number", section: "advanced", name: "floorClampDb", label: "Floor clamp", step: 1, unit: "dBFS" },
  { kind: "number", section: "advanced", name: "audioThreshold", label: "Audio threshold", step: 0.01 },
  { kind: "checkbox", section: "advanced", name: "thresholdStart", label: "Threshold start" },
  { kind: "checkbox", section: "advanced", name: "thresholdEnd", label: "Threshold end" },
];

const closeIcon = `<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" style="display:block"><path d="M6 6l12 12M18 6L6 18"/></svg>`;

export function settingsShell(title: string, body: string): string {
  return `
    <form method="dialog" class="settings-form">
      <header class="settings-head">
        <h2 class="settings-title">${title}</h2>
        <button class="settings-close" value="close" aria-label="Close">${closeIcon}</button>
      </header>
      <div class="settings-body" tabindex="-1" autofocus>${body}</div>
    </form>
  `;
}

export function settingsRow(label: string, control: string): string {
  return `<label class="setting-row"><span class="setting-label">${label}</span>${control}</label>`;
}

export function numberControl(name: string, value: number, attrs: string, unit?: string): string {
  return `<span class="setting-number">
      <input type="number" name="${name}" value="${value}" ${attrs}>
      <span class="setting-unit">${unit ?? ""}</span>
    </span>`;
}

function rangeRow(label: string, name: string, attrs: string, value: number, unit = "", scale = 1): string {
  return `<label class="setting-row setting-range">
      <span class="setting-label">${label}</span>
      <output data-for="${name}" data-unit="${unit}" data-scale="${scale}"></output>
      <input type="range" name="${name}" ${attrs} value="${value}">
    </label>`;
}

function fieldMarkup(field: SettingsField, settings: PadSettings): string {
  const value = settings[field.name];

  switch (field.kind) {
    case "checkbox":
      return settingsRow(field.label, `<input type="checkbox" class="switch" name="${field.name}"${value ? " checked" : ""}>`);
    case "number":
      return settingsRow(field.label, numberControl(
        field.name, Number(value), `step="${field.step}"${field.min === undefined ? "" : ` min="${field.min}"`}`, field.unit));
    case "range":
      return rangeRow(field.label, field.name, `min="${field.min}" max="${field.max}" step="${field.step}"`, Number(value), field.unit);
    case "select":
      return `<div class="setting-row">
          <span class="setting-label">${field.label}</span>
          <span class="segmented">
            ${field.options.map(option => `<label>
                <input type="radio" name="${field.name}" value="${option.value}"${value === option.value ? " checked" : ""}>
                <span>${option.label}</span>
              </label>`).join("")}
          </span>
        </div>`;
  }
}

function sectionFields(section: Section, settings: PadSettings): string {
  return FIELDS.filter(field => field.section === section).map(field => fieldMarkup(field, settings)).join("");
}

function deviceOptions(devices: MediaDeviceInfo[], selectedId: string): string {
  const options = ['<option value="">Default</option>'];
  devices.forEach((device, i) => {
    const label = device.label || `Device ${i + 1}`;
    options.push(`<option value="${device.deviceId}"${device.deviceId === selectedId ? " selected" : ""}>${label}</option>`);
  });
  if (selectedId && !devices.some(device => device.deviceId === selectedId)) {
    options.push(`<option value="${selectedId}" selected>Unknown device</option>`);
  }
  return options.join("");
}

function getFilledTemplate(pad: Pad, allPadIds: number[], devices: MediaDeviceInfo[]) {
  const s = pad.getSettings();
  const peerChips = allPadIds
    .filter(id => id !== pad.id)
    .map(id => `<label class="chip">
        <input type="checkbox" name="recordSource" value="${id}"${s.recordSources.includes(id) ? " checked" : ""}>
        <span>${id}</span>
      </label>`)
    .join("");

  return settingsShell(`<span class="settings-badge">${pad.id}</span>Pad settings`, `
    <section class="settings-section">
      <h3 class="settings-section-title">Playback</h3>
      ${rangeRow("Volume", "volume", `min="0" max="${pad.maxVolume}" step="0.01"`, s.volume, "%", 100)}
      ${sectionFields("playback", s)}
    </section>
    <section class="settings-section">
      <h3 class="settings-section-title">Recording</h3>
      ${sectionFields("recording", s)}
      <fieldset class="settings-sources" data-role="record-sources">
        ${settingsRow("Microphone", `<input type="checkbox" class="switch" name="recordMic"${s.recordMic ? " checked" : ""}>`)}
        ${settingsRow("Input device", `<select name="inputDeviceId">${deviceOptions(devices, s.inputDeviceId)}</select>`)}
        <div class="setting-row setting-stack">
          <span class="setting-label">Also record pads</span>
          <span class="chips">${peerChips}</span>
        </div>
      </fieldset>
    </section>
    <section class="settings-section">
      <h3 class="settings-section-title">Snap back</h3>
      ${sectionFields("snap", s)}
    </section>
    <details class="settings-advanced">
      <summary class="settings-section-title">Advanced</summary>
      ${sectionFields("advanced", s)}
    </details>
  `);
}

function refreshOutputs(form: HTMLFormElement) {
  for (const output of form.querySelectorAll<HTMLOutputElement>("output[data-for]")) {
    const input = form.elements.namedItem(output.dataset.for) as HTMLInputElement;
    output.value = `${Math.round(Number(input.value) * Number(output.dataset.scale))}${output.dataset.unit}`;
  }
}

function readSettings(form: HTMLFormElement): PadSettings {
  const data = new FormData(form);
  const settings: Record<string, unknown> = {};

  for (const field of FIELDS) {
    switch (field.kind) {
      case "checkbox":
        settings[field.name] = data.has(field.name);
        break;
      case "number":
      case "range":
        settings[field.name] = Number(data.get(field.name));
        break;
      case "select":
        settings[field.name] = data.get(field.name);
        break;
    }
  }

  settings.volume = Number(data.get("volume"));
  settings.recordMic = data.has("recordMic");
  settings.inputDeviceId = String(data.get("inputDeviceId") ?? "");
  settings.recordSources = data.getAll("recordSource").map(v => Number(v));
  return settings as PadSettings;
}

export class SettingsModal {
  private dialog: HTMLDialogElement;
  private padIds: number[];

  constructor(settingsModalId: string, settingsButtonId: string, pads: Record<number, Pad>) {
    this.dialog = document.getElementById(settingsModalId) as HTMLDialogElement;
    this.padIds = Object.keys(pads).map(Number);

    effect(() => {
      if (selectedPad.value == null) return
      settingsPressed.value = false;

      const pad = pads[selectedPad.value];
      if (!pad) throw new Error(`Unknown pad id: ${selectedPad.value}`);

      void this.open(pad);

    })

    const button = document.getElementById(settingsButtonId);
    button.addEventListener("click", () => {
      settingsPressed.value = !settingsPressed.value;
    });
    effect(() => {
      const picking = settingsPressed.value;
      document.documentElement.toggleAttribute("data-picking", picking);
      button.textContent = picking ? "Cancel" : "Settings";
      button.setAttribute("aria-pressed", String(picking));
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && settingsPressed.value) settingsPressed.value = false;
    });
    this.dialog.addEventListener("click", event => {
      if (event.target === this.dialog) this.dialog.close();
    });
  }



  async open(pad: Pad) {
    const devices = await listAudioInputs();
    this.dialog.innerHTML = getFilledTemplate(pad, this.padIds, devices);
    this.dialog.showModal();

    const form = this.dialog.querySelector("form");
    refreshOutputs(form);
    form.addEventListener("input", () => {
      refreshOutputs(form);
      pad.setSettings(readSettings(form));
    });

    const volume = form.querySelector<HTMLInputElement>('input[name="volume"]');
    const recordSources = form.querySelector<HTMLFieldSetElement>('fieldset[data-role="record-sources"]');
    effect(() => {
      const disabled = RECORDING_STATES.includes(pad.stateSignal.value);
      volume.disabled = disabled;
      recordSources.disabled = disabled;
    });
  }
}
