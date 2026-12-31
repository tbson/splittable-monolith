import { z } from "zod";

// Shapes of input that more than one route takes.
export class InputUtil {
    // An id in a path: a string on the wire, a number in the code.
    static readonly pathId = z
        .string()
        .regex(/^[1-9]\d{0,14}$/)
        .transform(Number);

    // 254: the longest an address can be.
    static readonly email = z.string().trim().toLowerCase().max(254).pipe(z.email());
}
