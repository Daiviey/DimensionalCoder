import type { BlueprintEdge, BlueprintNode, LanguageId } from "../model/types";

export interface GenerateResult {
  code: string;
  warnings: string[];
}

export interface CodeGenerator {
  id: LanguageId;
  label: string;
  generate(): GenerateResult;
}