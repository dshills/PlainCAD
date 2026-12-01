import { test } from "@playwright/test";
import { assertLinkedPartWorkflow } from "../e2e/linkedPartAcceptance";

test("links and detaches placed parts with validated native geometry, grouped BOM and STL in the built app", async ({ page }, info) => {
  await assertLinkedPartWorkflow(page, info);
});
