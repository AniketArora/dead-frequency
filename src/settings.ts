import { actions, bind, labelFor, names, restoreBindings, validKey } from "./bindings";
import { keyName } from "./controls";
import { dialKeys, dials, levels, optionKeys, options, preferences, setDial, toggleOption, type Dial, type Option } from "./preferences";
import { clickSound, enableSound, musicOn, setVolumes, soundOff, toggleMusic, toggleSound } from "./sound";
import { graphics, graphicsControls, graphicsKeys, graphicsPreset, setGraphicsControl, setGraphicsPreset } from "./graphics";

const dialRow = (key: Dial) => {
  const { name, min, max, step } = dials[key];
  return `<div class="dial"><label for="dial-${key}">${name}</label>
    <input id="dial-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${levels[key]}">
    ${key === "look" ? "<output></output>" : `<button data-switch="${key}"></button>`}</div>`;
};

/** The same rows on the title screen and in a paused run. */
export const settingsRows = () => `<div class="settings">${dialKeys.map(dialRow).join("")}
  ${optionKeys.map((key) => `<button data-option="${key}">${options[key]}<b></b></button>`).join("")}</div>
  <details class="graphics"><summary>Graphics</summary><div class="settings">
    <label>Quality preset <select data-graphics-preset><option value="auto">Auto</option><option value="performance">Performance</option><option value="balanced">Balanced</option><option value="high">High</option><option value="ultra">Ultra</option><option value="custom" disabled>Custom</option></select></label>
    ${graphicsKeys.map(key => `<label>${graphicsControls[key].label}<select data-graphics="${key}">
      ${Object.entries(graphicsControls[key].values).map(([id, name]) => `<option value="${id}">${name}</option>`).join("")}
    </select></label>`).join("")}
  </div></details>
  <details class="bindings"><summary>Keyboard & mouse</summary>
    <p aria-live="polite">Select an action, then press a key or mouse button. Conflicts swap. Esc cancels.</p>
    <div>${actions.map(a=>`<button data-bind="${a}">${names[a]}<kbd></kbd></button>`).join("")}</div>
    <button class="card" data-reset-keys>Restore defaults</button>
  </details>`;

/** Wires those rows. `changed` hears about every switch the rest of the page has to act on. */
export function bindSettings(root: ParentNode, changed: (key: Option | "graphics") => void): void {
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const panel = find<HTMLElement>(".bindings");
  const prompt = find<HTMLElement>(".bindings p");
  const help = prompt.textContent;
  const preset = find<HTMLSelectElement>("[data-graphics-preset]");
  const showGraphics = () => {
    preset.value = graphicsPreset();
    for (const key of graphicsKeys) find<HTMLSelectElement>(`[data-graphics="${key}"]`).value = graphics[key];
  };
  preset.onchange = () => {
    setGraphicsPreset(preset.value);
    showGraphics();
    changed("graphics");
  };
  for (const key of graphicsKeys) {
    const select = find<HTMLSelectElement>(`[data-graphics="${key}"]`);
    select.onchange = () => {
      setGraphicsControl(key, select.value);
      showGraphics();
      changed("graphics");
    };
  }
  showGraphics();
  const refresh = () => {
    for (const a of actions) find(`[data-bind="${a}"] kbd`).textContent = labelFor(a);
    prompt.textContent = help;
    panel.dispatchEvent(new Event("bindingschange",{bubbles:true}));
  };
  for (const a of actions) {
    const button = find<HTMLButtonElement>(`[data-bind="${a}"]`);
    const cancel = () => {
      button.removeAttribute("aria-pressed");
      button.onkeydown = button.onmousedown = button.onblur = null;
      refresh();
    };
    button.onclick = () => {
      button.focus();
      button.setAttribute("aria-pressed","true");
      button.querySelector("kbd")!.textContent = "…";
      prompt.textContent = "Press a key or mouse button for " + names[a] + ". Esc cancels.";
      button.onblur = cancel;
      button.onkeydown = e => {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) return;
        if (e.key === "Escape") return cancel();
        const key = keyName(e);
        if (!validKey(key)) {
          prompt.textContent = "Choose a letter, number, arrow, Space, Shift or Ctrl. Esc cancels.";
          return;
        }
        bind(a,key);
        cancel();
      };
      button.onmousedown = e => {
        if (e.button===0) return;
        e.preventDefault();
        bind(a,"mouse"+e.button);
        cancel();
      };
    };
  }
  panel.oncontextmenu = e => e.preventDefault();
  find("[data-reset-keys]").addEventListener("click",()=>{restoreBindings(); refresh();});
  refresh();
  const show = () => {
    for (const [key, on] of [["sound", !soundOff()], ["music", musicOn() && !soundOff()]] as const) {
      const button = find<HTMLButtonElement>(`[data-switch="${key}"]`);
      button.textContent = on ? "On" : "Off";
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", dials[key].name);
    }
    for (const key of optionKeys) {
      const button = find<HTMLButtonElement>(`[data-option="${key}"]`);
      button.setAttribute("aria-pressed", String(preferences[key]));
      button.querySelector("b")!.textContent = preferences[key] ? "On" : "Off";
    }
    find("output").textContent = levels.look + "%";
  };
  // Music needs the sound on, so asking for either one brings the sound back.
  const wake = (key: Dial) => {
    if (key === "look") return;
    if (soundOff()) toggleSound();
    if (key === "music" && !musicOn()) toggleMusic();
  };
  find("[data-switch=sound]").addEventListener("click", () => { toggleSound(); show(); });
  find("[data-switch=music]").addEventListener("click", () => {
    if (musicOn() && !soundOff()) toggleMusic();
    else wake("music");
    show();
  });
  for (const key of dialKeys) {
    const slider = find<HTMLInputElement>("#dial-" + key);
    slider.addEventListener("input", () => {
      setDial(key, slider.valueAsNumber);
      wake(key);
      setVolumes();
      show();
    });
    // A click at the new volume, once the thumb is let go.
    if (key === "sound") slider.addEventListener("change", () => { enableSound(); clickSound(); });
  }
  for (const key of optionKeys) find(`[data-option="${key}"]`).addEventListener("click", () => {
    toggleOption(key);
    show();
    changed(key);
  });
  show();
}
