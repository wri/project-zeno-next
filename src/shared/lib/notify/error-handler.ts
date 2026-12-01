import { toaster } from "@/src/shared/ui/toaster";

export interface ErrorHandlerOptions {
  title?: string;
  description?: string;
  duration?: number;
  closable?: boolean;
}

export function showServiceUnavailableError(serviceName?: string) {
  toaster.create({
    title: "Service Unavailable",
    description: serviceName
      ? `The ${serviceName} service is currently unavailable. Please try again later.`
      : "The requested service is currently unavailable. Please try again later.",
    type: "error",
    closable: true,
    duration: 6000,
  });
}

function toastError(
  defaults: { title: string; description: string },
  error: Error | string,
  options?: ErrorHandlerOptions
) {
  const errorMessage = typeof error === "string" ? error : error.message;

  toaster.create({
    title: options?.title || defaults.title,
    description: options?.description || errorMessage || defaults.description,
    type: "error",
    closable: options?.closable ?? true,
    duration: options?.duration ?? 6000,
  });
}

export function showApiError(
  error: Error | string,
  options?: ErrorHandlerOptions
) {
  toastError(
    {
      title: "API Error",
      description: "An API error occurred. Please try again later.",
    },
    error,
    options
  );
}

export function showError(
  error: Error | string,
  options?: ErrorHandlerOptions
) {
  toastError(
    { title: "Error", description: "An unexpected error occurred." },
    error,
    options
  );
}
