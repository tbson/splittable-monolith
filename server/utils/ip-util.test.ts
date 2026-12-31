import { Hono } from "hono";
import { expect, test } from "vitest";
import { IpUtil } from "./ip-util.ts";

const app = new Hono().get("/", (c) => c.text(IpUtil.addressOf(c)));
const addressOf = async (ip?: string) => {
    const headers: Record<string, string> = {};
    if (ip) headers["cf-connecting-ip"] = ip;
    return (await app.request("/", { headers })).text();
};

test("an IPv4 address is kept whole", async () => {
    expect(await addressOf("203.0.113.7")).toBe("203.0.113.7");
    expect(await addressOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
});

test("an IPv6 address is cut to the 64 bits one home owns, however it is written", async () => {
    const home = await addressOf("2001:db8:1:2:3:4:5:6");
    expect(home).toBe("2001:db8:1:2");
    expect(await addressOf("2001:db8:1:2::9")).toBe(home);
    expect(await addressOf("2001:0DB8:0001:0002::1")).toBe(home);
    expect(await addressOf("2001:db8:1:3::9")).not.toBe(home);
    expect(await addressOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(await addressOf("::1")).toBe("0:0:0:0");
});

test("without Cloudflare's header there is one address for everybody", async () => {
    expect(await addressOf()).toBe("unknown");
});
