import type { Context } from "hono";

export class IpUtil {
    // The address a request came from, for counting. Cloudflare sets this header itself, so a
    // visitor can't. Without it (local development) everybody has the same address.
    static addressOf(c: Context): string {
        const address = c.req.header("cf-connecting-ip");
        if (!address) return "unknown";
        // IPv4, also when it is written inside an IPv6 address (::ffff:203.0.113.7).
        if (address.includes(".")) return address.slice(address.lastIndexOf(":") + 1);
        return firstHalf(address);
    }
}

// The first 64 bits of an IPv6 address: one home owns every address below them, so counting
// whole addresses would give each of them its own count.
function firstHalf(address: string) {
    const [head = "", tail] = address.split("::");
    let groups = head.split(":").filter(Boolean);
    if (tail !== undefined) {
        const last = tail.split(":").filter(Boolean);
        const zeros = Array(8 - groups.length - last.length).fill("0");
        groups = [...groups, ...zeros, ...last];
    }
    return groups
        .slice(0, 4)
        .map((group) => parseInt(group, 16).toString(16))
        .join(":");
}
