import { z } from "zod";

// Shapes of input that more than one route takes.
export class InputUtil {
    // An id in a path: a string on the wire, a number in the code.
    static readonly pathId = z
        .string()
        .regex(/^[1-9]\d{0,14}$/)
        .transform(Number);

    static readonly email = z.string().trim().toLowerCase().pipe(z.email());
}
