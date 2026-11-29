import type { LanguageId } from "../model/types";

/**
 * The short answer to "what is this language, and what is it for?", shown above
 * the reference list when a target is selected.
 *
 * Three sentences, no more: what the language is, what people build with it, and
 * what this target does differently. The per-node reference below it is for
 * looking things up; this is for choosing a target and for setting expectations
 * before the first generated file.
 */
export interface LanguageOverview {
  /** What the language is, in one line. */
  tagline: string;
  /** What people actually build with it. */
  use: string;
  /** What this target does with the graph, and the one thing to know. */
  target: string;
}

export const LANGUAGE_OVERVIEWS: Record<LanguageId, LanguageOverview> = {
  python: {
    tagline: "A readable general-purpose language, and the target this tool models most completely.",
    use: "Scripts, data cleaning, glue between tools, teaching, and any prototype where clarity beats speed.",
    target:
      "Statements are plain — no wrapper, no types to declare — and the importer runs CPython's own AST, so a Python file rebuilds the most pins of any target (92.8% of the tour's lines survive the round trip).",
  },
  cpp: {
    tagline: "C's control over memory and layout, with templates and the standard library on top.",
    use: "Games, CAD, trading systems, embedded firmware and anything where a predictable microsecond matters.",
    target:
      "Declarations are auto, lists are std::vector<int>, and C++17 is assumed. The importer reads braces, so most of the tour comes back as nodes (79.2%).",
  },
  csharp: {
    tagline: "A statically typed .NET language with a large standard library and first-class tooling.",
    use: "Windows desktop and services, Unity games, ASP.NET back ends and enterprise line-of-business apps.",
    target:
      "One Program class holds your helper methods, your functions and Main. Local declarations are var; functions return dynamic so a graph value can change type between calls.",
  },
  go: {
    tagline: "A small compiled language built for fast builds and readable concurrency.",
    use: "Network services, CLIs and infrastructure tooling — the language Docker and Kubernetes are written in.",
    target:
      "Unused imports and variables are compile errors, so the generator emits only what the program actually uses. Every list is a []int slice, and the round trip keeps about 60% of its lines.",
  },
  rust: {
    tagline: "Memory safety without a garbage collector, enforced by the compiler.",
    use: "Systems programming, command-line tools, embeds, and services that must not crash or leak.",
    target:
      "Numbers are i64, lists are Vec<i64>, bindings are let mut so assignment nodes work, and no external crate is needed — a plain rustc main.rs is enough.",
  },
  java: {
    tagline: "The long-lived JVM language: explicit types, one public class, runs everywhere.",
    use: "Back-end services, Android apps and large codebases where a stable platform outranks novelty.",
    target:
      "Numbers are long, lists are List<Long> with generated helpers, and the file must stay Main.java. Its round trip is the weakest of the compiled targets (27%), because helper bodies and generics come back reformatted.",
  },
  javascript: {
    tagline: "The browser's language, and through Node a general-purpose scripting one.",
    use: "Web front ends, small servers, build tooling and automation.",
    target:
      "The file is an ES module (main.mjs). Declarations use let because the graph may assign again, and lists and records print Python-style through a small formatter rather than as raw JSON.",
  },
  typescript: {
    tagline: "JavaScript with a type checker: same runtime, fewer surprises.",
    use: "Any codebase that outgrows plain JavaScript — front ends, Node services, shared libraries.",
    target:
      "Function signatures are annotated from the graph's port types (number, string, number[], Record<string, unknown>), and the generated helper stays valid under strict without casts.",
  },
  php: {
    tagline: "The web's default server language: request in, HTML out, deployed anywhere.",
    use: "Server-rendered sites, WordPress and Laravel applications, and small APIs.",
    target:
      "Variables carry $, text joins with ., and a list is an array that grows with array_merge because + on arrays is a key union. Output goes through echo.",
  },
  ruby: {
    tagline: "An expressive dynamic language designed to read like prose.",
    use: "Web applications (Rails), internal tooling and scripts where developer time matters more than CPU time.",
    target:
      "Blocks close with end, assignment needs no keyword, and lists print through studio_show so they read the way Python prints them.",
  },
  dart: {
    tagline: "A typed language with a fast VM and ahead-of-time compilation, built for Flutter.",
    use: "Cross-platform mobile and desktop UIs with Flutter, plus command-line and server scripts.",
    target:
      "The file supplies main() and declares variables dynamic, so a name can hold a number and later text exactly as the graph allows. Lists print through studioShow.",
  },
  powershell: {
    tagline: "A shell where commands pass objects, not text, on top of .NET.",
    use: "Windows administration, CI scripts and automation across Microsoft services.",
    target:
      "Variables carry $, comparisons are words (-eq, -gt, -and), and lists print through StudioShow. The importer reads the word operators back into the same comparison nodes.",
  },
  bash: {
    tagline: "The POSIX shell: the glue every Unix system already has.",
    use: "Glue scripts, deployment steps, cron jobs and one-off automation.",
    target:
      "Arithmetic is integer-only, so a decimal literal is reported and truncated; booleans print as 1 or 0 rather than True or False. Functions hand values back through stdout.",
  },
  swift: {
    tagline: "Apple's compiled language: safe by default, fast, and readable.",
    use: "iOS, macOS, watchOS and tvOS apps, plus server-side Swift.",
    target:
      "A file named main.swift runs top-level code, so the Start node needs no wrapper. Lists and dictionaries print through studioShow, because Swift's own printing quotes every string.",
  },
  pascal: {
    tagline: "The structured teaching language that grew into Delphi and Free Pascal.",
    use: "Legacy business software, teaching, and Free Pascal's cross-platform tooling.",
    target:
      "A program with the declarations hoisted into a var block; assignment is :=, and numbers print through StudioNum so 5 is not written 5.0000000000000000E+000. The tour round-trips byte for byte.",
  },
  c: {
    tagline: "The portable assembler: fifty years old and still the substrate of everything.",
    use: "Operating systems, firmware, language runtimes and libraries with an ABI to keep.",
    target:
      "Numbers are long long, text is const char * and a boolean is int. Printing needs the right printf format, and the generator picks it per value rather than guessing %d for everything.",
  },
  cilk: {
    tagline: "C with three keywords for fork-join parallelism: cilk_for, cilk_spawn, cilk_sync.",
    use: "Parallel loops and divide-and-conquer code on shared memory, mostly in research and HPC.",
    target:
      "A counted loop with step 1 becomes cilk_for so the runtime can split the iterations; every other construct is ordinary C. It needs a compiler with Cilk Plus support to build.",
  },
  zig: {
    tagline: "A modern systems language with manual memory, no hidden control flow and C interop.",
    use: "Systems and embedded work, and replacing C in build-critical places — Zig also ships a C compiler.",
    target:
      "Numbers are i64, text is []const u8, and printing goes through std.debug.print, whose format string is checked at compile time. Every value is typed; there is no auto.",
  },
  lisp: {
    tagline: "Prefix notation where code is data — the oldest surviving high-level language family.",
    use: "Symbolic maths, AI research, rapid prototyping, and Emacs configuration; this target is Common Lisp on SBCL.",
    target:
      "Every block is a form that opens two parens and closes with )), declarations are defparameter and later writes are setq. Arithmetic is exact: / yields a rational, not a float.",
  },
  lua: {
    tagline: "A tiny, fast, embeddable scripting language with exactly one data structure: the table.",
    use: "Game scripting (LÖVE, Roblox, addons), embedded configuration, and glue inside C applications.",
    target:
      "One chunk, local declarations, blocks closed by end, and 1-based tables — the generator adds one to every index so the graph stays 0-based. The tour now round-trips byte for byte.",
  },
  perl: {
    tagline: "The original text-processing language: sigils, regular expressions, and thirty years of CPAN.",
    use: "Log and text munging, sysadmin automation, bioinformatics, and legacy web back ends.",
    target:
      "Scalars are $ and arrays @, text joins with ., and blocks close with }. The sigil follows the value's type, which is why the importer tracks what a name holds. The tour round-trips byte for byte.",
  },
  sql: {
    tagline: "Declarative queries for relational data — plus PL/pgSQL when the work needs a program.",
    use: "Reporting, data migration, business logic close to the data, and analytics.",
    target:
      "The graph becomes one DO block with every variable in its DECLARE section; printed values are RAISE NOTICE lines, so run it with psql to see them.",
  },
  hlsl: {
    tagline: "Microsoft's shader language for Direct3D: the code that runs once per pixel.",
    use: "Game and rendering effects, post-processing, procedural materials.",
    target:
      "Not a program at all: one pixel shader that returns a colour. There is no stdout, so the graph accumulates into color and Print, text, lists and records are not offered.",
  },
  css: {
    tagline: "The web's stylesheet language: selectors and properties, with no statements at all.",
    use: "Every web page and app — layout, theming, animation.",
    target:
      "Not a program either: declarations become custom properties in :root, arithmetic is wrapped in calc(), and each reference is var(--name) so the output composes with hand-written rules.",
  },
  rpg: {
    tagline: "IBM's business language for the i (AS/400), still moving a lot of the world's transactions.",
    use: "ERP, banking and insurance back ends on IBM i.",
    target:
      "Free-form ILE RPG: dcl-s declarations and keyword-ended blocks (endif;, enddo;). Building it needs IBM i or an RPGLE cross-compiler, so the check here is syntax, not execution.",
  },
  lean: {
    tagline: "An interactive theorem prover and programming language where proofs are checked.",
    use: "Formal mathematics (Mathlib), verified software, and teaching proof.",
    target:
      "The graph becomes a Lean file that typechecks with lean main.lean, and lean --run executes it. Values are typed rather than dynamic, so a mismatch is a compile error instead of a surprise at runtime.",
  },
  julia: {
    tagline: "A dynamic language for numerical work that compiles to fast native code.",
    use: "Scientific computing, data analysis, optimisation, and replacing Python + NumPy + C loops.",
    target:
      "function … end blocks, println, and 1-based arrays the generator shifts for you. The tour now round-trips byte for byte, helper calls included.",
  },
  asm: {
    tagline: "The machine's own instruction set, written by hand.",
    use: "Bootloaders, kernels, exploit research, and the one hot loop a compiler refused to fix.",
    target:
      "Linux x86-64 with syscalls only and no libc: variables are 8-byte slots in .bss, printing means the write syscall, and the importer keeps the file as one raw block because instructions have no pins.",
  },
};
