import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { useId, useRef } from "react";
import { api, messageOf } from "./api.ts";

export function CancelSubscription({ id, cancelled }: { id: number; cancelled: boolean }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const queryClient = useQueryClient();
    const cancel = useMutation({
        mutationFn: () =>
            parseResponse(api.subscriptions[":id"].cancel.$post({ param: { id: String(id) } })),
        onSuccess: () => {
            dialog.current?.close();
            return queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
        }
    });

    function open() {
        cancel.reset(); // forget the last try's error
        dialog.current?.showModal();
    }

    return (
        <>
            {cancel.isSuccess && (
                <p role="status">
                    {(cancel.data.refundCents / 100).toFixed(2)} will be refunded.
                </p>
            )}
            {!cancelled && (
                <button type="button" onClick={open}>
                    Cancel subscription
                </button>
            )}
            <dialog ref={dialog} aria-labelledby={titleId}>
                <h1 id={titleId}>Cancel the subscription?</h1>
                <p>The unused days are refunded. Your team stays, but it can't add people.</p>
                {/* A refusal, such as an unpaid invoice. The dialog stays open to show it. */}
                {cancel.isError && <p role="alert">{messageOf(cancel.error)}</p>}
                {/* The browser focuses the first button, so the safe one comes first. */}
                <form method="dialog">
                    <button>Keep it</button>{" "}
                    <button
                        type="button"
                        className="danger"
                        disabled={cancel.isPending}
                        onClick={() => cancel.mutate()}
                    >
                        Cancel subscription
                    </button>
                </form>
            </dialog>
        </>
    );
}
