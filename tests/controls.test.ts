import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { worldMovement, claimsShortcut, digit, held, input, keys, letter, moveInput, pressKey, releaseActions, releaseAll, releaseKey } from "../src/controls.ts";
import { defaultSave } from "../src/save.ts";
import { startRun, step } from "../src/sim/game.ts";
import "./seed.ts";

const key = (name: string, code = name) => ({ key: name, code });
const ctrl = key("Control", "ControlLeft");

beforeEach(releaseAll);

test("Ctrl held through a lost window does not leave the player sliding", () => {
  pressKey(ctrl);
  pressKey(key("w"));
  assert.equal(input.slide, true);
  // Blur, pause and leaving a run all call this. The matching key-up never arrives.
  releaseAll();
  assert.equal(input.slide, false);
  assert.equal(keys.size, 0);

  const save = defaultSave();
  const g = startRun({ map: "yard", tier: 1, charId: "scout", save, clock: 1, seed: 3 });
  g.vx = 6;
  step(g, { ...moveInput(), jump: false, slam: false, flex: false, slide: input.slide }, 1 / 60, save);
  assert.equal(g.sliding, false);
});

test("an overlay lets go of slide and the other actions but not of a held direction", () => {
  pressKey(ctrl);
  pressKey(key("d"));
  pressKey(key(" ", "Space"));
  pressKey(key("Shift", "ShiftLeft"));
  releaseActions();
  assert.deepEqual([input.slide, input.jump, input.slam, held.jump], [false, false, false, false]);
  assert.equal(moveInput().mx, 1);
});

test("Ctrl stays the slide key and C slides too, each on its own", () => {
  pressKey(ctrl);
  assert.equal(input.slide, true);
  releaseKey(ctrl);
  assert.equal(input.slide, false);
  pressKey(key("c", "KeyC"));
  assert.equal(input.slide, true);
  pressKey(ctrl);
  releaseKey(key("c", "KeyC"));
  assert.equal(input.slide, true);
  releaseKey(ctrl);
  assert.equal(input.slide, false);
});

test("sliding with Ctrl takes back the browser shortcuts on game keys", () => {
  const combo = (name: string, extra = {}) => ({ ...key(name), ctrlKey: true, metaKey: false, altKey: false, ...extra });
  for (const name of ["s", "d", "D", "f", "e", "ArrowLeft"]) assert.equal(claimsShortcut(combo(name)), true, name);
  for (const name of ["r", "t", "Tab", "F5"]) assert.equal(claimsShortcut(combo(name)), false, name);
  assert.equal(claimsShortcut(combo("s", { ctrlKey: false })), false);
  assert.equal(claimsShortcut(combo("s", { metaKey: true })), false);
});

test("keyboard and stick add up to at most full speed", () => {
  pressKey(key("w"));
  pressKey(key("d"));
  const { mx, mz } = moveInput();
  assert.ok(Math.abs(Math.hypot(mx, mz) - 1) < 1e-9);
  assert.ok(mx > 0 && mz < 0);
  releaseAll();
  input.mx = 0.3;
  assert.deepEqual(moveInput(), { mx: 0.3, mz: 0 });
});

test("a layout without Latin letters still plays, from where the keys sit", () => {
  // The same four keys on a Russian keyboard, then on a Greek one.
  for (const [w, d, c, q] of [["ц", "в", "с", "й"], ["ς", "δ", "ψ", ";"]]) {
    pressKey(key(w, "KeyW"));
    pressKey(key(d.toUpperCase(), "KeyD"));
    pressKey(key(c, "KeyC"));
    const { mx, mz } = moveInput();
    assert.ok(mx > 0 && mz < 0, w + d);
    assert.equal(input.slide, true);
    assert.equal(letter(key(q, "KeyQ")), "q");
    releaseKey(key(w, "KeyW"));
    releaseKey(key(d, "KeyD"));
    releaseKey(key(c, "KeyC"));
    assert.deepEqual([keys.size, input.slide], [0, false]);
  }
  assert.equal(claimsShortcut({ ...key("ы", "KeyS"), ctrlKey: true, metaKey: false, altKey: false }), true);
  // Where the layout does have the letter, the letter printed on the key wins.
  assert.equal(letter(key("q", "KeyA")), "q");
  assert.equal(letter(key("ArrowUp")), "arrowup");
});

test("an upgrade can be picked by number with Shift held, on a French layout and on the number pad", () => {
  assert.deepEqual([key("1", "Digit1"), key("!", "Digit1"), key("é", "Digit2"), key("End", "Numpad1"), key("3", "Numpad3")].map(digit), [1, 1, 2, 1, 3]);
  assert.deepEqual([key("0", "Digit0"), key("e", "KeyE"), key("F1"), key("Shift", "ShiftLeft")].map(digit), [0, 0, 0, 0]);
});

test("turning right carries forward motion and strafing into camera space", () => {
  pressKey(key("w"));
  const turned = worldMovement(-Math.PI/2);
  assert.ok(turned.mx < -.999 && Math.abs(turned.mz)<1e-8);
  pressKey(key("d"));
  const diagonal = worldMovement(-Math.PI/2);
  assert.ok(diagonal.mx<0 && diagonal.mz<0);
  assert.ok(Math.abs(Math.hypot(diagonal.mx,diagonal.mz)-1)<1e-8);
});

test("holding aim fires along the camera while strafing and clears on a panel", () => {
  const save = defaultSave();
  const g = startRun({map:"yard",tier:1,charId:"scout",save,clock:1,seed:3});
  g.camYaw = -.8;
  g.weapons[0].cd = 0;
  pressKey(key("mouse2"));
  step(g,{...input,mx:1,aim:held.aim},1/60,save);
  assert.ok(g.vx>0);
  assert.equal(g.yaw,g.camYaw);
  assert.ok(Math.abs(g.primaryFire!.yaw-g.camYaw)<1e-8);
  releaseActions();
  assert.equal(held.aim,false);
});
