import { create } from "zustand";
import type { CadDocument } from "../../cad/document/schema";
import type { RebuildResult } from "../../cad/worker/workerProtocol";
import type { ReferenceRepairTarget, RepairCandidate, RepairOutline } from "../../cad/features/referenceRepair";

export interface ReferenceRepairFrame {
  document: CadDocument;
  session: number;
  result: RebuildResult;
  target: ReferenceRepairTarget;
}

export interface ReferenceRepairContext {
  prefix: CadDocument;
  result: RebuildResult;
  choices: RepairCandidate[];
  originals: RepairOutline[];
}

export interface ReferenceRepairPreview {
  ids: string[];
  document: CadDocument;
  result: RebuildResult;
}

export const useReferenceRepair = create<{
  frame?: ReferenceRepairFrame;
  context?: ReferenceRepairContext;
  preview?: ReferenceRepairPreview;
  ids: string[];
  busy?: boolean;
  error?: string;
}>(() => ({ ids: [] }));
