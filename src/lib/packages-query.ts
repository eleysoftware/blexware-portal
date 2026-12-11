import { queryOptions } from "@tanstack/react-query";

import { listPublicPackages } from "@/lib/packages.functions";

export const publicPackagesQuery = queryOptions({
  queryKey: ["packages", "public"],
  queryFn: () => listPublicPackages(),
  staleTime: 60_000,
});
