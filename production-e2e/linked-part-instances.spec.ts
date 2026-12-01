import { test } from "@playwright/test";
import { assertLinkedMachinedPart, assertLinkedPartWorkflow } from "../e2e/linkedPartAcceptance";

test("links and detaches placed parts with validated native geometry, grouped BOM and STL in the built app", async ({ page }, info) => {
  await assertLinkedPartWorkflow(page, info);
});

test("links, edits and detaches a machined component with native pocket and hole geometry in the built app", async ({ page }, info) => {
  await assertLinkedMachinedPart(page, info, "bore");
});
