import { describe, expect, it } from "vitest";
import { parseCorsOrigins } from "../../src/config/env";

describe("parseCorsOrigins", () => {
  it("splits comma-separated origins and trims whitespace and empty entries", () => {
    expect(parseCorsOrigins("http://localhost:5173, https://app.example.com, ,")).toEqual([
      "http://localhost:5173",
      "https://app.example.com",
    ]);
  });
});
