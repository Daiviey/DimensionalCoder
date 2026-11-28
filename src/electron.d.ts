export {};

export interface DesktopSaveRequest {
  filename?: string;
  content: string;
  title?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface DesktopOpenRequest {
  title?: string;
  filters?: { name: string; extensions: string[] }[];
}

export interface DesktopOpenResult {
  canceled: boolean;
  path?: string;
  name?: string;
  content?: string;
}

export interface DesktopRunRequest {
  language: string;
  code: string;
  filename?: string;
}

export interface DesktopRunResult {
  ok: boolean;
  exitCode?: number;
  command?: string;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut?: boolean;
  hint?: string;
}

export interface DesktopSyntaxRequest {
  language: string;
  code: string;
  filename?: string;
}

export interface DesktopSyntaxResult {
  /** False when no compiler/parser for this target is installed or applicable. */
  checked: boolean;
  ok: boolean;
  command?: string;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut?: boolean;
  hint?: string;
}

export interface DesktopPythonAstReply {
  ok: boolean;
  /** `ast.parse` output from CPython, already converted to plain data. */
  ast?: any;
  comments?: { line: number; text: string }[];
  version?: string;
  error?: string;
}

export interface DesktopToolchains {
  python: string | null;
  cpp: string | null;
  csharp: string | null;
  go: string | null;
  rust: string | null;
  java: string | null;
  sql: string | null;
  asm: string | null;
  platform: string;
}

declare global {
  interface Window {
    studio?: {
      isDesktop: true;
      saveFile: (request: DesktopSaveRequest) => Promise<{
        canceled: boolean;
        path?: string;
        name?: string;
      }>;
      openFile: (request?: DesktopOpenRequest) => Promise<DesktopOpenResult>;
      run: (request: DesktopRunRequest) => Promise<DesktopRunResult>;
      checkSyntax: (request: DesktopSyntaxRequest) => Promise<DesktopSyntaxResult>;
      toolchains: () => Promise<DesktopToolchains>;
      pythonAst: (source: string) => Promise<DesktopPythonAstReply>;
    };
  }
}
