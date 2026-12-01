import { useReferenceRepair } from "./referenceRepairState";
import { useCommandPlan } from "../../state/commandPlanState";
import { useManufacturingCoach } from "./manufacturingCoachState";
import { useProductFamily } from "./productFamilyState";
import { useShopDrawing } from "./shopDrawingState";
import { useFittedPart } from "./fittedPartState";
import { useShell } from "../../state/shellDraftState";
import { useHardwarePreset } from "../../state/hardwarePresetState";
import { useViewerState } from "../../state/viewerState";
import { useComponentPlacement } from "./componentPlacementState";
import { usePartLibrary } from "./partLibraryState";
import { useProjectDrop } from "./projectDropCommand";
import { useStepImport } from "./stepImportState";
import { useStepExport } from "./stepExportState";
import { useInspectionState } from "../../state/inspectionState";
import { useSketchProjection } from "./sketchProjectionState";
import { useReusablePart } from "./reusablePartState";
import { useFacePocket } from "./facePocketCommand";
import { useCombine, useFeaturePattern, useSplitBody } from "./interactionDraftState";
import { useSketchReplication } from "./sketchReplicationState";
import { useSketchOffset } from "./sketchOffsetState";
import { useAiFeatureAddition } from "./aiFeatureAdditionState";
import { useSketchTrimExtend } from "./sketchTrimExtendCommand";
import { useContextualConstraintDraft } from "./contextualConstraintCommand";
import { useSolidDimensionEdit } from "./solidDimensionCommand";
import { useSketchSolidHandoff } from "./sketchSolidHandoffCommand";
import { useSketchRefinement } from "./sketchRefinementCommand";
import { useFileJobs } from "../../persistence/fileJobs";
import { useOperationDrop } from "./operationDropCommand";
import { useExtrudeDraft } from "./extrudeCommand";
import { useHoleDraft } from "./holeCommand";
import { useModelingDraft } from "./modelingDraftCommand";
import { useProjectWorkflow } from "./projectWorkflowCommand";
import { useGuidedHole } from "./guidedHoleCommand";
import { useSketchCanvas } from "./sketchCanvasCommand";
import { useShallow } from "zustand/react/shallow";
import { useCadStore } from "../../state/useCadStore";
import { selectCommandEnablement } from "./commandRegistry";
import { useTargetScopeCapture } from "./targetScopeCaptureCommand";
import { useAiHistory } from "./aiHistoryState";
import { useAiCanvasPreview } from "../../state/aiCanvasPreview";
import { useAiFacePicking } from "../../state/aiFacePicking";
import { useAiDrawer } from "./aiCommand";

export function useCommandEnablement() {
  useCommandPlan(state => state.frame);
  useSplitBody(state => state.frame);
  useCombine(state => state.frame);
  useReferenceRepair(state => state.frame);
  useAiHistory(state => state.transaction);
  useAiCanvasPreview(state => state.preview);
  useAiDrawer(state => state.open);
  useAiFacePicking(state => state.frame);
  useViewerState(state => state.session);
  useViewerState(state => state.presentationMode);
  useViewerState(state => state.showModelEdges);
  useViewerState(state => state.hiddenBodyIds);
  useViewerState(state => state.hiddenComponentIds);
  useManufacturingCoach(state => state.frame);
  useProductFamily(state => state.frame);
  useShopDrawing(state => state.frame);
  useFittedPart(state => state.frame);
  useShell(state => state.frame);
  useHardwarePreset(state => state.frame);
  useComponentPlacement(state => state.frame);
  usePartLibrary(state => state.frame);
  useStepExport(state => state.frame);
  useStepImport(state => state.frame);
  useProjectDrop(state => state.pending);
  useFeaturePattern((state) => state.frame);
  useInspectionState((state) => state.picking);
  useSketchProjection((state) => state.frame);
  useReusablePart((state) => state.frame);
  useSketchCanvas((state) => state.selection);
  useSketchReplication((state) => state.frame);
  useSketchOffset((state) => state.frame);
  useAiFeatureAddition((state) => state.frame);
  useFacePocket((state) => state.frame);
  useSketchTrimExtend((state) => state.frame);
  useContextualConstraintDraft((state) => state.frame);
  // These transient stores trigger recomputation; the selector reads their current snapshots.
  useSketchSolidHandoff((state) => state.selectedTargetId);
  useSketchSolidHandoff((state) => state.source);
  useSketchRefinement((state) => state.frame);
  useSolidDimensionEdit((state) => state.frame);
  const fileDialogOpen = useFileJobs((state) => state.exportOpen);
  const operationFrame = useOperationDrop((state) => state.frame);
  const canvasActive = useSketchCanvas((state) => state.active);
  const guidedHoleActive = useGuidedHole((state) => Boolean(state.draft));
  const extrudeDraft = useExtrudeDraft((state) => state.draft);
  const extrudeActive = Boolean(extrudeDraft);
  const holeActive = useHoleDraft((state) => Boolean(state.draft));
  const modelingDraft = useModelingDraft((state) => state.draft);
  const modelingActive = Boolean(modelingDraft);
  const workflowActive = useProjectWorkflow((state) => Boolean(state.active));
  const guidedHoleStartBlocked =
    extrudeActive || holeActive || modelingActive || workflowActive;
  const scopeBusy = useTargetScopeCapture((s) => s.busy);
  return useCadStore(
    useShallow((state) =>
      selectCommandEnablement(
        state,
        scopeBusy,
        Boolean(canvasActive),
        guidedHoleActive,
        guidedHoleStartBlocked,
        fileDialogOpen,
        Boolean(
          operationFrame ||
          extrudeDraft?.targetSnapshot ||
          modelingDraft?.targetSnapshot,
        ),
        Boolean(operationFrame),
      ),
    ),
  );
}
