import "@/lib/safeStorage"; // first: before anything reads storage
import "@/lib/engine/retiredEngines"; // then: forget removed engine choices
import "@fontsource-variable/inter";
import { AppProps } from "next/app";
import Layout from "@/sections/layout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";

const queryClient = new QueryClient();

export default function MyApp({ Component, pageProps }: AppProps) {
  // "Delete all my data" in another tab (the only thing that clears all of
  // storage): start over, so this tab neither keeps showing the deleted data
  // nor writes any of it back, and lets go of the databases being deleted.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null && e.storageArea === window.localStorage)
        window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Layout>
        <Component {...pageProps} />
      </Layout>
    </QueryClientProvider>
  );
}
