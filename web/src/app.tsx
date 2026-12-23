import { useMutation, useQuery } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { api, codeOf, messageOf } from "./api.ts";
import { Home } from "./home.tsx";
import { SignIn } from "./sign-in.tsx";

// Who is looking at the page? Null: nobody has signed in, which is an answer, not an error.
async function whoAmI() {
    try {
        return await parseResponse(api.identity.me.$get());
    } catch (error) {
        if (codeOf(error) === "not_signed_in") return null;
        throw error;
    }
}

// Two screens, and the server's answer picks one. No router until there are pages to link to.
export function App() {
    const me = useQuery({ queryKey: ["me"], queryFn: whoAmI });

    if (me.isPending) return <main aria-busy="true" />;
    if (me.isError) {
        return (
            <main>
                <p role="alert">{messageOf(me.error)}</p>
                <button type="button" onClick={() => me.refetch()}>
                    Try again
                </button>{" "}
                <SignOut />
            </main>
        );
    }
    if (!me.data) return <SignIn />;
    return (
        <>
            <header>
                <strong>{me.data.workspace}</strong>
                <span>{me.data.email}</span>
                <SignOut />
            </header>
            <Home isOwner={me.data.role === "OWNER"} />
        </>
    );
}

function SignOut() {
    const signOut = useMutation({
        mutationFn: () => parseResponse(api.identity["sign-out"].$post()),
        // A fresh page, so nothing of this person's data stays in memory for the next one.
        onSuccess: () => window.location.reload()
    });
    return (
        <>
            <button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
                Sign out
            </button>
            {signOut.isError && <span role="alert">{messageOf(signOut.error)}</span>}
        </>
    );
}
