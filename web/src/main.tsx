import {
    MutationCache,
    QueryCache,
    QueryClient,
    QueryClientProvider
} from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { codeOf } from "./api.ts";
import { App } from "./app.tsx";
import "./index.css";

// The session ended while the page was open. A fresh page asks for the password, and has
// forgotten everything the last person saw.
function onError(error: unknown) {
    if (codeOf(error) === "not_signed_in") window.location.reload();
}

const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
        // An answer with a code is final. Only a lost connection is worth another try.
        queries: { retry: (failures, error) => failures < 2 && codeOf(error) === undefined }
    }
});

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <App />
        </QueryClientProvider>
    </StrictMode>
);
