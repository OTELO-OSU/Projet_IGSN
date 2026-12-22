import type { AdminSampleListItem } from "@projet-igsn/domain/sample/sample-validator";

import { TooltipProvider } from "@projet-igsn/design-system/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import {
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { afterEach, vi } from "vitest";
import { type RenderResult, render } from "vitest-browser-react";

import { fakeCurrentUser } from "../../test/fake-current-user.ts";
import { worker } from "../../test/msw.ts";
import { SampleTable } from "./sample-table.tsx";

const sample: AdminSampleListItem = {
  owner: { name: "Curie", firstname: "Marie", orcid: null, status: "accepted" },
  id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  name: "Basalte du Massif Central",
  localId: null,
  localIdDescription: null,
  nature: "thin_section",
  type: null,
  material: null,
  texture: null,
  metamorphicFacies: null,
  metamorphicFabric: null,
  collectionMethod: "coring.gravity_corer",
  collectionMethodDescription: null,
  specificName: "MC-2026-007",
  geologicalContextDescription: null,
  physiographicEnvironment: null,
  location: null,
  description: null,
  condition: null,
  scientificContext: null,
  repository: null,
  syntheticDetails: null,
  age: null,
  relations: [],
  processSteps: [],
  mineralClassifications: [],
  attachments: [],
  security: null,
  existenceStatus: "exists",
  availabilityStatus: "available",
  publicationYear: null,
  resourceType: null,
  economicInterestElements: [],
  economicResourceTypePrecision: null,
  economicDepositName: null,
  economicDepositDescription: null,
  igsn: null,
  doiPrefix: null,
  internalNumber: null,
  manualGroups: [],
  parents: [],
  children: [],
  series: null,
  hasSubSamples: false,
  institutionalOrganization: null,
  institutionalOsu: null,
  institutionalLaboratory: null,
  status: "draft",
  createdAt: new Date("2026-06-01T00:00:00.000Z"),
  publishedAt: null,
  synchronizationStatus: null,
  synchronizationError: null,
  updatedAt: new Date("2026-07-01T10:00:00.000Z"),
};
const samples = [sample];

const SUB_SAMPLE_ACTION = `Add a sub sample of ${sample.name}`;

const DUPLICATE_ACTION = `Duplicate ${sample.name}`;

const TEMPLATE_ACTION = "Create an import template";

const IMPORTABLE: AdminSampleListItem = {
  ...sample,
  status: "published",
  material: "rock_and_sediment.rock",
};

const PUBLISHED: AdminSampleListItem = {
  ...sample,
  status: "published",
  igsn: "01K072TVWVFK5A1RRZ5MY4PPK9",
};

const openRowMenu = (screen: RenderResult) =>
  screen.getByRole("button", { name: `Actions for ${sample.name}` }).click();

const clickSelectionCell = (screen: RenderResult) =>
  screen.getByRole("cell").first().element().querySelector("label")?.click();

const COLUMNS_KEY = "admin-sample-columns";

const highlighted = () =>
  [...(CSS.highlights.get("sample-search-match") ?? [])].map(String);

const showColumns = (columns: string) =>
  localStorage.setItem(COLUMNS_KEY, columns);

afterEach(() => localStorage.removeItem(COLUMNS_KEY));

function renderTable(
  data: AdminSampleListItem[],
  onSortingChange = vi.fn(),
  moderated = false,
  query = "",
) {
  function Harness() {
    const [sorting, setSorting] = useState<SortingState>([]);
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
    return (
      <SampleTable
        samples={data}
        moderated={moderated}
        query={query}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
        sorting={sorting}
        onSortingChange={(updater) => {
          setSorting(updater);
          onSortingChange(
            typeof updater === "function" ? updater(sorting) : updater,
          );
        }}
      />
    );
  }
  const rootRoute = createRootRoute();
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: Harness,
  });
  const editRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/samples/$sampleId",
    component: () => <p>Edit page stub</p>,
  });
  const createRouteStub = createRoute({
    getParentRoute: () => rootRoute,
    path: "/samples/create",
    component: () => <p>Create page stub</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, editRoute, createRouteStub]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("SampleTable", () => {
  it("should render the column headers with IGSN first", async () => {
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByRole("row").nth(0))
      .toHaveTextContent(/^IGSN/);
  });

  it("should show IGSN, Name, Status, Synchronization, Owner, the four default card fields and Actions by default", async () => {
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByRole("columnheader", { name: "Actions" }))
      .toBeInTheDocument();
    expect(
      screen
        .getByRole("columnheader")
        .elements()
        .map((header) => header.textContent),
    ).toEqual([
      "",
      "IGSN",
      "Name",
      "Status",
      "Synchronization",
      "Owner",
      "Type",
      "Material",
      "Location",
      "Collector",
      "Actions",
    ]);
  });

  it("should expose the full IGSN of a published sample in a tooltip", async () => {
    const screen = await renderTable([
      { ...sample, igsn: "01K072TVWVFK5A1RRZ5MY4PPK9", status: "published" },
    ]);

    await screen.getByText("01K072TVWVFK5A1RRZ5MY4PPK9").hover();

    await expect
      .element(screen.getByRole("tooltip"))
      .toHaveTextContent("01K072TVWVFK5A1RRZ5MY4PPK9");
  });

  it("should render the card field texts in the default columns", async () => {
    const screen = await renderTable([
      {
        ...sample,
        type: "core.half_round",
        material: "rock_and_sediment.rock",
        scientificContext: {
          provenanceStatus: "collection_specimen",
          collectorFirstname: "Pierre",
          collectorLastname: "Curie",
        },
      },
    ]);
    await expect
      .element(screen.getByText("Core > Core Half round"))
      .toBeInTheDocument();
    await expect
      .element(screen.getByText("Rock and sediment > Rock > MC-2026-007"))
      .toBeInTheDocument();
    await expect.element(screen.getByText("Pierre Curie")).toBeInTheDocument();
  });

  it("should show a picked column with its value and hide it once unticked", async () => {
    const screen = await renderTable([
      { ...sample, publishedAt: new Date("2026-07-02T08:00:00.000Z") },
    ]);

    await screen.getByRole("button", { name: "Columns" }).click();
    await screen.getByRole("checkbox", { name: "Published" }).click();

    await expect
      .element(screen.getByRole("columnheader", { name: "Published" }))
      .toBeInTheDocument();
    await expect.element(screen.getByText("2026-07-02")).toBeInTheDocument();

    await screen.getByRole("checkbox", { name: "Published" }).click();

    await expect
      .element(screen.getByRole("columnheader", { name: "Published" }))
      .not.toBeInTheDocument();
  });

  it("should show the specific name of a row once its column is picked", async () => {
    const screen = await renderTable([
      { ...sample, material: "rock_and_sediment.rock" },
    ]);

    await screen.getByRole("button", { name: "Columns" }).click();
    await screen.getByRole("checkbox", { name: "Specific name" }).click();

    await expect
      .element(screen.getByRole("columnheader", { name: "Specific name" }))
      .toBeInTheDocument();
    await expect
      .element(screen.getByRole("cell", { name: "MC-2026-007", exact: true }))
      .toBeInTheDocument();
  });

  it.each<[string, string, string, string[]]>([
    ["the name", "", "basalte", ["Basalte"]],
    ["the material", "material", "sediment", ["sediment"]],
    ["the specific name", "specificName", "olivine", ["Olivine"]],
    ["the whole IGSN", "", PUBLISHED.igsn ?? "", [PUBLISHED.igsn ?? ""]],
    ["no partial IGSN", "", "01K072", []],
  ])(
    "should highlight a search match in %s",
    async (_, columns, query, expected) => {
      showColumns(columns);
      const screen = await renderTable(
        [
          {
            ...PUBLISHED,
            material: "rock_and_sediment.rock",
            specificName: "Olivine rich",
          },
        ],
        vi.fn(),
        false,
        query,
      );

      await expect
        .element(screen.getByRole("columnheader", { name: "IGSN" }))
        .toBeInTheDocument();
      await expect.poll(highlighted).toEqual(expected);
    },
  );

  it("should highlight a search match in a column picked after the search", async () => {
    showColumns("");
    const screen = await renderTable(
      [{ ...sample, specificName: "Olivine rich" }],
      vi.fn(),
      false,
      "olivine",
    );

    await screen.getByRole("button", { name: "Columns" }).click();
    await screen.getByRole("checkbox", { name: "Specific name" }).click();

    await expect
      .element(screen.getByRole("columnheader", { name: "Specific name" }))
      .toBeInTheDocument();
    await expect.poll(highlighted).toEqual(["Olivine"]);
  });

  it("should hide the synchronization column once unticked", async () => {
    const screen = await renderTable(samples);

    await screen.getByRole("button", { name: "Columns" }).click();
    await screen.getByRole("checkbox", { name: "Synchronization" }).click();

    await expect
      .element(screen.getByRole("columnheader", { name: "Synchronization" }))
      .not.toBeInTheDocument();
  });

  it("should keep the picked columns across a remount", async () => {
    const first = await renderTable(samples);
    await first.getByRole("button", { name: "Columns" }).click();
    await first.getByRole("checkbox", { name: "Published" }).click();
    await first.getByRole("checkbox", { name: "Type" }).click();
    await first.unmount();

    const screen = await renderTable(samples);

    await expect
      .element(screen.getByRole("columnheader", { name: "Published" }))
      .toBeInTheDocument();
    await expect
      .element(screen.getByRole("columnheader", { name: "Type" }))
      .not.toBeInTheDocument();
  });

  it("should keep the columns picked on the samples list off the moderation list", async () => {
    const first = await renderTable(samples);
    await first.getByRole("button", { name: "Columns" }).click();
    await first.getByRole("checkbox", { name: "Published" }).click();
    await first.unmount();

    const screen = await renderTable(samples, vi.fn(), true);

    await expect
      .element(screen.getByRole("columnheader", { name: "Type" }))
      .toBeInTheDocument();
    await expect
      .element(screen.getByRole("columnheader", { name: "Published" }))
      .not.toBeInTheDocument();
  });

  it("should drop a stored column the table no longer offers", async () => {
    showColumns("bogus");
    const screen = await renderTable(samples);

    await screen.getByRole("button", { name: "Columns" }).click();
    await screen.getByRole("checkbox", { name: "Published" }).click();

    expect(localStorage.getItem(COLUMNS_KEY)).toBe("publishedAt");
  });

  it.each([/^IGSN/, /^Name/, /^Status/, /^Owner/])(
    "should lock the %s checkbox, a column always shown",
    async (name) => {
      const screen = await renderTable(samples);

      await screen.getByRole("button", { name: "Columns" }).click();

      await expect
        .element(screen.getByRole("checkbox", { name }))
        .toBeDisabled();
    },
  );

  it("should span the empty state over the visible columns alone", async () => {
    const screen = await renderTable([]);
    await expect
      .element(screen.getByRole("cell", { name: "No results" }))
      .toHaveAttribute("colspan", "11");
  });

  it("should render the internal identifier of a published sample", async () => {
    showColumns("internalNumber");
    const screen = await renderTable([
      { ...sample, status: "published", internalNumber: 42 },
    ]);
    await expect
      .element(screen.getByRole("cell", { name: "sample-42", exact: true }))
      .toBeInTheDocument();
  });

  it("should render no internal identifier on a draft", async () => {
    showColumns("internalNumber");
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByRole("columnheader", { name: "Internal ID" }))
      .toBeInTheDocument();
    expect(screen.getByText(/^sample-/).elements()).toHaveLength(0);
  });

  it("should badge the synchronization status in its own column, not the status one", async () => {
    const screen = await renderTable([
      { ...sample, status: "tombstone", synchronizationStatus: "pending" },
    ]);
    const cells = screen.getByRole("cell");
    await expect.element(cells.nth(3)).toHaveTextContent(/^Tombstone$/);
    await expect
      .element(cells.nth(4))
      .toHaveTextContent(/^Synchronization pending$/);
  });

  it("should request an asc then desc status sort when the header is clicked", async () => {
    const onSortingChange = vi.fn();
    const screen = await renderTable(samples, onSortingChange);

    await screen.getByRole("button", { name: "Status" }).click();
    expect(onSortingChange).toHaveBeenLastCalledWith([
      { id: "status", desc: false },
    ]);

    await screen.getByRole("button", { name: "Status ↑" }).click();
    expect(onSortingChange).toHaveBeenLastCalledWith([
      { id: "status", desc: true },
    ]);
  });

  it.each<[number, string, string]>([
    [0, "Status", "none"],
    [1, "Status ↑", "ascending"],
    [2, "Status ↓", "descending"],
  ])(
    "should announce the sort direction on the status column header after %i click(s)",
    async (clicks, name, direction) => {
      const screen = await renderTable(samples);

      for (let click = 0; click < clicks; click++) {
        await screen.getByRole("button", { name: /^Status/ }).click();
      }

      await expect
        .element(screen.getByRole("columnheader", { name }))
        .toHaveAttribute("aria-sort", direction);
    },
  );

  it.each(["IGSN", "Type"])(
    "should announce no sort state on the %s column header, which cannot sort",
    async (name) => {
      const screen = await renderTable(samples);

      await expect
        .element(screen.getByRole("columnheader", { name }))
        .not.toHaveAttribute("aria-sort");
    },
  );

  it("should expose the full name of a truncated cell in a tooltip", async () => {
    const screen = await renderTable(samples);

    await screen
      .getByRole("link", { name: "Basalte du Massif Central", exact: true })
      .hover();

    await expect
      .element(screen.getByRole("tooltip"))
      .toHaveTextContent("Basalte du Massif Central");
  });

  it("should render the picked record columns, dates as yyyy-mm-dd", async () => {
    showColumns("collectionMethod,updatedAt");
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByRole("cell", { name: /GravityCorer$/ }))
      .toBeInTheDocument();
    await expect.element(screen.getByText("2026-07-01")).toBeInTheDocument();
  });

  it("should render the owner as initials, announced as the full name", async () => {
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByTitle("Marie Curie"))
      .toHaveTextContent("MC");
    await expect
      .element(screen.getByRole("cell", { name: "Marie Curie", exact: true }))
      .toBeInTheDocument();
  });

  it("should show the owner with its account status by default on the moderation list", async () => {
    const screen = await renderTable(samples, vi.fn(), true);
    await expect
      .element(screen.getByRole("cell", { name: /Marie Curie\s*Active/ }))
      .toBeInTheDocument();
  });

  it("should render no owner account status by default", async () => {
    const screen = await renderTable(samples);
    await expect
      .element(screen.getByRole("cell", { name: "Marie Curie", exact: true }))
      .toBeInTheDocument();
    expect(screen.getByText("Active").elements()).toHaveLength(0);
  });

  it.each<[string, AdminSampleListItem["owner"]]>([
    [
      "a nameless owner",
      { name: null, firstname: null, orcid: null, status: "accepted" },
    ],
    ["no owner", null],
  ])("should render an empty owner cell for %s", async (_, owner) => {
    const screen = await renderTable([{ ...sample, owner }]);
    await expect
      .element(screen.getByText("Basalte du Massif Central"))
      .toBeInTheDocument();
    expect(screen.getByTitle("Marie Curie").elements()).toHaveLength(0);
  });

  it("should show an empty state when there are no samples", async () => {
    const screen = await renderTable([]);
    await expect.element(screen.getByText("No results")).toBeInTheDocument();
  });

  it("should link the sample name to its edit page", async () => {
    const screen = await renderTable(samples);
    await expect
      .element(
        screen.getByRole("link", {
          name: "Basalte du Massif Central",
          exact: true,
        }),
      )
      .toHaveAttribute("href", "/samples/3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  });

  it("should send a moderated sample's edit page back to the moderation list", async () => {
    const screen = await renderTable(samples, vi.fn(), true);
    await expect
      .element(
        screen.getByRole("link", {
          name: "Basalte du Massif Central",
          exact: true,
        }),
      )
      .toHaveAttribute(
        "href",
        "/samples/3f2504e0-4f89-41d3-9a0c-0305e82c3301?from=moderation",
      );
  });

  it.each(["published", "withdrawn", "tombstone"] as const)(
    "should offer a sub sample link on a %s sample, which holds a permanent IGSN",
    async (status) => {
      const screen = await renderTable([{ ...sample, status }]);

      await openRowMenu(screen);

      await expect
        .element(screen.getByRole("menuitem", { name: SUB_SAMPLE_ACTION }))
        .toHaveAttribute("href", `/samples/create?parent=${sample.id}`);
    },
  );

  it("should offer no sub sample link on a draft sample", async () => {
    const screen = await renderTable(samples);

    await openRowMenu(screen);

    await expect
      .element(screen.getByRole("menuitem", { name: DUPLICATE_ACTION }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("menuitem", { name: SUB_SAMPLE_ACTION }))
      .not.toBeInTheDocument();
  });

  it("should offer a duplicate link on a draft sample", async () => {
    const screen = await renderTable(samples);

    await openRowMenu(screen);

    await expect
      .element(screen.getByRole("menuitem", { name: DUPLICATE_ACTION }))
      .toHaveAttribute("href", `/samples/create?duplicate=${sample.id}`);
  });

  it("should offer no duplicate link on a tombstoned sample", async () => {
    const screen = await renderTable([{ ...sample, status: "tombstone" }]);

    await openRowMenu(screen);

    await expect
      .element(screen.getByRole("menuitem", { name: SUB_SAMPLE_ACTION }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("menuitem", { name: DUPLICATE_ACTION }))
      .not.toBeInTheDocument();
  });

  it("should open a row menu action without navigating to the edit page", async () => {
    const screen = await renderTable([{ ...sample, status: "published" }]);

    await openRowMenu(screen);
    await screen.getByRole("menuitem", { name: SUB_SAMPLE_ACTION }).click();

    await expect.element(screen.getByText("Create page stub")).toBeVisible();
    await expect
      .element(screen.getByText("Edit page stub"))
      .not.toBeInTheDocument();
  });

  it.each<[string, AdminSampleListItem]>([
    ["a draft", { ...IMPORTABLE, status: "draft" }],
    ["a mineral", { ...IMPORTABLE, material: "rock_and_sediment.mineral" }],
  ])("should offer no import template on %s", async (_, row) => {
    const screen = await renderTable([row]);

    await openRowMenu(screen);

    await expect
      .element(screen.getByRole("menuitem", { name: DUPLICATE_ACTION }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("menuitem", { name: TEMPLATE_ACTION }))
      .not.toBeInTheDocument();
  });

  it("should offer no import template to a user who cannot publish", async () => {
    fakeCurrentUser({ status: "pending" });
    const screen = await renderTable([IMPORTABLE]);

    await openRowMenu(screen);

    await expect
      .element(screen.getByRole("menuitem", { name: DUPLICATE_ACTION }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("menuitem", { name: TEMPLATE_ACTION }))
      .not.toBeInTheDocument();
  });

  it("should open the template dialog prefilled from a published sample of an importable material, staying on the list", async () => {
    fakeCurrentUser();
    worker.use(
      http.get("*/admin/currentUser/attachable-manual-groups", () =>
        HttpResponse.json({ data: [] }),
      ),
    );
    const screen = await renderTable([IMPORTABLE]);

    await openRowMenu(screen);
    await screen.getByRole("menuitem", { name: TEMPLATE_ACTION }).click();

    const dialog = screen.getByRole("dialog", {
      name: "Customize the template",
    });
    await expect
      .element(
        dialog.getByRole("checkbox", { name: "Include Age", exact: true }),
      )
      .not.toBeChecked();
    await expect
      .element(screen.getByText("Edit page stub"))
      .not.toBeInTheDocument();
  });

  it("should select a row from its checkbox without opening the sample", async () => {
    const screen = await renderTable([PUBLISHED]);
    const checkbox = screen.getByRole("checkbox", {
      name: `Select ${sample.name}`,
    });

    await checkbox.click();

    await expect.element(checkbox).toBeChecked();
    await expect
      .element(screen.getByText("Edit page stub"))
      .not.toBeInTheDocument();
  });

  it("should check a row when its selection cell is clicked outside the checkbox, staying on the list", async () => {
    const screen = await renderTable([PUBLISHED]);

    clickSelectionCell(screen);

    await expect
      .element(screen.getByRole("checkbox", { name: `Select ${sample.name}` }))
      .toBeChecked();
    await expect
      .element(screen.getByText("Edit page stub"))
      .not.toBeInTheDocument();
  });

  it.each(["draft", "embargo", "withdrawn", "tombstone"] as const)(
    "should disable the checkbox of a %s sample, its selection cell staying on the list",
    async (status) => {
      const screen = await renderTable([{ ...PUBLISHED, status }]);

      clickSelectionCell(screen);

      await expect
        .element(
          screen.getByRole("checkbox", { name: `Select ${sample.name}` }),
        )
        .toBeDisabled();
      await expect
        .element(screen.getByText("Edit page stub"))
        .not.toBeInTheDocument();
    },
  );

  it("should check only published rows with the page checkbox", async () => {
    const draft = { ...sample, id: crypto.randomUUID(), name: "Granite" };
    const screen = await renderTable([PUBLISHED, draft]);

    await screen
      .getByRole("checkbox", { name: "Select all samples on this page" })
      .click();

    await expect
      .element(screen.getByRole("checkbox", { name: `Select ${sample.name}` }))
      .toBeChecked();
    await expect
      .element(screen.getByRole("checkbox", { name: "Select Granite" }))
      .not.toBeChecked();
  });

  it("should navigate to the edit page when the row is clicked", async () => {
    const screen = await renderTable(samples);
    await screen.getByText("Draft").click();
    await expect.element(screen.getByText("Edit page stub")).toBeVisible();
  });
});
