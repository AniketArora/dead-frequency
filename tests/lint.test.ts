import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

/** Rules the type checker cannot see. Each error names what to use instead. An exception goes on the
 *  offending line as `// lint-allow <rule>: <reason>`. */
type Rule = { id: string; pattern: RegExp; fix: string };

const RULES: Rule[] = [
  {
    id: "inert-guard",
    pattern: /\.inert\s*=|\binert\s*=\s*true/,
    fix:
      "inert blocks the pointer but not element.click(), and the number keys pick a card with .click(), " +
      "so a panel guarded by inert still takes a stray press. Use holdPresses(panel, SETTLE_MS) in src/main.ts, " +
      "which catches every click in capture.",
  },
];

/** Every line of `source` that breaks a rule, as "file:line rule: fix". */
export function lint(file: string, source: string): string[] {
  const found: string[] = [];
  source.split("\n").forEach((line, i) => {
    for (const rule of RULES) {
      if (rule.pattern.test(line) && !line.includes(`lint-allow ${rule.id}:`)) found.push(`${file}:${i + 1} ${rule.id}: ${rule.fix}`);
    }
  });
  return found;
}

const src = new URL("../src/", import.meta.url);
const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));

test("the source keeps the lint rules", () => {
  const found = files.flatMap((f) => lint(`src/${f}`, readFileSync(new URL(f, src), "utf8")));
  assert.deepEqual(found, [], found.join("\n"));
});

test("the inert rule catches the guard that let a second key press pick a card", () => {
  const before = `    const panel = root.querySelector<HTMLElement>(".panel")!;
    panel.inert = true;
    setTimeout(() => { panel.inert = false; }, 260);`;
  assert.equal(lint("src/main.ts", before).length, 2);
  assert.deepEqual(lint("src/main.ts", "    panel.inert = true; // lint-allow inert-guard: hidden drawer, never clicked"), []);
});
