import type { BlueprintEdge, BlueprintNode, LanguageId } from "../model/types";
import { CLikeGenerator, type Cfg } from "./clike";

/**
 * C11, and Cilk as the same language with `cilk_for`.
 *
 * C is a whole-number, text and boolean target here: a list, a record and an
 * exception have no C spelling without pulling in a library, so those nodes are
 * hidden for it. Numbers are `long long`, text is `const char *` and a boolean
 * is an `int`, exactly as a hand-written C program would choose.
 *
 * `%` goes through `studioMod` because C's remainder keeps the sign of the
 * dividend, and string concatenation goes through `studioConcat` because C has
 * no `+` for text. Both helpers are written only when the body uses them.
 */

const STUDIO_MOD = [
  "long long studioMod(long long a, long long b) {",
  "    return ((a % b) + b) % b;",
  "}",
].join("\n");

const STUDIO_CONCAT = [
  "char *studioConcat(const char *a, const char *b) {",
  "    size_t left = strlen(a);",
  "    size_t right = strlen(b);",
  "    char *out = malloc(left + right + 1);",
  "    if (out == NULL) {",
  "        fputs(\"out of memory\\n\", stderr);",
  "        exit(1);",
  "    }",
  "    memcpy(out, a, left);",
  "    memcpy(out + left, b, right + 1);",
  "    return out;",
  "}",
].join("\n");

const cType = (type: string): string =>
  type === "string"
    ? "const char *"
    : type === "boolean"
      ? "int"
      : type === "list"
        ? "studio_list"
        : "long long";

/**
 * A list is a counted array of whole numbers. C has no container to slice, so
 * the helpers below own the storage and every list operation returns a list by
 * value (the pointer is shared, the copy is the struct). Text lists are not
 * modelled: a `const char **` list would need its own lifetime rules, and
 * claiming one without them is exactly the kind of quiet lie this project
 * avoids.
 */
const STUDIO_LIST = [
  "typedef struct {",
  "    long long *items;",
  "    long long length;",
  "} studio_list;",
  "",
  "static studio_list studio_list_make(long long count, ...) {",
  "    studio_list out;",
  "    va_list args;",
  "    out.length = count;",
  "    out.items = malloc(sizeof(long long) * (size_t)(count > 0 ? count : 1));",
  "    if (out.items == NULL) {",
  '        fputs("out of memory\\n", stderr);',
  "        exit(1);",
  "    }",
  '    va_start(args, count);',
  "    for (long long i = 0; i < count; i++) out.items[i] = va_arg(args, long long);",
  "    va_end(args);",
  "    return out;",
  "}",
  "",
  "static long long studio_list_len(studio_list list) { return list.length; }",
  "",
  "static long long studio_list_get(studio_list list, long long index) {",
  "    if (index < 0 || index >= list.length) return 0;",
  "    return list.items[index];",
  "}",
  "",
  "static long long studio_list_sum(studio_list list) {",
  "    long long total = 0;",
  "    for (long long i = 0; i < list.length; i++) total += list.items[i];",
  "    return total;",
  "}",
  "",
  "static int studio_list_has(studio_list list, long long value) {",
  "    for (long long i = 0; i < list.length; i++) if (list.items[i] == value) return 1;",
  "    return 0;",
  "}",
  "",
  "static studio_list studio_list_copy(studio_list list) {",
  "    studio_list out;",
  "    out.length = list.length;",
  "    out.items = malloc(sizeof(long long) * (size_t)(list.length > 0 ? list.length : 1));",
  "    if (out.items == NULL) {",
  '        fputs("out of memory\\n", stderr);',
  "        exit(1);",
  "    }",
  "    for (long long i = 0; i < list.length; i++) out.items[i] = list.items[i];",
  "    return out;",
  "}",
  "",
  "static studio_list studio_list_sort(studio_list list) {",
  "    studio_list out = studio_list_copy(list);",
  "    for (long long i = 1; i < out.length; i++) {",
  "        long long key = out.items[i];",
  "        long long j = i - 1;",
  "        while (j >= 0 && out.items[j] > key) {",
  "            out.items[j + 1] = out.items[j];",
  "            j--;",
  "        }",
  "        out.items[j + 1] = key;",
  "    }",
  "    return out;",
  "}",
  "",
  "static studio_list studio_list_reverse(studio_list list) {",
  "    studio_list out = studio_list_copy(list);",
  "    for (long long i = 0; i < out.length / 2; i++) {",
  "        long long swap = out.items[i];",
  "        out.items[i] = out.items[out.length - 1 - i];",
  "        out.items[out.length - 1 - i] = swap;",
  "    }",
  "    return out;",
  "}",
  "",
  "static void studio_print_list(studio_list list) {",
  '    printf("[");',
  "    for (long long i = 0; i < list.length; i++) {",
  '        printf(i ? ", %lld" : "%lld", list.items[i]);',
  "    }",
  '    printf("]\\n");',
  "}",
].join("\n");

/** Text helpers C does not ship: trim, replace, case. */
/**
 * Files: read whole text and write it back. C has no strings, so the reader
 * owns a buffer it never frees — the generated program is one straight run,
 * which is the same trade the list helpers make.
 */
const STUDIO_FILES = [
  "static const char *studio_read_file(const char *path) {",
  '    FILE *file = fopen(path, "rb");',
  '    if (!file) return "";',
  "    size_t size = 0, capacity = 4096;",
  "    char *text = malloc(capacity);",
  '    if (!text) { fclose(file); return ""; }',
  "    for (;;) {",
  "        if (size + 1024 + 1 > capacity) {",
  "            capacity *= 2;",
  "            char *bigger = realloc(text, capacity);",
  '            if (!bigger) { free(text); fclose(file); return ""; }',
  "            text = bigger;",
  "        }",
  "        size_t read = fread(text + size, 1, 1024, file);",
  "        size += read;",
  "        if (read < 1024) break;",
  "    }",
  "    text[size] = '\\0';",
  "    fclose(file);",
  "    return text;",
  "}",
  "static int studio_write_file(const char *path, const char *text) {",
  '    FILE *file = fopen(path, "wb");',
  "    if (!file) return 0;",
  "    int ok = fputs(text, file) >= 0;",
  "    fclose(file);",
  "    return ok;",
  "}",
].join("\n");

const STUDIO_TEXT = [
  "static const char *studio_upper(const char *s) {",
  "    size_t n = strlen(s);",
  "    char *out = malloc(n + 1);",
  "    if (out == NULL) { fputs(\"out of memory\\n\", stderr); exit(1); }",
  "    for (size_t i = 0; i < n; i++) out[i] = (char)toupper((unsigned char)s[i]);",
  "    out[n] = 0;",
  "    return out;",
  "}",
  "",
  "static const char *studio_lower(const char *s) {",
  "    size_t n = strlen(s);",
  "    char *out = malloc(n + 1);",
  "    if (out == NULL) { fputs(\"out of memory\\n\", stderr); exit(1); }",
  "    for (size_t i = 0; i < n; i++) out[i] = (char)tolower((unsigned char)s[i]);",
  "    out[n] = 0;",
  "    return out;",
  "}",
  "",
  "static const char *studio_trim(const char *s) {",
  "    size_t n = strlen(s);",
  "    size_t start = 0;",
  "    while (start < n && isspace((unsigned char)s[start])) start++;",
  "    while (n > start && isspace((unsigned char)s[n - 1])) n--;",
  "    char *out = malloc(n - start + 1);",
  "    if (out == NULL) { fputs(\"out of memory\\n\", stderr); exit(1); }",
  "    memcpy(out, s + start, n - start);",
  "    out[n - start] = 0;",
  "    return out;",
  "}",
  "",
  "static const char *studio_replace(const char *s, const char *from, const char *to) {",
  "    size_t fromLen = strlen(from);",
  "    size_t toLen = strlen(to);",
  "    size_t capacity = strlen(s) + 1;",
  "    char *out = malloc(capacity);",
  "    size_t used = 0;",
  "    if (out == NULL) { fputs(\"out of memory\\n\", stderr); exit(1); }",
  "    if (fromLen == 0) { strcpy(out, s); return out; }",
  "    for (size_t i = 0; s[i]; ) {",
  "        if (strncmp(s + i, from, fromLen) == 0) {",
  "            while (used + toLen + 1 > capacity) { capacity *= 2; out = realloc(out, capacity); }",
  "            memcpy(out + used, to, toLen);",
  "            used += toLen;",
  "            i += fromLen;",
  "        } else {",
  "            while (used + 2 > capacity) { capacity *= 2; out = realloc(out, capacity); }",
  "            out[used++] = s[i++];",
  "        }",
  "    }",
  "    out[used] = 0;",
  "    return out;",
  "}",
].join("\n");

/** A prototype for each routine, so `main` can call one written below it. */
function prototypes(funcs: string[]): string[] {
  const out: string[] = [];
  for (const line of funcs) {
    if (/^(?:long long|const char \*|int|void)\s+\w+\(.*\)\s*\{$/.test(line)) {
      out.push(line.replace(/\s*\{$/, ";"));
    }
  }
  return out;
}

export const makeC = (cilk: boolean) => {
  const id: LanguageId = cilk ? "cilk" : "c";
  return (nodes: BlueprintNode[], edges: BlueprintEdge[]) => {
    /** Distinct loop index per For Each, so a nested loop cannot collide. */
    let loops = 0;
    const cfg: Cfg = {
      id,
      label: cilk ? "Cilk" : "C",
      indentUnit: "    ",
      litString: (raw) => JSON.stringify(raw),
      litList: (raw) => {
        const items = raw
          .split(",")
          .map((item) => item.trim())
          .filter((item) => item.length > 0);
        return `studio_list_make(${items.length}${items.map((item) => `, ${item}LL`).join("")})`;
      },
      binOp: (op, a, b) => {
        if (op === "%") return `studioMod(${a}, ${b})`;
        const words: Record<string, string> = {
          "==": "==",
          "!=": "!=",
          and: "&&",
          or: "||",
        };
        return `(${a} ${words[op] ?? op} ${b})`;
      },
      unaryOp: (op, a) => (op === "not" ? `(!${a})` : `(-${a})`),
      lengthExpr: (arg, type) =>
        type === "list" ? `studio_list_len(${arg})` : `((long long)strlen(${arg}))`,
      concatExpr: (a, b) => `studioConcat(${a}, ${b})`,
      stmtDeclare: (name, value, type) => `${cType(type)} ${name} = ${value};`,
      stmtPrint: (value, type) =>
        type === "list"
          ? `studio_print_list(${value});`
          : type === "string"
            ? `printf("%s\\n", ${value});`
          : type === "boolean"
            ? `printf("%d\\n", ${value});`
            : `printf("%lld\\n", (long long)(${value}));`,
      ifHeader: (cond) => `if (${cond}) {`,
      whileHeader: (cond) => `while (${cond}) {`,
      forEachHeader: (target, iterable) => {
        if (!target || !iterable) return null;
        const index = `__i${++loops}`;
        // The iterable is evaluated once per condition check, so a function call
        // here would run more than once; samples and hand-built graphs pass a
        // variable, which is what the node's Over pin holds.
        return `for (long long ${index} = 0; ${index} < studio_list_len(${iterable}); ${index}++) {\n    long long ${target} = studio_list_get(${iterable}, ${index});`;
      },
      countedHeader: (name, from, to, step) =>
        cilk && step.trim() === "1"
          ? `cilk_for (long long ${name} = ${from}; ${name} < ${to}; ${name}++) {`
          : `for (long long ${name} = ${from}; ${name} < ${to}; ${name} += ${step}) {`,
      funcHeader: (name, ret, params) =>
        `${ret === "void" ? "void" : cType(ret)} ${name}(${params}) {`,
      paramType: (type) => cType(type),
      paramDecl: (type, name) => `${type} ${name}`,
      closeBlock: "}",
      semi: ";",
      nullLiteral: "NULL",
      numberSuffix: "LL",
      objectLiteral: () => "NULL",
      stmtRaise: (value) => `fprintf(stderr, "%lld\\n", (long long)(${value})); exit(1);`,
      setItem: () => "",
      tryHeader: null,
      finallyHeader: "",
      defaultReturn: (type) =>
        type === "string" ? 'return "";' : type === "boolean" ? "return 0;" : "return 0;",
      wrap: (main, funcs, info) => {
        const body = [...main, ...funcs].join("\n");
        const includes = new Set([
          "#include <stdio.h>",
          "#include <stdlib.h>",
          "#include <string.h>",
          "#include <stdarg.h>",
          "#include <ctype.h>",
          ...(cilk ? ["#include <cilk/cilk.h>"] : []),
        ]);
        for (const line of info.directives) {
          const trimmed = line.trim();
          if (/^#include\s/.test(trimmed)) includes.add(trimmed);
        }
        const lines = [...includes, ""];
        if (body.includes("studioMod(")) lines.push(STUDIO_MOD, "");
        if (body.includes("studioConcat(")) lines.push(STUDIO_CONCAT, "");
        if (body.includes("studio_list")) lines.push(STUDIO_LIST, "");
        if (body.includes("studio_read_file(") || body.includes("studio_write_file(")) {
          lines.push(STUDIO_FILES, "");
        }
        if (body.includes("studio_trim(") || body.includes("studio_replace(") ||
            body.includes("studio_upper(") || body.includes("studio_lower(")) {
          lines.push(STUDIO_TEXT, "");
        }
        const decls = prototypes(funcs);
        if (decls.length) lines.push(...decls, "");
        if (funcs.length) lines.push(...funcs, "");
        lines.push(
          "int main(void) {",
          ...main.map((line) => (line ? `    ${line}` : line)),
          "    return 0;",
          "}",
        );
        return `${lines.join("\n")}\n`;
      },
    };
    return new CLikeGenerator(nodes, edges, cfg);
  };
};

export const makeCilk = makeC(true);
