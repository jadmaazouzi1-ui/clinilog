import type { Instrumentation } from "next";

// Every uncaught server error (pages, route handlers, server actions, proxy)
// passes through here. See src/lib/errorReport.ts for what is sent.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { reportServerError } = await import("@/lib/errorReport");
  await reportServerError(err, {
    path: request.path,
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
