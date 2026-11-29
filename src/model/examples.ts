import { LANGUAGE_LABELS, type LanguageId } from "./types";
import { BUILTIN_SPECS } from "./builtins";
import type { Preset } from "./presets";
import { TourBuilder } from "./tours";

/**
 * Small, self-contained reference examples, one per language feature.
 *
 * The long language tour shows a whole program; these are the modular pieces a
 * reader can open on their own: values, decisions, loops, functions and text.
 * Every example stands alone (no imports, no libraries), so it can be run as-is
 * once the target toolchain is installed.
 *
 * CSS, SQL and Assembly have their own structural tours and no statement model
 * these examples fit, so they are not part of this list.
 */

const EXAMPLE_LANGUAGES: LanguageId[] = [
  "python",
  "cpp",
  "csharp",
  "go",
  "rust",
  "java",
  "javascript",
  "typescript",
  "php",
  "ruby",
  "dart",
  "swift",
  "powershell",
  "bash",
  "pascal",
  "c",
  "cilk",
  "zig",
  "lisp",
  "lua",
  "perl",
  "rpg",
  "lean",
  "julia",
];

interface Chapter {
  id: string;
  label: string;
  hint: string;
  build: (b: TourBuilder) => void;
}

const CHAPTERS: Chapter[] = [
  {
    id: "values",
    label: "values",
    hint: "Literals, arithmetic and printing",
    build: (b) => {
      b.declare("example_total", b.binary("math.add", b.num("2"), b.num("3")));
      b.declare("example_scaled", b.binary("math.mul", b.read("example_total"), b.num("4")));
      b.declare("example_rest", b.binary("math.mod", b.num("17"), b.num("5")));
      b.print(b.read("example_total"));
      b.print(b.read("example_scaled"));
      b.print(b.read("example_rest"));
    },
  },
  {
    id: "decisions",
    label: "decisions",
    hint: "If, else and comparisons",
    build: (b) => {
      b.declare("example_value", b.num("7"));
      b.ifElse(
        b.binary("logic.gt", b.read("example_value"), b.num("5")),
        () => b.print(b.text("greater than five")),
        () => b.print(b.text("five or less")),
      );
    },
  },
  {
    id: "loops",
    label: "loops",
    hint: "While, augment, continue and break",
    build: (b) => {
      b.declare("example_i", b.num("0"));
      b.whileLoop(b.binary("logic.lt", b.read("example_i"), b.num("3")), () => {
        b.augment("example_i", "+", b.num("1"));
        b.print(b.read("example_i"));
      });
    },
  },
  {
    id: "functions",
    label: "functions",
    hint: "Define, call and return",
    build: (b) => {
      b.defineFunction("increment", ["n"], () => {
        b.ret(b.binary("math.add", b.read("n"), b.num("1")));
      });
      b.print(b.call("increment", [b.num("41")]));
    },
  },
  {
    id: "text",
    label: "text",
    hint: "Text literals, concatenation and printing",
    build: (b) => {
      b.declare("example_message", b.text("reference"));
      b.print(b.binary("str.concat", b.text("hello "), b.read("example_message")));
    },
  },
];

/**
 * The HLSL examples. A shader has no output stream, so the chapters that print
 * or build text do not apply: these three accumulate into `color`, the float4
 * the entry point declares and returns, which is the result a reader can see.
 */
const HLSL_CHAPTERS: Chapter[] = [
  {
    id: "values",
    label: "values",
    hint: "Literals and arithmetic accumulated into the output colour",
    build: (b) => {
      b.declare("example_total", b.binary("math.add", b.num("2"), b.num("3")));
      b.declare("example_scaled", b.binary("math.mul", b.read("example_total"), b.num("4")));
      b.declare("example_rest", b.binary("math.mod", b.num("17"), b.num("5")));
      b.augment("color", "+", b.read("example_total"));
      b.augment("color", "+", b.read("example_scaled"));
      b.augment("color", "+", b.read("example_rest"));
    },
  },
  {
    id: "decisions",
    label: "decisions",
    hint: "If, else and comparisons choosing a shade",
    build: (b) => {
      b.declare("example_value", b.num("7"));
      b.ifElse(
        b.binary("logic.gt", b.read("example_value"), b.num("5")),
        () => b.augment("color", "+", b.num("0.5")),
        () => b.augment("color", "+", b.num("0.1")),
      );
    },
  },
  {
    id: "loops",
    label: "loops",
    hint: "A bounded loop accumulating one pass at a time",
    build: (b) => {
      b.declare("example_i", b.num("0"));
      b.whileLoop(b.binary("logic.lt", b.read("example_i"), b.num("3")), () => {
        b.augment("example_i", "+", b.num("1"));
        b.augment("color", "+", b.read("example_i"));
      });
    },
  },
];

/**
 * The text-tools chapter, offered only to targets that can express all four
 * operations. Splitting, joining, repeating and reading a character code are
 * one technique — turning a line of text into fields and back — so they are
 * taught together, and a target that lacks one of them does not pretend.
 */
const TEXT_CHAPTERS: Chapter[] = [
  {
    id: "text-tools",
    label: "text tools",
    hint: "Split a line, count and rejoin the fields, repeat a rule",
    build: (b) => {
      b.declare("example_csv", b.text("red,green,blue"));
      b.declare(
        "example_fields",
        b.builtin("str.split", { s: b.read("example_csv"), sep: b.text(",") }),
      );
      b.declare("example_field_count", b.length(b.read("example_fields")));
      b.print(b.read("example_field_count"));
      b.declare(
        "example_joined",
        b.builtin("str.join", { list: b.read("example_fields"), sep: b.text(" | ") }),
      );
      b.print(b.read("example_joined"));
      b.declare("example_rule", b.builtin("str.repeat", { s: b.text("="), n: b.num("10") }));
      b.print(b.read("example_rule"));
      b.declare(
        "example_code",
        b.builtin("str.charCode", { s: b.text("A"), i: b.num("0") }),
      );
      b.print(b.read("example_code"));
    },
  },
];

const SWITCH_CHAPTERS: Chapter[] = [
  {
    id: "switching",
    label: "switch, assert and exit",
    hint: "Pick a branch by value, check an assumption, then stop with a code",
    build: (b) => {
      b.declare("example_color", b.text("blue"));
      b.switchOn(
        b.read("example_color"),
        [
          { match: () => b.text("red"), body: () => b.print(b.text("warm")) },
          { match: () => b.text("blue"), body: () => b.print(b.text("cool")) },
          { match: () => b.text("green"), body: () => b.print(b.text("fresh")) },
        ],
        () => b.print(b.text("other")),
      );
      b.assert(
        b.binary("logic.gt", b.length(b.read("example_color")), b.num("0")),
        b.text("the colour must not be empty"),
      );
      b.print(b.text("checked"));
      b.exit(b.num("0"));
    },
  },
];

/**
 * Targets that have all three of a case statement, an assertion and a way to
 * stop the program, so the whole chapter generates a program instead of a
 * warning. C, Go, Dart and Swift have no Exit; Python, Ruby and the scripting
 * targets have no case statement this canvas can address.
 */
const SWITCH_LANGUAGES: LanguageId[] = [
  "cpp",
  "csharp",
  "java",
  "javascript",
  "typescript",
  "powershell",
];

/** Targets whose generators cover every operation the text-tools chapter uses. */
function supportsTextTools(language: LanguageId): boolean {
  const needed = ["str.split", "str.join", "str.repeat", "str.charCode"];
  return needed.every((id) => !!BUILTIN_SPECS.find((spec) => spec.id === id)?.emit[language]);
}

/** One reference example preset for one language chapter. */
function examplePreset(language: LanguageId, chapter: Chapter): Preset {
  const b = new TourBuilder();
  b.start();
  b.note(`${LANGUAGE_LABELS[language]} — ${chapter.hint.toLowerCase()}.`);
  chapter.build(b);
  return {
    id: `example-${language}-${chapter.id}`,
    label: `${LANGUAGE_LABELS[language]}: ${chapter.label}`,
    hint: chapter.hint,
    language,
    group: "Examples",
    nodes: b.nodes,
    wires: b.wires,
  } satisfies Preset;
}

/** Every reference example, one preset per language and feature. */
export const LANGUAGE_EXAMPLES: Preset[] = [
  ...EXAMPLE_LANGUAGES.flatMap((language) => CHAPTERS.map((chapter) => examplePreset(language, chapter))),
  ...EXAMPLE_LANGUAGES.filter(supportsTextTools).flatMap((language) =>
    TEXT_CHAPTERS.map((chapter) => examplePreset(language, chapter)),
  ),
  ...EXAMPLE_LANGUAGES.filter((language) => SWITCH_LANGUAGES.includes(language)).flatMap((language) =>
    SWITCH_CHAPTERS.map((chapter) => examplePreset(language, chapter)),
  ),
  ...HLSL_CHAPTERS.map((chapter) => examplePreset("hlsl", chapter)),
];
