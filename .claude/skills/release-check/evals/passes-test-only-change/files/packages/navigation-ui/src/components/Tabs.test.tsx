import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Tabs } from "./Tabs";

describe("Tabs", () => {
  it("names the tab list with the default label", () => {
    render(
      <Tabs
        items={[
          { label: "Overview", value: "overview" },
          { label: "Settings", value: "settings" },
        ]}
        value="overview"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("tablist", { name: "Tabs" })).toBeTruthy();
  });
});
