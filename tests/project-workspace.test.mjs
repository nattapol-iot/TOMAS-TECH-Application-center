import assert from "node:assert/strict";
import test from "node:test";
import { portfolioDeliveryMonths } from "../lib/project-workspace.ts";

test("the monthly overview groups a project once, by its delivery target before planned finish", () => {
  const projects = [
    { id: 1, targetDelivery: "2026-12-31", planFinish: "2027-01-05" },
    { id: 2, targetDelivery: null, planFinish: "2027-01-02" },
    { id: 3, targetDelivery: "2027-01-01", planFinish: null },
    { id: 4, targetDelivery: null, planFinish: null },
    { id: 5, targetDelivery: "2025-12-31", planFinish: "2026-01-01" },
  ];
  const oneYear = portfolioDeliveryMonths(projects, 2026, 12);
  const twoYears = portfolioDeliveryMonths(projects, 2026, 24);
  assert.equal(oneYear.at(-1).id, "2026-12");
  assert.deepEqual(
    oneYear.flatMap((month) => month.projects.map(({ project }) => project.id)),
    [1],
  );
  assert.equal(twoYears[12].id, "2027-01");
  assert.deepEqual(
    twoYears[12].projects.map(({ project }) => project.id),
    [3, 2],
  );
});
