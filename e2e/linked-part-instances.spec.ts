import { test } from "@playwright/test";
import { assertLinkedMachinedPart, assertLinkedPartWorkflow, assertLinkedStepInstance } from "./linkedPartAcceptance";

test("links two native parts, edits and detaches the source, groups BOM quantities, and exports positioned solids", async ({ page }, info) => {
  await assertLinkedPartWorkflow(page, info);
});

test("copies a STEP source into a distinct placed instance and preserves its exact geometry on detach", async ({ page }) => {
  await assertLinkedStepInstance(page);
});

test("links a pocketed and drilled source, then detaches both editable machining steps", async ({ page }, info) => {
  await assertLinkedMachinedPart(page, info, "bore");
});

test("remaps a pocket floor fillet onto the detached instance with its own editable radius", async ({ page }, info) => {
  await assertLinkedMachinedPart(page, info, "fillet");
});
