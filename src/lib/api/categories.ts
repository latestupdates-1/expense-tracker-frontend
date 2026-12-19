import { apiRequest } from "@/lib/api/client";
import type {
  BulkDeleteResponse,
  CategoryListResponse,
  CategoryResponse,
  CreateCategoryInput,
  TransactionType,
  UpdateCategoryInput,
} from "@/lib/api/types";

/**
 * Typed client for the categories collection endpoints.
 * Auth is handled by the HttpOnly session cookie via the shared fetch client.
 */

export function listCategories(type?: TransactionType): Promise<CategoryListResponse> {
  const query = type ? `?${new URLSearchParams({ type }).toString()}` : "";
  return apiRequest<CategoryListResponse>(`/api/v1/categories${query}`);
}

export function createCategory(input: CreateCategoryInput): Promise<CategoryResponse> {
  return apiRequest<CategoryResponse>("/api/v1/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCategory(
  id: string,
  input: UpdateCategoryInput,
): Promise<CategoryResponse> {
  return apiRequest<CategoryResponse>(
    `/api/v1/categories/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export function deleteCategory(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function deleteCategoriesBulk(
  ids: string[],
): Promise<BulkDeleteResponse> {
  return apiRequest<BulkDeleteResponse>("/api/v1/categories/bulk", {
    method: "DELETE",
    body: JSON.stringify({ ids }),
  });
}
