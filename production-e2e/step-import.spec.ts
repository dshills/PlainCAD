import { test } from "@playwright/test";
import { assertIndependentStepRoundTrip, assertStepImportWorkflow } from "../e2e/stepImportAcceptance";

test("built STEP import validates the placed native solid, reopens and exports STL under CSP", async ({ page }, info) => {
  await assertStepImportWorkflow(page, info, true);
});

test("built multi-root STEP export reopens as independent positioned solids under CSP", async ({ page }, info) => {
  await assertIndependentStepRoundTrip(page, info);
});
