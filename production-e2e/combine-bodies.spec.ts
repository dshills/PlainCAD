import { test } from "@playwright/test";
import { assertCombineCut, assertCombineJoin } from "../e2e/combineBodiesAcceptance";

test("previews and applies a placed native Combine Cut in the built app", async ({ page }, info) => {
  await assertCombineCut(page, info);
});

test("proves Join and consumes the STEP tool in the built app", async ({ page }) => {
  await assertCombineJoin(page);
});
