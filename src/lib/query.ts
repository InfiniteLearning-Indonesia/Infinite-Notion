import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data dianggap segar selama 30 detik, jadi pindah halaman tidak memicu fetch ulang.
      staleTime: 30_000,
      retry: 1,
    },
  },
});
