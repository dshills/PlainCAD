import { test } from "@playwright/test";
import { assertCombineCut, assertCombineJoin } from "./combineBodiesAcceptance";

test("picks the two bodies in the viewport, proves a placed native Cut, and round-trips its history", async ({ page }, info) => {
  await assertCombineCut(page, info, true);
});

test("joins a STEP tool, diagnoses disconnected geometry, and restores the consumed tool with Undo", async ({ page }) => {
  await assertCombineJoin(page);
});
