import { sql } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { openDb } from "#server/db/client.ts";
import { cookieOf, send } from "#server/test/client.ts";
import { startTestD1 } from "#server/test/db.ts";
import { seedWorkspace } from "#server/test/seed.ts";
import { payRefundsAction } from "#server/modules/billing/api/action/cancellation/pay-refunds/index.ts";

const d1 = await startTestD1();
const db = openDb(d1);

// The demo's refunds are lines in the log.
const log = vi.spyOn(console, "log");
const errorLog = vi.spyOn(console, "error");
beforeEach(() => {
    log.mockReset();
    errorLog.mockReset();
});
function refundsSent(): { key: string; amountCents: number }[] {
    return log.mock.calls.filter(([kind]) => kind === "refund").map(([, json]) => JSON.parse(json));
}

let count = 0;
// A subscription cancelled through the route, which records its refund.
async function newRefund() {
    count += 1;
    const name = `Workspace ${count}`;
    const { owner, subscriptionId } = await seedWorkspace(db, name, `owner${count}@example.test`);
    const cookie = await cookieOf(owner);
    const res = await send(d1, "POST", `/api/subscriptions/${subscriptionId}/cancel`, { cookie });
    expect(res.status).toBe(200);
    return refundOf(subscriptionId);
}

type Payment = { id: number; subscriptionId: number; amountCents: number };
function refundOf(subscriptionId: number) {
    return db.get<Payment>(sql`
        SELECT id, subscription_id AS subscriptionId, kind, amount_cents AS amountCents, status,
               provider_ref AS providerRef
        FROM payments
        WHERE subscription_id = ${subscriptionId}
    `);
}

test("a recorded refund is paid once, and keeps the payment service's id", async () => {
    const refund = await newRefund();
    expect(refund).toMatchObject({ kind: "refund", status: "pending", providerRef: null });

    await payRefundsAction(db);
    await payRefundsAction(db);
    const key = `refund-${refund.id}`;
    expect(refundsSent()).toEqual([{ key, amountCents: refund.amountCents }]);
    expect(await refundOf(refund.subscriptionId)).toMatchObject({
        status: "done",
        providerRef: `demo-${key}`
    });
});

test("two runs at once ask with the same key, so the payment service pays once", async () => {
    const refund = await newRefund();
    await Promise.all([payRefundsAction(db), payRefundsAction(db)]);
    expect(new Set(refundsSent().map(({ key }) => key))).toEqual(new Set([`refund-${refund.id}`]));
    expect(await refundOf(refund.subscriptionId)).toMatchObject({ status: "done" });
    expect(errorLog).not.toHaveBeenCalled();
});

test("a refund that fails stays pending for the next run, and doesn't stop the others", async () => {
    const first = await newRefund();
    const second = await newRefund();
    log.mockImplementationOnce(() => {
        throw new Error("the payment service is down");
    });
    await payRefundsAction(db);
    expect(errorLog).toHaveBeenCalledOnce();
    expect(await refundOf(first.subscriptionId)).toMatchObject({ status: "pending" });
    expect(await refundOf(second.subscriptionId)).toMatchObject({ status: "done" });

    await payRefundsAction(db);
    expect(await refundOf(first.subscriptionId)).toMatchObject({ status: "done" });
});

test("a charge is never paid back by mistake", async () => {
    const { subscriptionId } = await seedWorkspace(db, "Charged", "owner@charged.test");
    await db.run(sql`
        INSERT INTO payments (subscription_id, kind, amount_cents, status)
        VALUES (${subscriptionId}, 'charge', 3000, 'pending')
    `);
    await payRefundsAction(db);
    expect(refundsSent()).toEqual([]);
    expect(await refundOf(subscriptionId)).toMatchObject({ kind: "charge", status: "pending" });
});
