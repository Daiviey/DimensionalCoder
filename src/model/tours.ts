import { libraryTeachingNotes } from "../docs/libraryNotes";
import { BUILTIN_SPECS } from "./builtins";
import { getDefinition } from "./registry";
import { librariesFor } from "./libraries";
import { LANGUAGE_LABELS, type GraphNodeData, type LanguageId } from "./types";
import type { Preset, PresetNode, PresetWire } from "./presets";

/**
 * The language tours: one long sample per target that walks from values and
 * arithmetic through decisions, loops, functions, collections, text and errors,
 * then imports every library the catalog has for that target.
 *
 * The chapters are written once, as a builder, because the graph structure is
 * the same in every target: only the Import nodes differ, and each target's own
 * generator turns the same nodes into its own syntax. Keeping the tour in code
 * rather than in a thousand lines of literal node data also means the library
 * wall cannot drift away from `libraries.ts`.
 */

/** An exec continuation: the node to leave from and the handle to leave by. */
type Tail = [node: string, handle: string];

const COLUMN = 340;
const ROW = 120;

export class TourBuilder {
  readonly nodes: PresetNode[] = [];
  readonly wires: PresetWire[] = [];

  private seq = 0;
  private row = 0;
  /** Where execution continues after the last statement placed. */
  private tails: Tail[] = [];
  /** The data output handle of every node added, so wiring stays correct. */
  private outputs = new Map<string, string>();

  start(): string {
    return this.step("flow.start");
  }

  note(text: string): string {
    return this.step("flow.comment", { text });
  }

  importLibrary(library: string): string {
    return this.step("flow.import", { library });
  }

  print(value: string): string {
    const id = this.step("io.print");
    this.link(value, id, "value");
    return id;
  }

  declare(name: string, value: string): string {
    const id = this.step("var.declare", { varName: name });
    this.link(value, id, "value");
    return id;
  }

  augment(name: string, op: string, value: string): string {
    const id = this.step("var.augment", { varName: name, op });
    this.link(value, id, "value");
    return id;
  }

  ifElse(condition: string, thenBody: () => void, elseBody: () => void): string {
    const id = this.step("flow.if");
    this.link(condition, id, "condition");
    this.branch(id, "execOutThen", thenBody);
    this.branch(id, "execOutElse", elseBody);
    // The branches are self-contained: execution continues on the If's own
    // "After" pin, which is what keeps the chapters after it out of the
    // branches and gives the tour one straight line of code.
    this.tails = [[id, "execOut"]];
    return id;
  }

  whileLoop(condition: string, body: () => void): string {
    const id = this.step("flow.while");
    this.link(condition, id, "condition");
    const ends = this.branch(id, "execOutBody", body);
    // A While body loops back into the node that tests the condition.
    for (const [node, handle] of ends) this.wire(node, handle, id, "execIn");
    this.tails = [[id, "execOut"]];
    return id;
  }

  forEach(iterable: string, item: string, body: () => void): string {
    const id = this.step("flow.foreach", { target: item });
    this.link(iterable, id, "iterable");
    // A For Each body runs once per item; only its After pin continues.
    this.branch(id, "execOutBody", body);
    this.tails = [[id, "execOut"]];
    return id;
  }

  tryCatch(errorName: string, body: () => void, handler: () => void): string {
    const id = this.step("flow.try", { errorName });
    this.branch(id, "execOutBody", body);
    this.branch(id, "execOutCatch", handler);
    this.tails = [[id, "execOut"]];
    return id;
  }

  switchOn(
    value: string,
    cases: { match: () => string; body: () => void }[],
    otherwise?: () => void,
  ): string {
    const id = this.step("flow.switch");
    this.link(value, id, "value");
    // Only the first three case pins exist on the node; a fourth would have no
    // place to land, so the builder refuses to write one silently.
    cases.slice(0, 3).forEach((entry, index) => {
      this.link(entry.match(), id, `case${index}`);
      this.branch(id, `execOutCase${index}`, entry.body);
    });
    if (otherwise) this.branch(id, "execOutDefault", otherwise);
    this.tails = [[id, "execOut"]];
    return id;
  }

  assert(condition: string, message?: string): string {
    const id = this.step("flow.assert");
    this.link(condition, id, "condition");
    if (message) this.link(message, id, "message");
    return id;
  }

  exit(code?: string): string {
    const id = this.step("flow.exit");
    if (code) this.link(code, id, "code");
    // Exit has no After pin, so nothing may follow it.
    this.tails = [];
    return id;
  }

  defineFunction(name: string, params: string[], body: () => void): string {
    const saved = this.tails;
    const data: Record<string, string> = { varName: name };
    params.forEach((param, index) => {
      data[`param${index}`] = param;
    });
    // A Function is a definition, not a step in the main flow, so it has no
    // exec input: the same shape as the Function preset's isolated block.
    const id = this.add("flow.func", data, 1);
    this.tails = [[id, "execOut"]];
    body();
    this.tails = saved;
    return id;
  }

  ret(value?: string): string {
    const id = this.step("flow.return");
    if (value) this.link(value, id, "value");
    return id;
  }

  num(value: string): string {
    return this.add("lit.number", { value }, -1);
  }

  text(value: string): string {
    return this.add("lit.string", { value }, -1);
  }

  list(value: string): string {
    return this.add("list.literal", { value }, -1);
  }

  read(varName: string): string {
    return this.add("var.read", { varName }, -1);
  }

  /** An arithmetic, comparison or string node whose result is `out-result`. */
  binary(definitionId: string, a: string, b: string): string {
    const id = this.add(definitionId, undefined, -1);
    this.link(a, id, "a");
    this.link(b, id, "b");
    this.outputs.set(id, "out-result");
    return id;
  }

  builtin(id: string, inputs: Record<string, string>): string {
    const node = this.add(`fn.${id}`, undefined, -1);
    for (const [port, source] of Object.entries(inputs)) this.link(source, node, port);
    this.outputs.set(node, "out-result");
    return node;
  }

  call(name: string, args: string[]): string {
    const id = this.add("call.fn", { fnName: name }, -1);
    args.forEach((arg, index) => this.link(arg, id, `arg${index}`));
    this.outputs.set(id, "out-result");
    return id;
  }

  length(source: string): string {
    const id = this.add("call.len", undefined, -1);
    this.link(source, id, "arg0");
    this.outputs.set(id, "out-result");
    return id;
  }

  wire(from: string, fromHandle: string, to: string, toHandle: string): void {
    this.wires.push({ from, fromHandle, to, toHandle });
  }

  /** Place a statement in the flow and make it the new continuation. */
  step(definitionId: string, data?: Partial<GraphNodeData>): string {
    const id = this.add(definitionId, data, 0);
    for (const [node, handle] of this.tails) this.wire(node, handle, id, "execIn");
    this.tails = [[id, "execOut"]];
    return id;
  }

  /** Run `body` as the branch leaving one handle, and report where it ended. */
  private branch(from: string, handle: string, body: () => void): Tail[] {
    const saved = this.tails;
    this.tails = [[from, handle]];
    body();
    const ends = this.tails;
    this.tails = saved;
    return ends;
  }

  private add(
    definitionId: string,
    data: Partial<GraphNodeData> | undefined,
    column: number,
  ): string {
    const id = `tour_${++this.seq}`;
    const at: [number, number] = [column * COLUMN, this.row * ROW];
    this.row += 1;
    this.nodes.push({ id, definitionId, data, at });
    this.outputs.set(id, "out-value");
    return id;
  }

  private link(value: string, target: string, port: string): void {
    this.wire(value, this.outputs.get(value) ?? "out-value", target, `in-${port}`);
  }
}

/** Does the target's generator have an emitter for this standard-library node? */
function canUse(language: LanguageId, id: string): boolean {
  const spec = BUILTIN_SPECS.find((entry) => entry.id === id);
  return !!spec?.emit[language];
}

/**
 * Whether the palette offers a structural node to this target. A tour may only
 * contain a chapter a target can express, so the Errors chapter is written only
 * where Try exists — Julia has exceptions but this catalog gates the node.
 */
function offers(language: LanguageId, definitionId: string): boolean {
  const definition = getDefinition(definitionId);
  if (!definition) return false;
  return !definition.languages || definition.languages.includes(language);
}

/** The package wall: a teaching note per group and an Import node per library. */
function librariesChapter(b: TourBuilder, language: LanguageId): void {
  const entries = librariesFor(language);
  if (!entries.length) {
    b.note(
      `The file header: ${LANGUAGE_LABELS[language]} has no library catalog in this build, so the tour uses only what the language itself provides. The chapters that follow stay inside arithmetic, branches, loops and calls.`,
    );
    return;
  }

  b.note(
    `The file header: every package the catalog knows for ${LANGUAGE_LABELS[language]}, one group at a time. An Import node only names a package; the line is hoisted to the top of the file, so the wall sits first and the chapters below are the language itself. The Problems panel carries the install command for each external package, and the API Docs panel has a page per package with the calls people actually make.`,
  );

  const groups = [...new Set(entries.map((entry) => entry.group))];
  for (const group of groups) {
    const inGroup = entries.filter((entry) => entry.group === group);
    const lesson = libraryTeachingNotes("", group)[0] ?? "";
    b.note(
      `${group} — ${inGroup.length} package${inGroup.length === 1 ? "" : "s"}. ${lesson}`,
    );
    for (const entry of inGroup) {
      b.note(`${entry.label} — ${entry.summary}`);
      b.importLibrary(entry.id);
    }
  }
}

function buildTour(language: LanguageId): Preset {
  const b = new TourBuilder();
  // Assembly has integers, a stack and calls: no strings, lists, exceptions or
  // packages. The tour follows what the target can actually express instead of
  // loading nodes its generator would only warn about.
  const rich = language !== "asm";
  let chapter = 0;
  const heading = (title: string) => b.note(`${++chapter}. ${title}`);

  b.start();
  // The header comes first so every target hands the reader a program that
  // starts with its imports and definitions, the way a real source file does.
  librariesChapter(b, language);

  heading(
    rich
      ? `Values and arithmetic. Literals hold data, Declare names it, Get Variable reads it, and Print shows the result. Arithmetic nodes nest: the output of one feeds the input of the next.`
      : `Registers, the stack and arithmetic. Number nodes push a value, an arithmetic node pops two and pushes the result, and Declare stores it in a labelled slot in memory.`,
  );
  b.declare("tour_total", b.binary("math.add", b.num("2"), b.num("3")));
  b.declare("tour_scaled", b.binary("math.mul", b.read("tour_total"), b.num("4")));
  b.declare("tour_rest", b.binary("math.mod", b.num("17"), b.num("5")));
  b.print(b.read("tour_total"));
  b.print(b.read("tour_scaled"));
  b.print(b.read("tour_rest"));

  heading(
    `Decisions. A Comparison turns two values into true or false; If runs exactly one branch; And, Or and Not combine tests. Both branches rejoin the flow, so the statements after an If run once either way.`,
  );
  b.ifElse(
    b.binary("logic.gt", b.read("tour_scaled"), b.num("10")),
    () => b.print(rich ? b.text("scaled is large") : b.num("1")),
    () => b.print(rich ? b.text("scaled is small") : b.num("0")),
  );
  const inRange = b.binary(
    "logic.and",
    b.binary("logic.gt", b.read("tour_scaled"), b.num("15")),
    b.binary("logic.lt", b.read("tour_scaled"), b.num("25")),
  );
  b.ifElse(
    inRange,
    () => b.print(rich ? b.text("in range") : b.num("1")),
    () => b.print(rich ? b.text("out of range") : b.num("0")),
  );
  // An if/else chain: the else branch of the first test holds the next test.
  b.ifElse(
    b.binary("logic.gte", b.read("tour_scaled"), b.num("50")),
    () => b.print(rich ? b.text("big") : b.num("2")),
    () =>
      b.ifElse(
        b.binary("logic.gte", b.read("tour_scaled"), b.num("20")),
        () => b.print(rich ? b.text("medium") : b.num("1")),
        () => b.print(rich ? b.text("small") : b.num("0")),
      ),
  );

  heading(
    `Loops. While tests its condition before every pass and runs the Body pin while it holds; the body must move the condition towards false. Continue skips to the next pass, Break leaves the loop, and a loop can contain another loop.`,
  );
  b.declare("tour_i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_i"), b.num("6")), () => {
    // Increment first so every pass makes progress, then filter with Continue.
    b.augment("tour_i", "+", b.num("1"));
    b.ifElse(
      b.binary("logic.eq", b.read("tour_i"), b.num("2")),
      () => {
        b.note("Continue: skip this pass and test the condition again");
        b.step("flow.continue");
      },
      () => b.print(b.read("tour_i")),
    );
  });
  b.declare("tour_j", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_j"), b.num("10")), () => {
    b.augment("tour_j", "+", b.num("1"));
    b.ifElse(
      b.binary("logic.eq", b.read("tour_j"), b.num("4")),
      () => {
        b.note("Break: leave the loop immediately");
        b.step("flow.break");
      },
      () => b.print(b.read("tour_j")),
    );
  });
  b.declare("tour_row", b.num("1"));
  b.whileLoop(b.binary("logic.lte", b.read("tour_row"), b.num("3")), () => {
    b.declare("tour_col", b.num("1"));
    b.whileLoop(b.binary("logic.lte", b.read("tour_col"), b.num("3")), () => {
      b.print(b.binary("math.mul", b.read("tour_row"), b.read("tour_col")));
      b.augment("tour_col", "+", b.num("1"));
    });
    b.augment("tour_row", "+", b.num("1"));
  });

  heading(
    rich
      ? `Functions. Function defines a named block with parameters, Return hands one value back, and Call Function runs it with arguments. A function can hold a loop of its own, and the main flow keeps running after the call returns.`
      : `Functions. Function defines a named block, Return hands one value back, and Call Function runs it. This backend passes no parameters, so the examples read and write the memory the file itself declares.`,
  );
  if (rich) {
    b.defineFunction("tour_double", ["n"], () =>
      b.ret(b.binary("math.mul", b.read("n"), b.num("2"))),
    );
    b.declare("tour_doubled", b.call("tour_double", [b.num("21")]));
    b.print(b.read("tour_doubled"));
    b.defineFunction("tour_sum_to", ["limit"], () => {
      b.declare("tour_fn_total", b.num("0"));
      b.declare("tour_fn_i", b.num("1"));
      b.whileLoop(b.binary("logic.lte", b.read("tour_fn_i"), b.read("limit")), () => {
        b.augment("tour_fn_total", "+", b.read("tour_fn_i"));
        b.augment("tour_fn_i", "+", b.num("1"));
      });
      b.ret(b.read("tour_fn_total"));
    });
    b.print(b.call("tour_sum_to", [b.num("10")]));
  } else {
    b.defineFunction("tour_double", [], () =>
      b.ret(b.binary("math.mul", b.num("21"), b.num("2"))),
    );
    b.print(b.call("tour_double", []));
    b.defineFunction("tour_sum_to", [], () => {
      b.declare("tour_fn_total", b.num("0"));
      b.declare("tour_fn_i", b.num("1"));
      b.whileLoop(b.binary("logic.lte", b.read("tour_fn_i"), b.num("10")), () => {
        b.augment("tour_fn_total", "+", b.read("tour_fn_i"));
        b.augment("tour_fn_i", "+", b.num("1"));
      });
      b.ret(b.read("tour_fn_total"));
    });
    b.print(b.call("tour_sum_to", []));
  }

  if (rich) {
    heading(
      `Text. Trim, Upper, Replace and Concatenate build new strings, To Number parses digits, and Contains answers a question about a string. Strings are values like any other: they can be stored, compared, printed and returned.`,
    );
    b.declare("tour_raw", b.text("  Hello World  "));
    b.declare("tour_trimmed", b.builtin("str.trim", { s: b.read("tour_raw") }));
    b.declare("tour_loud", b.builtin("str.upper", { s: b.read("tour_trimmed") }));
    b.declare(
      "tour_swapped",
      b.builtin("str.replace", {
        s: b.read("tour_loud"),
        from: b.text("WORLD"),
        to: b.text("TOUR"),
      }),
    );
    b.declare(
      "tour_message",
      b.binary("str.concat", b.read("tour_swapped"), b.text("!")),
    );
    b.print(b.read("tour_message"));
    b.declare("tour_number", b.builtin("str.toNumber", { s: b.text("42") }));
    b.print(b.read("tour_number"));

    // Split and join are the two halves of every parsing task: cut the text
    // apart, count the fields, then write them back with a different separator.
    if (canUse(language, "str.split") && canUse(language, "str.join")) {
      b.declare(
        "tour_fields",
        b.builtin("str.split", { s: b.text("alpha,beta,gamma"), sep: b.text(",") }),
      );
      b.declare("tour_field_count", b.length(b.read("tour_fields")));
      b.print(b.read("tour_field_count"));
      b.declare(
        "tour_rejoined",
        b.builtin("str.join", { list: b.read("tour_fields"), sep: b.text(" / ") }),
      );
      b.print(b.read("tour_rejoined"));
    }
    if (canUse(language, "str.repeat")) {
      b.declare("tour_rule", b.builtin("str.repeat", { s: b.text("-"), n: b.num("12") }));
      b.print(b.read("tour_rule"));
    }
    b.ifElse(
      b.builtin("str.contains", { s: b.read("tour_message"), needle: b.text("TOUR") }),
      () => b.print(b.text("the message mentions the tour")),
      () => b.print(b.text("the message does not mention the tour")),
    );

    heading(
      `Collections. A list literal holds several values; Length and Sum summarise it, Sort and Reverse reorder it, an index reads one item, and For Each visits every item in order.`,
    );
    b.declare("tour_nums", b.list("5, 3, 9, 1"));
    b.declare("tour_count", b.length(b.read("tour_nums")));
    b.print(b.read("tour_count"));
    b.declare("tour_list_sum", b.builtin("list.sum", { list: b.read("tour_nums") }));
    b.print(b.read("tour_list_sum"));
    b.declare("tour_sorted", b.builtin("list.sort", { list: b.read("tour_nums") }));
    b.print(b.read("tour_sorted"));
    b.declare(
      "tour_reversed",
      b.builtin("list.reverse", { list: b.read("tour_sorted") }),
    );
    b.print(b.read("tour_reversed"));
    if (canUse(language, "list.get")) {
      b.declare(
        "tour_first",
        b.builtin("list.get", { list: b.read("tour_sorted"), i: b.num("0") }),
      );
      b.print(b.read("tour_first"));
    }
    if (canUse(language, "list.contains")) {
      b.ifElse(
        b.builtin("list.contains", { list: b.read("tour_nums"), value: b.num("9") }),
        () => b.print(b.text("9 is in the list")),
        () => b.print(b.text("9 is missing")),
      );
    }
    b.forEach(b.read("tour_sorted"), "tour_item", () => b.print(b.read("tour_item")));

    if (offers(language, "flow.try")) {
      heading(
        `Errors. Try runs its body; if anything inside raises, execution jumps to the Catch pin with the error bound to a variable. The statements after the Try run either way, which is what makes a handler safe to add later.`,
      );
      b.tryCatch(
        "tour_problem",
        () => {
          // A zero read through a call, not a literal: Rust rejects a literal
          // division by zero at compile time instead of raising at run time.
          b.declare("tour_zero", b.builtin("str.toNumber", { s: b.text("0") }));
          b.print(b.binary("math.div", b.num("1"), b.read("tour_zero")));
        },
        () => b.print(b.text("caught the division by zero")),
      );
      b.print(b.text("after the try"));
    } else {
      heading(
        `Errors. This target has no Try node in the palette, so the tour stops before it: the chapter would generate a warning instead of a program. The statements above are the whole language as this canvas models it.`,
      );
      b.print(b.text("end of the tour"));
    }
  }

  return {
    id: `tour-${language}`,
    label: `${LANGUAGE_LABELS[language]}: full tour`,
    hint: rich
      ? `Every ${LANGUAGE_LABELS[language]} library, then basics to advanced`
      : "Registers, arithmetic, branches, loops and calls",
    language,
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The CSS tour. A stylesheet has no statements, so the tour covers the one
 * thing the target can express: a library header and a chain of custom
 * properties built from arithmetic, each of which a hand-written rule can read
 * with `var(--name)`.
 */
function buildStylesheetTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "css");

  b.note(
    "A stylesheet has no statements: every declaration below becomes a custom property inside a :root block, and any rule in the document can read it with var(--name). This is the smallest useful thing a graph can write in CSS, and the few nodes the palette offers are exactly the ones this target can express.",
  );

  b.note(
    "Start with a spacing scale: one number, then arithmetic over it. Each Declare node writes a declaration and each Read node becomes var(--name), so the values compose the way hand-written custom properties do.",
  );
  b.declare("space", b.num("8"));
  b.declare("gap", b.binary("math.mul", b.read("space"), b.num("2")));
  b.declare("total", b.binary("math.add", b.read("gap"), b.num("4")));

  b.note(
    "Augment reads the current value and writes it back: --total: calc(var(--total) + 1). That is the only mutation a stylesheet needs, because the cascade, not the program, decides what wins.",
  );
  b.augment("total", "+", b.num("1"));

  b.note(
    "Use the result in a rule: .card { padding: var(--total); margin: var(--gap); } — the stylesheet this graph produces is a theme layer, and the rules that consume it live in your CSS file.",
  );

  return {
    id: "tour-css",
    label: `${LANGUAGE_LABELS.css}: stylesheet tour`,
    hint: "Imports, custom properties and calc",
    language: "css",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The Bash tour. Bash has no lists, records or exceptions, so the tour stays
 * with what a shell really does: arithmetic, text, a branch, a counting loop
 * and a function whose result is its output.
 */
function buildBashTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "bash");

  b.note(
    "Bash is arithmetic, text, branches and loops over words. A list is a whitespace-separated string: the List literal writes one, Length counts its words, and For Each splits it back into items. Records and exceptions are still hidden for this target.",
  );
  b.declare("total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("total"));
  b.declare("label", b.text("bash"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("label")));

  b.ifElse(
    b.binary("logic.gt", b.read("total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.declare("i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("i"), b.num("3")), () => {
    b.augment("i", "+", b.num("1"));
    b.print(b.read("i"));
  });

  b.defineFunction("double", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("double", [b.num("21")]));

  b.note(
    "Collections. The List literal writes a string of words; Length counts them, Sum adds them, Sort orders them, and For Each splits the string back into one item at a time. A word that contains a space cannot be held this way, which is why this target still hides the index and insert nodes.",
  );
  b.declare("tour_words", b.list("red green blue"));
  b.declare("tour_word_count", b.length(b.read("tour_words")));
  b.print(b.read("tour_word_count"));
  b.declare("tour_numbers", b.list("5, 3, 9, 1"));
  b.print(b.builtin("list.sum", { list: b.read("tour_numbers") }));
  b.print(b.builtin("list.sort", { list: b.read("tour_numbers") }));
  b.forEach(b.read("tour_numbers"), "tour_number", () => b.print(b.read("tour_number")));

  return {
    id: "tour-bash",
    label: `${LANGUAGE_LABELS.bash}: shell tour`,
    hint: "Arithmetic, text, branches, loops and functions",
    language: "bash",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The Pascal tour. Pascal declares variables before `begin`, so a Declare node
 * is an assignment to a variable the wrapper hoisted into the `var` block. The
 * target has no lists, records or exceptions, so the tour stays with numbers,
 * text, a branch, a counting loop and a function that assigns its own name.
 */
function buildPascalTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "pascal");

  b.note(
    "Pascal is numbers, text, branches, loops and routines. There is no list or record value and no exception here: the palette hides those nodes for this target.",
  );
  b.declare("total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("total"));
  b.declare("tag", b.text("pascal"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tag")));

  b.ifElse(
    b.binary("logic.gt", b.read("total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.declare("i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("i"), b.num("3")), () => {
    b.augment("i", "+", b.num("1"));
    b.print(b.read("i"));
  });

  b.defineFunction("twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("twice", [b.num("21")]));

  return {
    id: "tour-pascal",
    label: `${LANGUAGE_LABELS.pascal}: program tour`,
    hint: "Hoisted variables, text, branches, loops and routines",
    language: "pascal",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The C tour, reused for Cilk. C here is whole numbers, text, branches, loops
 * and routines; a list, a record and an exception have no C spelling without a
 * library, so those chapters are left out and the palette hides those nodes.
 * The Cilk file is the same program with the runtime header available.
 */
function buildCTour(language: "c" | "cilk"): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, language);

  b.note(
    language === "cilk"
      ? "Cilk is C with parallel loops: the same program compiles as C, and a counted For writes `cilk_for` so the runtime can split the iterations across workers."
      : "C is numbers, text, branches, loops and routines. There is no list or record value and no exception here: the palette hides those nodes for this target.",
  );
  b.declare("total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("total"));
  b.declare("tag", b.text("c"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tag")));

  b.ifElse(
    b.binary("logic.gt", b.read("total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.declare("i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("i"), b.num("3")), () => {
    b.augment("i", "+", b.num("1"));
    b.print(b.read("i"));
  });

  b.defineFunction("twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("twice", [b.num("21")]));

  return {
    id: `tour-${language}`,
    label: `${LANGUAGE_LABELS[language]}: ${language === "cilk" ? "parallel tour" : "program tour"}`,
    hint: "Imports, numbers, text, branches, loops and routines",
    language,
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The Zig tour. Zig has no list, record or exception value here, so the tour
 * stays with whole numbers, text, a branch, a loop and a function.
 */
function buildZigTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "zig");

  b.note(
    "Zig is numbers, text, branches, loops and routines. There is no list or record value and no exception here: the palette hides those nodes for this target.",
  );
  b.declare("total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("total"));
  b.declare("tag", b.text("zig"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tag")));

  b.ifElse(
    b.binary("logic.gt", b.read("total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.declare("i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("i"), b.num("3")), () => {
    b.augment("i", "+", b.num("1"));
    b.print(b.read("i"));
  });

  b.defineFunction("twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("twice", [b.num("21")]));

  return {
    id: "tour-zig",
    label: `${LANGUAGE_LABELS.zig}: program tour`,
    hint: "Imports, numbers, text, branches, loops and routines",
    language: "zig",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The Lisp tour. The constrained Lisp target has numbers, text, branches,
 * loops and routines; lists, records and exceptions are gated, so the tour
 * stays with forms a Common Lisp reader accepts on its own.
 */
function buildLispTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "lisp");

  b.note(
    "Lisp is a sequence of forms. Declarations are defparameter, later writes are setq, if and loop open a progn, and every block closes with double parens.",
  );
  b.declare("total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("total"));
  b.declare("tag", b.text("lisp"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tag")));

  b.ifElse(
    b.binary("logic.gt", b.read("total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.declare("i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("i"), b.num("3")), () => {
    b.augment("i", "+", b.num("1"));
    b.print(b.read("i"));
  });

  b.defineFunction("twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("twice", [b.num("21")]));

  return {
    id: "tour-lisp",
    label: `${LANGUAGE_LABELS.lisp}: form tour`,
    hint: "Imports, forms, branches, loops and routines",
    language: "lisp",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The HLSL tour. A shader has no console, so this tour never prints: every
 * chapter accumulates into `color`, the float4 the entry point declares and
 * returns. Print, Import, lists, records, text and errors are gated for this
 * target, so the chapters are values, decisions, bounded loops and float
 * functions.
 */
function buildHlslTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "hlsl");

  b.note(
    "A shader is not a console program. The file is one pixel shader — float4 main(float2 uv : TEXCOORD0) : SV_Target — that runs once per covered pixel and returns that pixel's colour. There is no Print here: the entry declares float4 color = float4(0, 0, 0, 1) above these statements and returns it below them, so every chapter adds to the colour you will see. Loops are bounded: a While carries an iteration guard and a counted For is a plain C-style for.",
  );

  b.note(
    "1. Values and arithmetic. A Number is a float, Declare names a value, Get Variable reads it, and the arithmetic nodes nest. The result is accumulated into color instead of printed; Modulo is fmod, because HLSL's % is integer-only.",
  );
  b.declare("tour_total", b.binary("math.add", b.num("0.2"), b.num("0.3")));
  b.declare("tour_scaled", b.binary("math.mul", b.read("tour_total"), b.num("0.4")));
  b.declare("tour_rest", b.binary("math.mod", b.num("0.7"), b.num("0.4")));
  b.augment("color", "+", b.read("tour_total"));
  b.augment("color", "+", b.read("tour_scaled"));
  b.augment("color", "+", b.read("tour_rest"));

  b.note(
    "2. Decisions. A Comparison is a bool; If runs exactly one branch and both branches rejoin the flow. A shader branches per pixel, so this is how a graph picks between two shades.",
  );
  b.ifElse(
    b.binary("logic.gt", b.read("tour_scaled"), b.num("0.1")),
    () => b.augment("color", "+", b.num("0.1")),
    () => b.augment("color", "+", b.num("0.05")),
  );
  b.ifElse(
    b.binary(
      "logic.and",
      b.binary("logic.gt", b.read("tour_scaled"), b.num("0.05")),
      b.binary("logic.lt", b.read("tour_scaled"), b.num("0.5")),
    ),
    () => b.augment("color", "+", b.num("0.02")),
    () => b.augment("color", "+", b.num("0.01")),
  );

  b.note(
    "3. Bounded loops. While tests its condition before every pass, the body moves the condition towards false, and the generator adds a guard counter that stops the loop after 1024 passes. A loop can contain another loop; the guards have names of their own, so nesting is safe.",
  );
  b.declare("tour_i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_i"), b.num("4")), () => {
    b.augment("tour_i", "+", b.num("1"));
    b.augment("color", "+", b.binary("math.mul", b.read("tour_i"), b.num("0.01")));
  });
  b.declare("tour_row", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_row"), b.num("2")), () => {
    b.augment("tour_row", "+", b.num("1"));
    b.declare("tour_col", b.num("0"));
    b.whileLoop(b.binary("logic.lt", b.read("tour_col"), b.num("2")), () => {
      b.augment("tour_col", "+", b.num("1"));
      b.augment("color", "+", b.num("0.005"));
    });
  });

  b.note(
    "4. Functions. Function defines a named float helper with parameters, Return hands one value back, and Call Function runs it. Helpers are written above the entry point, and every path of a typed function returns a value.",
  );
  b.defineFunction("tour_luminance", ["r", "g"], () =>
    b.ret(
      b.binary(
        "math.add",
        b.binary("math.mul", b.read("r"), b.num("0.3")),
        b.binary("math.mul", b.read("g"), b.num("0.6")),
      ),
    ),
  );
  b.declare("tour_grey", b.call("tour_luminance", [b.num("0.2"), b.num("0.4")]));
  b.augment("color", "+", b.read("tour_grey"));
  b.defineFunction("tour_sum_to", ["limit"], () => {
    b.declare("tour_fn_total", b.num("0"));
    b.declare("tour_fn_i", b.num("0"));
    b.whileLoop(b.binary("logic.lt", b.read("tour_fn_i"), b.read("limit")), () => {
      b.augment("tour_fn_i", "+", b.num("1"));
      b.augment("tour_fn_total", "+", b.read("tour_fn_i"));
    });
    b.ret(b.read("tour_fn_total"));
  });
  b.declare("tour_sum", b.call("tour_sum_to", [b.num("3")]));
  b.augment("color", "+", b.binary("math.mul", b.read("tour_sum"), b.num("0.01")));

  b.note(
    "That is the whole shader. Read the generated file as one entry point: the coordinates arrive in uv, the statements above run per pixel, and the last line returns color. A graph that declares its own color replaces the default one, and a scalar one is splatted into RGBA on return, so Raw Code can own the accumulator.",
  );

  return {
    id: "tour-hlsl",
    label: `${LANGUAGE_LABELS.hlsl}: shader tour`,
    hint: "A pixel shader: values, decisions, bounded loops and float functions",
    language: "hlsl",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The ILE RPG tour. RPG declares in a section and writes statements as opcodes,
 * so the tour uses numbers, text, a branch, a loop and a subprocedure — the
 * nodes the palette offers for this target.
 */
function buildRpgTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "rpg");

  b.note(
    "ILE RPG, free-form. The file opens with **free, declares its variables in a dcl-s section, then runs the calculations; a subprocedure is dcl-proc … end-proc with its prototype in dcl-pi. RPG declares in a section rather than in the middle of a statement, so each scope gets one: the program's above the calculations, a procedure's after its end-pi, which is what makes those variables local to it.",
  );

  b.note(
    "1. Values and text. Declare names a value with dcl-s (int(20) here, varchar(256) for text), Get Variable reads it, and Print is dsply — %char converts a number, because dsply wants character data.",
  );
  b.declare("tour_total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("tour_total"));
  b.declare("tour_tag", b.text("rpg"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tour_tag")));

  b.note(
    "2. A decision. If … endif wraps its branch, else … runs the other one, and both rejoin the flow after endif.",
  );
  b.ifElse(
    b.binary("logic.gt", b.read("tour_total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.note(
    "3. A loop. dow tests before every pass and enddo closes the body, which moves the counter towards the end of the loop.",
  );
  b.declare("tour_i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_i"), b.num("3")), () => {
    b.augment("tour_i", "+", b.num("1"));
    b.print(b.read("tour_i"));
  });

  b.note(
    "4. A subprocedure. Function declares dcl-proc with a dcl-pi prototype, Return hands one value back, and Call Function runs it.",
  );
  b.defineFunction("tour_twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("tour_twice", [b.num("21")]));

  b.note(
    "That is the whole program. There is no list, record, exception or module here, so those nodes are hidden for this target. Run and Check syntax explain that RPG needs an IBM i or a cross-compiler, which this machine does not have.",
  );

  return {
    id: "tour-rpg",
    label: `${LANGUAGE_LABELS.rpg}: program tour`,
    hint: "Declarations, dsply, branches, loops and subprocedures",
    language: "rpg",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/**
 * The Lean 4 tour. Lean is expression-based and indentation-based: the program
 * is a `def main : IO Unit := do` block, a studio function is `Id.run do`, and
 * every block ends where the indentation returns.
 */
function buildLeanTour(): Preset {
  const b = new TourBuilder();
  b.start();
  librariesChapter(b, "lean");

  b.note(
    "Lean 4. The file is a def main : IO Unit := do block: `let mut` declares a mutable local, `:=` writes it, and IO.println prints. Blocks are indentation, so an if ends where its body stops being indented — there are no braces.",
  );

  b.note(
    "1. Values and text. A Number is Int (Float when the graph writes a decimal), Declare is `let mut`, and text is String with `++` joining two values.",
  );
  b.declare("tour_total", b.binary("math.add", b.num("2"), b.num("3")));
  b.print(b.read("tour_total"));
  b.declare("tour_tag", b.text("lean"));
  b.print(b.binary("str.concat", b.text("hello "), b.read("tour_tag")));

  b.note(
    "2. A decision. `if cond then` opens the true branch, `else` the other, and both rejoin the flow afterwards.",
  );
  b.ifElse(
    b.binary("logic.gt", b.read("tour_total"), b.num("4")),
    () => b.print(b.text("total is more than four")),
    () => b.print(b.text("total is four or less")),
  );

  b.note(
    "3. A loop. `while cond do` repeats its body, and the body moves the condition towards false.",
  );
  b.declare("tour_i", b.num("0"));
  b.whileLoop(b.binary("logic.lt", b.read("tour_i"), b.num("3")), () => {
    b.augment("tour_i", "+", b.num("1"));
    b.print(b.read("tour_i"));
  });

  b.note(
    "4. A function. Lean functions are pure, so a studio Function is `def f (n : Int) : Int := Id.run do` with an explicit `return`: the same do-notation, run in the identity monad. Call Function applies it.",
  );
  b.defineFunction("tour_twice", ["n"], () => {
    b.ret(b.binary("math.mul", b.read("n"), b.num("2")));
  });
  b.print(b.call("tour_twice", [b.num("21")]));

  b.note(
    "That is the whole program. Records, mutable fields, exceptions and context managers are not part of this target, so those nodes are hidden. Check syntax uses the local lean when it is installed, and says so when it is not.",
  );

  return {
    id: "tour-lean",
    label: `${LANGUAGE_LABELS.lean}: program tour`,
    hint: "do blocks, let mut, branches, loops and Id.run functions",
    language: "lean",
    group: "Language tours",
    nodes: b.nodes,
    wires: b.wires,
  };
}

/** One tour per target, in the order the targets appear in the toolbar. */
export const LANGUAGE_TOURS: Preset[] = [
  ...([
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
    "powershell",
    "swift",
    "lua",
    "perl",
    "sql",
    "julia",
    "asm",
  ] as LanguageId[]).map(buildTour),
  buildStylesheetTour(),
  buildBashTour(),
  buildPascalTour(),
  buildCTour("c"),
  buildCTour("cilk"),
  buildZigTour(),
  buildLispTour(),
  buildHlslTour(),
  buildRpgTour(),
  buildLeanTour(),
];
