const KEYWORDS: Record<string, string> = { if: "KW_IF", else: "KW_ELSE" };
const MULTI = { "==": "EQ", "!=": "NE" };
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

function classify(text: string): string {
  if (IDENT.test(text)) {
    return KEYWORDS[text] ?? "IDENT";
  }
  return "OTHER";
}
