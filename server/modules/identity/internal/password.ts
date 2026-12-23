// PBKDF2 from WebCrypto: built into Workers, so no dependency. 100,000 rounds is what Workers is
// known to accept, and less than what is recommended today (600,000). The number is stored with
// each hash, so it can be raised later without breaking old ones.
const ROUNDS = 100_000;

export async function hashPassword(password: string): Promise<string> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, ROUNDS);
    return `pbkdf2$${ROUNDS}$${toBase64(salt)}$${toBase64(hash)}`;
}

export async function isPasswordCorrect(password: string, stored: string): Promise<boolean> {
    const [algorithm, rounds, salt, hash] = stored.split("$");
    if (algorithm !== "pbkdf2" || !rounds || !salt || !hash) {
        throw new Error("A stored password hash is malformed");
    }
    const expected = fromBase64(hash);
    const actual = await derive(password, fromBase64(salt), Number(rounds));
    // Compares every byte, so the time it takes says nothing about where they differ.
    let difference = expected.length ^ actual.length;
    for (let i = 0; i < actual.length; i++) difference |= actual[i]! ^ (expected[i] ?? 0);
    return difference === 0;
}

// Checked when nobody has the email, so that it takes as long as a wrong password. Random bytes
// in the shape of a hash: no known password matches it.
export const DUMMY_HASH =
    "pbkdf2$100000$1vk+vGv5LX1OxJVIUD8zeg==$DubW9qkPuH50W5NAyYBZtbGaoKbMxM6PAIBo7esBrF4=";

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(password),
        "PBKDF2",
        false,
        ["deriveBits"]
    );
    const algorithm = { name: "PBKDF2", hash: "SHA-256", salt, iterations };
    return new Uint8Array(await crypto.subtle.deriveBits(algorithm, key, 256));
}

function toBase64(bytes: Uint8Array) {
    return btoa(String.fromCharCode(...bytes));
}

function fromBase64(text: string) {
    return Uint8Array.from(atob(text), (character) => character.charCodeAt(0));
}
