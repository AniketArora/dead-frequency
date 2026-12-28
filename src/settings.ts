import { dialKeys, dials, levels, optionKeys, options, preferences, setDial, toggleOption, type Dial, type Option } from "./preferences";
import { clickSound, enableSound, musicOn, setVolumes, soundOff, toggleMusic, toggleSound } from "./sound";

const dialRow = (key: Dial) => {
  const { name, min, max, step } = dials[key];
  return `<div class="dial"><label for="dial-${key}">${name}</label>
    <input id="dial-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${levels[key]}">
    ${key === "look" ? "<output></output>" : `<button data-switch="${key}"></button>`}</div>`;
};

/** The same rows on the title screen and in a paused run. */
export const settingsRows = () => `<div class="settings">${dialKeys.map(dialRow).join("")}
  ${optionKeys.map((key) => `<button data-option="${key}">${options[key]}<b></b></button>`).join("")}</div>`;

/** Wires those rows. `changed` hears about every switch the rest of the page has to act on. */
export function bindSettings(root: ParentNode, changed: (key: Option) => void): void {
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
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
