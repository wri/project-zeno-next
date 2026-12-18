// @vitest-environment happy-dom
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { i18n } from "@/src/shared/lib/i18n";
import { AreaUploadDialog } from "../AreaUploadDialog";
import {
  REQUIREMENTS_PATH,
  REQUIREMENTS_WIRE,
  queryClientWithRequirements,
} from "@/src/entities/custom-area/__tests__/fixtures";
import { fileOfSize, jsonResponse } from "./fixtures";

const mockedFetch = vi.mocked(apiFetch);

function renderDialog(
  client: QueryClient = queryClientWithRequirements(),
  open = true
) {
  const onOpenChange = vi.fn();
  const onUploaded = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <ChakraProvider value={defaultSystem}>
        <AreaUploadDialog
          open={open}
          onOpenChange={onOpenChange}
          onUploaded={onUploaded}
        />
      </ChakraProvider>
    </QueryClientProvider>
  );
  return { onOpenChange, onUploaded };
}

/**
 * A client that has to fetch the upload rules. The rules query sets its own
 * `retry: 1`, which wins over `retry: false`; `retryDelay: 0` keeps that one
 * retry from sleeping.
 */
function emptyQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
}

async function pickFile(file: File, inputLabel = "Area file") {
  fireEvent.change(await screen.findByLabelText(inputLabel), {
    target: { files: [file] },
  });
  await screen.findByText(new RegExp(file.name));
}

describe("AreaUploadDialog", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it("builds the file check and the rules from the published requirements", async () => {
    mockedFetch.mockImplementation(async (path) =>
      path === REQUIREMENTS_PATH
        ? jsonResponse(200, {
            ...REQUIREMENTS_WIRE,
            formats: [{ label: "CSV", extensions: [".csv"], note: "" }],
            max_file_bytes: 5 * 1024 * 1024,
            max_areas: 50,
            max_area_km2: 2500,
          })
        : jsonResponse(500, {})
    );
    renderDialog(emptyQueryClient());

    expect(screen.getByText("Getting the upload ready…")).toBeTruthy();
    const input = (await screen.findByLabelText(
      "Area file"
    )) as HTMLInputElement;
    expect(input.accept).toBe(".csv");
    expect(screen.getByText("Formats: .csv")).toBeTruthy();
    expect(screen.getByText("Up to 5 MB per file")).toBeTruthy();
    expect(
      screen.getByText("Up to 50 areas per file, one per feature or row")
    ).toBeTruthy();
    expect(
      screen.getByText("Each area up to 250,000 ha (2,500 km²)")
    ).toBeTruthy();

    fireEvent.change(input, {
      target: { files: [fileOfSize("a.geojson", 1)] },
    });
    await screen.findByText("Only .csv files are supported");
  });

  it("keeps the drop zone disabled and offers a retry when the rules fail to load", async () => {
    // The rules request is retried once before the error shows.
    mockedFetch
      .mockResolvedValueOnce(jsonResponse(503, {}))
      .mockResolvedValueOnce(jsonResponse(503, {}));
    renderDialog(emptyQueryClient());

    await screen.findByText("We couldn’t get the upload ready.");
    expect(mockedFetch).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("link", { name: "gnw@wri.org" })).toHaveProperty(
      "href",
      "mailto:gnw@wri.org"
    );
    // The drop zone stays in place, but takes no file.
    expect(screen.queryByLabelText("Area file")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Select File" }) as HTMLButtonElement)
        .disabled
    ).toBe(true);

    let respond!: (response: Response) => void;
    mockedFetch.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve;
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Getting the upload ready…");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();

    respond(jsonResponse(200, REQUIREMENTS_WIRE));
    await screen.findByLabelText("Area file");
    expect(screen.getByText("Up to 10 MB per file")).toBeTruthy();
  });

  // The map and the new-dashboard page mount the dialog closed.
  it("doesn't fetch the rules while closed", async () => {
    renderDialog(emptyQueryClient(), false);
    await act(() => Promise.resolve());
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("stays open while an upload is in flight, then closes normally", async () => {
    let respond!: (response: Response) => void;
    mockedFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve;
      })
    );
    const { onOpenChange } = renderDialog();
    await pickFile(fileOfSize("areas.csv", 10));

    fireEvent.click(screen.getByRole("button", { name: /upload$/i }));
    await screen.findByText("Uploading Area...");

    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect((cancel as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(cancel);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    respond(
      jsonResponse(422, { detail: { errors: ["row 2: geom is empty"] } })
    );
    await screen.findByText("row 2: geom is empty");
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("hands the created areas to the caller and closes", async () => {
    mockedFetch.mockResolvedValue(
      jsonResponse(200, {
        upload_batch_id: "b1",
        areas: [{ id: "a1", name: "North" }],
      })
    );
    const { onOpenChange, onUploaded } = renderDialog();
    await pickFile(fileOfSize("areas.zip", 10));

    fireEvent.click(screen.getByRole("button", { name: /upload$/i }));

    await waitFor(() =>
      expect(onUploaded).toHaveBeenCalledWith([{ id: "a1", name: "North" }])
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  describe("in another language", () => {
    beforeEach(async () => {
      await act(() => i18n.changeLanguage("es"));
    });
    afterEach(async () => {
      await act(() => i18n.changeLanguage("en"));
    });

    it("words the dialog, the rules and the terms in the chosen language", () => {
      renderDialog();
      expect(screen.getByText("Subir área")).toBeTruthy();
      expect(screen.getByText("Hasta 10 MB por archivo")).toBeTruthy();
      expect(
        screen.getByText("Cada área hasta 1.000.000 ha (10.000 km²)")
      ).toBeTruthy();
      expect(
        screen.getByRole("link", { name: "términos de uso" })
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: "Cancelar" })).toBeTruthy();
      expect(screen.getByLabelText("Archivo del área")).toBeTruthy();
    });

    it("words a rejected file, but keeps the backend's row errors as sent", async () => {
      mockedFetch.mockResolvedValue(
        jsonResponse(422, { detail: { errors: ["row 2: geom is empty"] } })
      );
      renderDialog();
      await pickFile(fileOfSize("areas.csv", 10), "Archivo del área");
      fireEvent.click(screen.getByRole("button", { name: /subir$/i }));

      await screen.findByText("row 2: geom is empty");
      expect(
        screen.getByText(/No se pudo subir el archivo\. Corrige/)
      ).toBeTruthy();
    });

    it("words a client-side rejection", async () => {
      renderDialog();
      fireEvent.change(screen.getByLabelText("Archivo del área"), {
        target: { files: [fileOfSize("area.kml", 10)] },
      });
      await screen.findByText(
        "Solo se admiten archivos .csv, .zip, .geojson, .json"
      );
    });
  });
});
