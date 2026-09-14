import { describe, expect, it, vi } from "vitest";

vi.mock("ai", () => ({ generateText: vi.fn() }));

import { isMateriallyDifferent } from "./remix";

const source = "A project becomes financeable only after its hardest constraint has an assigned source of capital.\n\nThe first project used a ground lease to reduce upfront land capital.\n\nThe second project used tax-credit equity to close its funding gap.\n\nThe third project required environmental cleanup before the site could be developed.";

describe("remix validation", () => {
  it("rejects unchanged and sentence-level rewrites", () => {
    expect(isMateriallyDifferent(source, source)).toBe(false);
    expect(isMateriallyDifferent(source, `${source} This is important.`)).toBe(false);
  });

  it("accepts a materially restructured version", () => {
    const remix = "I use one question to pressure-test every deal: who owns the unresolved constraint?\n\n1. Land was the first bottleneck. A ground lease reduced the capital required upfront.\n\n2. The funding gap came next. Tax-credit equity supplied the missing source.\n\n3. Site readiness controlled the final deal. Environmental cleanup had to happen before development.\n\nA project is financeable only when real capital is assigned to its hardest problem.";
    expect(isMateriallyDifferent(source, remix)).toBe(true);
  });
});
