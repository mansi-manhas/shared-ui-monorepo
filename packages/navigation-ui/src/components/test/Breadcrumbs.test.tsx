import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Breadcrumbs } from "../Breadcrumbs";
import { renderWithRouter } from "../../test/renderWithRouter";

/** Loads a fresh copy of the module so the warn-once guard starts unset. */
async function loadFreshBreadcrumbs() {
  vi.resetModules();
  const mod = await import("../Breadcrumbs");
  return mod.Breadcrumbs;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("Breadcrumbs", () => {
  it("renders a breadcrumb landmark with Home and the trail, marking the last crumb as the current page", () => {
    renderWithRouter(<Breadcrumbs trail={[{ title: "Projects", href: "/projects" }, { title: "Alpha" }]} />);

    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "/dashboard");
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");

    const current = within(nav).getByText("Alpha");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(within(nav).queryByRole("link", { name: "Alpha" })).not.toBeInTheDocument();
  });

  it("marks only the last crumb as the current page", () => {
    const { container } = renderWithRouter(
      <Breadcrumbs trail={[{ title: "Projects", href: "/projects" }, { title: "Alpha" }]} />,
    );
    const currentItems = container.querySelectorAll('[aria-current="page"]');
    expect(currentItems).toHaveLength(1);
    expect(currentItems[0]).toHaveTextContent("Alpha");
  });

  it("renders Home alone as the current page when the trail is empty", () => {
    renderWithRouter(<Breadcrumbs />);
    expect(screen.getByText("Home")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("uses homeLabel and homeHref for the injected Home crumb", () => {
    renderWithRouter(<Breadcrumbs homeLabel="Start" homeHref="/start" trail={[{ title: "Settings" }]} />);
    expect(screen.getByRole("link", { name: "Start" })).toHaveAttribute("href", "/start");
    expect(screen.queryByText("Home")).not.toBeInTheDocument();
  });

  it("renders a custom separator between crumbs", () => {
    renderWithRouter(<Breadcrumbs separator=">" trail={[{ title: "Settings" }]} />);
    expect(screen.getByText(">")).toBeInTheDocument();
    expect(screen.queryByText("/")).not.toBeInTheDocument();
  });

  it("renders a crumb without href as a button and calls its onClick", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Breadcrumbs trail={[{ title: "Reports", onClick }, { title: "Q3" }]} />);

    await user.click(screen.getByRole("button", { name: "Reports" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("activates a button crumb with Enter and Space after tabbing to it", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderWithRouter(<Breadcrumbs trail={[{ title: "Reports", onClick }, { title: "Q3" }]} />);

    await user.tab(); // Home link
    expect(screen.getByRole("link", { name: "Home" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Reports" })).toHaveFocus();

    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  describe("deprecated `items` prop", () => {
    it("renders the same markup as the equivalent `trail`", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();

      const legacy = renderWithRouter(
        <Fresh
          items={[
            { label: "Home", href: "/dashboard" },
            { label: "Projects", href: "/projects" },
            { label: "Alpha" },
          ]}
        />,
      );
      const legacyHtml = legacy.container.innerHTML;
      legacy.unmount();

      const modern = renderWithRouter(
        <Fresh trail={[{ title: "Projects", href: "/projects" }, { title: "Alpha" }]} />,
      );
      expect(modern.container.innerHTML).toBe(legacyHtml);
    });

    it("still supports crumbs with onClick and no href", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();
      const user = userEvent.setup();
      const onClick = vi.fn();

      renderWithRouter(<Fresh items={[{ label: "Home", onClick }, { label: "Here" }]} />);
      await user.click(screen.getByRole("button", { name: "Home" }));
      expect(onClick).toHaveBeenCalledOnce();
    });

    it("warns exactly once across multiple renders and instances", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();
      const items = [{ label: "Home", href: "/dashboard" }, { label: "Here" }];

      const { rerender } = renderWithRouter(<Fresh items={items} />);
      rerender(<Fresh items={[...items]} />);
      renderWithRouter(<Fresh items={items} />);

      expect(warn).toHaveBeenCalledOnce();
      expect(warn.mock.calls[0]?.[0]).toContain("`items` prop is deprecated");
      expect(warn.mock.calls[0]?.[0]).toContain("`trail`");
    });

    it("does not warn when only `trail` is used", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();

      renderWithRouter(<Fresh trail={[{ title: "Here" }]} />);
      expect(warn).not.toHaveBeenCalled();
    });

    it("does not warn in production", async () => {
      vi.stubEnv("NODE_ENV", "production");
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();

      renderWithRouter(<Fresh items={[{ label: "Home" }]} />);
      expect(warn).not.toHaveBeenCalled();
    });

    // BUG: the safe-refactor contract (patterns.md, Pattern 1) says "If both are passed, the new
    // prop wins". Breadcrumbs.tsx:56 checks `items` first, so the deprecated prop wins instead and
    // `trail` (plus the injected Home crumb) is ignored.
    it.fails("lets `trail` win when both `items` and `trail` are passed", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const Fresh = await loadFreshBreadcrumbs();

      renderWithRouter(<Fresh items={[{ label: "Old root" }, { label: "Old page" }]} trail={[{ title: "New page" }]} />);
      expect(screen.getByText("New page")).toHaveAttribute("aria-current", "page");
      expect(screen.queryByText("Old page")).not.toBeInTheDocument();
    });
  });
});
