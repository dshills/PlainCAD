import { test } from "@playwright/test";
import { assertLinkedPartWorkflow, assertLinkedStepInstance } from "./linkedPartAcceptance";

test("links two native parts, edits and detaches the source, groups BOM quantities, and exports positioned solids", async ({ page }, info) => {
  await assertLinkedPartWorkflow(page, info);
});

test("copies a STEP source into a distinct placed instance and preserves its exact geometry on detach", async ({ page }) => {
  await assertLinkedStepInstance(page);
});
