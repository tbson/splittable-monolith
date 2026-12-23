import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import type { FormEvent } from "react";
import { api, messageOf } from "./api.ts";

export function SignIn() {
    const queryClient = useQueryClient();
    const signIn = useMutation({
        mutationFn: (json: { email: string; password: string }) =>
            parseResponse(api.identity["sign-in"].$post({ json })),
        // The session is in a cookie that this code can't read. Asking again shows who came in.
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["me"] })
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        signIn.mutate({
            email: String(fields.get("email")),
            password: String(fields.get("password"))
        });
    }

    return (
        <main className="narrow">
            <h1>Sign in</h1>
            <form onSubmit={submit}>
                <label htmlFor="email">Email</label>
                <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    required
                    autoFocus
                />
                <label htmlFor="password">Password</label>
                <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                />
                {signIn.isError && <p role="alert">{messageOf(signIn.error)}</p>}
                <button type="submit" className="primary" disabled={signIn.isPending}>
                    Sign in
                </button>
            </form>
        </main>
    );
}
