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
import { fileOfSize, jsonResponse } from "./fixtures";

const mockedFetch = vi.mocked(apiFetch);

function renderDialog() {
  const onOpenChange = vi.fn();
  const onUploaded = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChakraProvider value={defaultSystem}>
        <AreaUploadDialog
          open
          onOpenChange={onOpenChange}
          onUploaded={onUploaded}
        />
      </ChakraProvider>
    </QueryClientProvider>
  );
  return { onOpenChange, onUploaded };
}

async function pickFile(file: File, inputLabel = "Area file") {
  fireEvent.change(screen.getByLabelText(inputLabel), {
    target: { files: [file] },
  });
  await screen.findByText(new RegExp(file.name));
}

describe("AreaUploadDialog", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it("shows the accepted types and the size limit", () => {
    renderDialog();
    expect(
      screen.getByText(
        ".geojson / .json, .csv or zipped shapefile (.zip) up to 10 MB, with one area per feature or row"
      )
    ).toBeTruthy();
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

    it("words the dialog, the limits and the terms in the chosen language", () => {
      renderDialog();
      expect(screen.getByText("Subir área")).toBeTruthy();
      expect(
        screen.getByText(
          /\.csv o shapefile comprimido \(\.zip\) de hasta 10 MB/
        )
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
        "Solo se admiten archivos .geojson, .json, .csv, .zip"
      );
    });
  });
});
