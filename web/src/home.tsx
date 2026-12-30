import { useQuery } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { api, messageOf } from "./api.ts";
import { CancelSubscription } from "./cancel-subscription.tsx";

export function Home({ isOwner }: { isOwner: boolean }) {
    return (
        <main>
            <Subscriptions isOwner={isOwner} />
            <Teams />
            {isOwner && <MarketingEmails />}
        </main>
    );
}

function Subscriptions({ isOwner }: { isOwner: boolean }) {
    const list = useQuery({
        queryKey: ["subscriptions"],
        queryFn: () => parseResponse(api.subscriptions.$get())
    });
    return (
        <section>
            <h1>Subscription</h1>
            {list.isError && <p role="alert">{messageOf(list.error)}</p>}
            {list.data?.subscriptions.length === 0 && <p>No subscription yet.</p>}
            {list.data?.subscriptions.map(({ id, plan, seatLimit, status, endsAt }) => (
                <article key={id}>
                    <h2>{plan} plan</h2>
                    <p>
                        {status === "cancelled"
                            ? "Cancelled."
                            : `Paid until ${new Date(endsAt).toLocaleDateString()}.`}{" "}
                        Teams of up to {seatLimit}.
                    </p>
                    {/* Hiding it is a courtesy. The server refuses everyone else anyway. */}
                    {isOwner && <CancelSubscription id={id} cancelled={status === "cancelled"} />}
                </article>
            ))}
        </section>
    );
}

function Teams() {
    const list = useQuery({
        queryKey: ["teams"],
        queryFn: () => parseResponse(api.teams.$get())
    });
    return (
        <section>
            <h1>Teams</h1>
            {list.isError && <p role="alert">{messageOf(list.error)}</p>}
            {list.data?.teams.length === 0 && <p>No teams yet.</p>}
            {list.data?.teams.map(({ id, name, memberCount, memberLimit }) => (
                <article key={id}>
                    <h2>{name}</h2>
                    <p>
                        {memberCount} of {memberLimit} members
                    </p>
                    <Members teamId={id} />
                </article>
            ))}
        </section>
    );
}

function Members({ teamId }: { teamId: number }) {
    const list = useQuery({
        queryKey: ["teams", teamId, "members"],
        queryFn: () =>
            parseResponse(api.teams[":id"].members.$get({ param: { id: String(teamId) } }))
    });
    if (list.isError) return <p role="alert">{messageOf(list.error)}</p>;
    return (
        <ul>
            {list.data?.members.map((member) => (
                <li key={member.userId}>{member.email}</li>
            ))}
        </ul>
    );
}

// Sent after a cancellation, by an event. So a new one appears here a little later.
function MarketingEmails() {
    const list = useQuery({
        queryKey: ["marketing-emails"],
        queryFn: () => parseResponse(api["marketing-emails"].$get())
    });
    return (
        <section>
            <h1>Emails from us</h1>
            {list.isError && <p role="alert">{messageOf(list.error)}</p>}
            {list.data?.emails.length === 0 && <p>No emails yet.</p>}
            {list.data?.emails.map(({ id, subject, sentAt }) => (
                <article key={id}>
                    <h2>{subject}</h2>
                    <p>{sentAt ? `Sent on ${new Date(sentAt).toLocaleDateString()}.` : "On its way."}</p>
                </article>
            ))}
        </section>
    );
}
