import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { backendError, callsTo, resetBackend } from "@/test/backend";
import { backendWith, caddyRow, mysqlRow, renderPage } from "@/test/services-fixtures";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

const button = () => screen.findByRole("button", { name: "Open phpMyAdmin for MySQL 8.4" });

beforeEach(() => {
  resetBackend();
});

describe("phpMyAdmin on the Services page", () => {
  it("is offered for a database, not for the web server, and opens on that server", async () => {
    const user = userEvent.setup();
    backendWith({
      list: () => [caddyRow, mysqlRow],
      more: { database_admin_open: () => ({ id: "j1", alreadyRunning: false }) },
    });
    renderPage();
    await user.click(await button());
    expect(screen.getAllByRole("button", { name: /Open phpMyAdmin/ })).toHaveLength(1);
    expect(callsTo("database_admin_open")).toEqual([[{ service: "mysql@8.4", database: null }]]);
  });

  it("shows the progress of the first download, with a way to cancel", async () => {
    backendWith({
      list: () => [mysqlRow],
      jobs: () => [
        {
          id: "j1",
          key: "tool:phpmyadmin",
          label: "Open phpMyAdmin",
          state: "running",
          phase: "downloading",
          bytesDone: 4_000_000,
          bytesTotal: 16_000_000,
          message: null,
          error: null,
        },
      ],
    });
    renderPage();
    expect(await screen.findByRole("progressbar", { name: "Opening phpMyAdmin" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(await button()).toBeDisabled();
  });

  it("says what is missing when it cannot open, until dismissed", async () => {
    const user = userEvent.setup();
    backendWith({
      list: () => [mysqlRow],
      more: {
        database_admin_open: () =>
          backendError("NOT_FOUND", "the web server (Caddy) is not installed", {
            reason: "caddy",
          }),
      },
    });
    renderPage();
    await user.click(await button());
    expect(
      await screen.findByText("Install Caddy, the web server, on the Runtimes page first."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });
});
