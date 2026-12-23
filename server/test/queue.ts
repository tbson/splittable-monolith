import type { AppEvent } from "#server/env.ts";

// A queue that only remembers what was sent. The test decides when a message arrives.
export function fakeQueue() {
    const sent: AppEvent[] = [];
    const queue = {
        send: async (body: AppEvent) => void sent.push(body),
        sendBatch: async (messages: Iterable<{ body: AppEvent }>) => {
            for (const { body } of messages) sent.push(body);
        }
    } as unknown as Queue<AppEvent>;
    return { queue, sent };
}

// Messages as the platform delivers them, and what the handler answered to each.
export function batchOf(...events: AppEvent[]) {
    const answers: ("ack" | "retry" | undefined)[] = events.map(() => undefined);
    const messages = events.map((body, i) => ({
        body,
        ack: () => void (answers[i] = "ack"),
        retry: () => void (answers[i] = "retry")
    }));
    return { batch: { messages } as unknown as MessageBatch<AppEvent>, answers };
}
