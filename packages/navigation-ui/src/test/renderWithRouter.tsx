import type * as React from "react";
import { render, type RenderOptions, type RenderResult } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

interface RenderWithRouterOptions extends Omit<RenderOptions, "wrapper"> {
  /** Initial location for the in-memory router. Defaults to "/". */
  route?: string;
}

/** Renders `ui` inside a `MemoryRouter` so react-router-dom `Link`s work. */
export function renderWithRouter(
  ui: React.ReactElement,
  { route = "/", ...options }: RenderWithRouterOptions = {},
): RenderResult {
  return render(ui, {
    wrapper: ({ children }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>,
    ...options,
  });
}
