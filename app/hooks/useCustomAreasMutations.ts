import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/src/shared/api/api-client";
import {
  CustomAreaSchema,
  type CustomArea,
} from "@/app/schemas/api/custom_areas/get";
import { renameCustomArea } from "@/app/utils/renameCustomArea";
import { USER_AOIS_QUERY_KEY } from "@/src/entities/user-aoi";

async function updateCustomAreaName(
  areaId: string,
  name: string
): Promise<CustomArea> {
  const res = await apiFetch(`/api/custom_areas/${areaId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || error.error || "Failed to rename area");
  }
  return CustomAreaSchema.parse(await res.json());
}

async function deleteCustomArea(areaId: string): Promise<void> {
  const res = await apiFetch(`/api/custom_areas/${areaId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || error.error || "Failed to delete area");
  }
}

export function useCustomAreasUpdate() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ areaId, name }: { areaId: string; name: string }) =>
      updateCustomAreaName(areaId, name),
    onSuccess: (area) => {
      // The query refetch updates the areas list; the map, the analysis
      // selection and chat area cards hold their own copies of the name.
      renameCustomArea(area);
      queryClient.invalidateQueries({ queryKey: USER_AOIS_QUERY_KEY });
    },
  });

  return {
    renameArea: mutation.mutate,
    renameAreaAsync: mutation.mutateAsync,
    isRenaming: mutation.isPending,
  };
}

export function useCustomAreasDelete() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (areaId: string) => deleteCustomArea(areaId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USER_AOIS_QUERY_KEY });
    },
  });

  return {
    deleteArea: mutation.mutate,
    deleteAreaAsync: mutation.mutateAsync,
    isDeleting: mutation.isPending,
  };
}
