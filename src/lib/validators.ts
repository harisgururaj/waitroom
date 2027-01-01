import { z } from "zod";

export const CATEGORIES = ["CLINIC", "COLLEGE", "CANTEEN", "SALON", "OTHER"] as const;
export const COUNTER_STATUSES = ["OPEN", "BREAK", "CLOSED"] as const;
export const TOKEN_STATUSES = ["WAITING", "CALLED", "SERVING", "HOLD", "SERVED", "CANCELED", "SKIPPED"] as const;

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

const optionalPhone = z
  .string()
  .trim()
  .max(20, "Phone number is too long")
  .regex(/^[+\d\s()-]*$/, "Phone number can only contain digits, spaces, +, - and ()")
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const emailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .max(120, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

export const prefixSchema = z
  .string({ error: "Prefix is required" })
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9]{0,2}$/, "Prefix must be 1–3 characters, starting with a letter (e.g. A, OPD)");

const avgMins = z.coerce
  .number({ error: "Average service minutes must be a number" })
  .int("Average service minutes must be a whole number")
  .min(1, "Average service time must be at least 1 minute")
  .max(240, "Average service time must be at most 240 minutes");

export const categorySchema = z.enum(CATEGORIES, { error: "Choose a valid category" });
export const counterStatusSchema = z.enum(COUNTER_STATUSES, { error: "Choose a valid counter status" });

export const registerSchema = z.object({
  name: trimmed(2, 80, "Name"),
  email: emailSchema,
  password: z.string({ error: "Password is required" }).min(8, "Password must be at least 8 characters").max(128),
  workspaceName: trimmed(2, 80, "Business name"),
  category: categorySchema.default("OTHER"),
  queueName: trimmed(2, 60, "Queue name").optional().default("General"),
  prefix: prefixSchema.optional().default("A"),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(128),
});

export const workspaceCreateSchema = z.object({
  name: trimmed(2, 80, "Business name"),
  category: categorySchema.default("OTHER"),
  description: optionalText(300),
  createDefaultQueue: z.boolean().optional().default(true),
});

export const workspaceUpdateSchema = z.object({
  name: trimmed(2, 80, "Business name").optional(),
  category: categorySchema.optional(),
  description: optionalText(300),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug can only contain lowercase letters, numbers and dashes")
    .min(2, "Slug must be at least 2 characters")
    .max(48, "Slug must be at most 48 characters")
    .optional(),
});

export const queueCreateSchema = z.object({
  name: trimmed(2, 60, "Queue name"),
  prefix: prefixSchema,
  avgServiceMins: avgMins.default(5),
  isActive: z.boolean().optional().default(true),
});

export const queueUpdateSchema = z.object({
  name: trimmed(2, 60, "Queue name").optional(),
  prefix: prefixSchema.optional(),
  avgServiceMins: avgMins.optional(),
  isActive: z.boolean().optional(),
});

export const counterCreateSchema = z.object({
  name: trimmed(1, 60, "Counter name"),
  status: counterStatusSchema.optional().default("OPEN"),
});

export const counterUpdateSchema = z.object({
  name: trimmed(1, 60, "Counter name").optional(),
  status: counterStatusSchema.optional(),
});

export const customerTokenFields = {
  customerName: optionalText(60),
  customerPhone: optionalPhone,
  isPriority: z.boolean().optional().default(false),
};

export const walkInSchema = z.object(customerTokenFields);

export const publicJoinSchema = z.object({
  workspaceSlug: z.string().trim().min(1).max(80),
  queueSlug: z.string().trim().min(1).max(80),
  ...customerTokenFields,
});

const id = z.string({ error: "Id is required" }).trim().min(1, "Id is required").max(64);

export const deskActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("next"), counterId: id }),
  z.object({ action: z.literal("recall"), counterId: id }),
  z.object({ action: z.literal("start"), counterId: id }),
  z.object({ action: z.literal("serve"), counterId: id }),
  z.object({ action: z.literal("hold"), counterId: id }),
  z.object({ action: z.literal("skip"), counterId: id }),
  z.object({ action: z.literal("resume"), counterId: id, tokenId: id }),
  z.object({ action: z.literal("checkin"), counterId: id, tokenId: id }),
  z.object({ action: z.literal("holdToken"), tokenId: id }),
  z.object({ action: z.literal("requeue"), tokenId: id }),
  z.object({ action: z.literal("cancel"), tokenId: id }),
]);

export type DeskAction = z.infer<typeof deskActionSchema>;

export const verifyScanSchema = z
  .object({
    qrSecret: z.string().trim().max(200).optional(),
    code: z.string().trim().max(20).optional(),
    queueId: id,
    counterId: id.optional(),
  })
  .refine((v) => Boolean(v.qrSecret || v.code), { message: "Provide a scanned QR secret or a token code" });

export const historyFilterSchema = z.object({
  date: z.string().optional(),
  status: z.enum(["ALL", ...TOKEN_STATUSES]).optional().default("ALL"),
  q: z.string().trim().max(60).optional().default(""),
});
