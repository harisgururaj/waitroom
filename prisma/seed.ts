/* eslint-disable no-console */
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { PrismaClient, type CounterStatus, type TokenStatus } from "@prisma/client";
import { toServiceDate } from "../src/lib/time";

const prisma = new PrismaClient();

const DEMO_EMAIL = "admin@waitroom.demo";
const DEMO_PASSWORD = "demo1234";
const MIN = 60_000;

// Deterministic pseudo-random so every seed looks the same.
let rngState = 42;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) % 4294967296;
  return rngState / 4294967296;
}
function between(min: number, max: number) {
  return Math.round(min + rand() * (max - min));
}

const FIRST_NAMES = [
  "Aarav", "Diya", "Rohan", "Ananya", "Kabir", "Meera", "Vihaan", "Isha", "Arjun", "Sara",
  "Neel", "Priya", "Dev", "Zoya", "Rahul", "Tara", "Kiran", "Nisha", "Aditya", "Leela",
];
const LAST_NAMES = ["Sharma", "Rao", "Iyer", "Khan", "Patel", "Reddy", "Das", "Mehta", "Nair", "Gupta"];

function person(i: number) {
  const name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 7) % LAST_NAMES.length]}`;
  const phone = `+91 98${String(between(10000000, 99999999))}`;
  // Leave a few anonymous, like real walk-ins.
  return i % 5 === 3 ? { customerName: null, customerPhone: null } : { customerName: name, customerPhone: phone };
}

type PlanItem = { status: TokenStatus; priority?: boolean; counter?: number };

type SeedCounter = { id: string; name: string };

const numberState = new Map<string, number>();
function nextNumber(queueId: string, serviceDate: string) {
  const key = `${queueId}:${serviceDate}`;
  const n = (numberState.get(key) ?? 0) + 1;
  numberState.set(key, n);
  return n;
}

let personIndex = 0;

async function seedTokens(opts: {
  queueId: string;
  prefix: string;
  counters: SeedCounter[];
  plan: PlanItem[];
  /** Issue time of the first token. */
  start: Date;
  gapMins: [number, number];
  avgServiceMins: number;
  forceServiceDate?: string;
}) {
  const now = Date.now();
  let cursor = opts.start.getTime();
  const activeAssignments: Array<{ counterId: string; tokenId: string }> = [];

  for (const [i, item] of opts.plan.entries()) {
    cursor += between(opts.gapMins[0], opts.gapMins[1]) * MIN;
    const issuedAt = new Date(Math.min(cursor, now - (opts.plan.length - i) * 30_000));
    const serviceDate = opts.forceServiceDate ?? toServiceDate(issuedAt);
    const number = nextNumber(opts.queueId, serviceDate);
    const counter = opts.counters[item.counter ?? i % opts.counters.length]!;

    let calledAt: Date | null = null;
    let servedAt: Date | null = null;
    let completedAt: Date | null = null;
    let waitSeconds: number | null = null;
    let serviceSeconds: number | null = null;
    let counterId: string | null = null;

    const waitMs = between(4, 22) * MIN;
    const serviceMs = between(Math.max(1, opts.avgServiceMins - 3), opts.avgServiceMins + 4) * MIN;

    if (item.status !== "WAITING" && !(item.status === "CANCELED" && i % 2 === 0)) {
      calledAt = new Date(Math.min(issuedAt.getTime() + waitMs, now - 60_000));
      waitSeconds = Math.round((calledAt.getTime() - issuedAt.getTime()) / 1000);
      counterId = counter.id;
    }
    if (item.status === "SERVED") {
      servedAt = new Date(calledAt!.getTime() + 45_000);
      completedAt = new Date(Math.min(servedAt.getTime() + serviceMs, now - 30_000));
      serviceSeconds = Math.round((completedAt.getTime() - servedAt.getTime()) / 1000);
    }
    if (item.status === "SERVING") {
      calledAt = new Date(now - between(4, 7) * MIN);
      waitSeconds = Math.round((calledAt.getTime() - issuedAt.getTime()) / 1000);
      servedAt = new Date(calledAt.getTime() + 40_000);
    }
    if (item.status === "CALLED") {
      calledAt = new Date(now - between(1, 2) * MIN);
      waitSeconds = Math.round((calledAt.getTime() - issuedAt.getTime()) / 1000);
    }
    if (item.status === "CANCELED") {
      completedAt = new Date(Math.min((calledAt ?? issuedAt).getTime() + between(3, 10) * MIN, now - 30_000));
    }

    const token = await prisma.token.create({
      data: {
        queueId: opts.queueId,
        counterId,
        number,
        code: `${opts.prefix}-${String(number).padStart(3, "0")}`,
        qrSecret: randomUUID(),
        ...person(personIndex++),
        isPriority: Boolean(item.priority),
        status: item.status,
        serviceDate,
        sortKey: issuedAt.getTime(),
        announcedAt: calledAt,
        issuedAt,
        calledAt,
        servedAt,
        completedAt,
        waitSeconds,
        serviceSeconds,
      },
    });

    if (item.status === "CALLED" || item.status === "SERVING") {
      activeAssignments.push({ counterId: counter.id, tokenId: token.id });
    }
  }

  for (const a of activeAssignments) {
    await prisma.counter.update({ where: { id: a.counterId }, data: { activeTokenId: a.tokenId } });
  }
}

async function main() {
  await prisma.$queryRawUnsafe("PRAGMA journal_mode = WAL;");

  const existing = await prisma.admin.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    await prisma.admin.delete({ where: { id: existing.id } });
    console.log("• Removed previous demo data");
  }

  const slugTaken = await prisma.workspace.findUnique({ where: { slug: "city-care-clinic" } });
  const workspaceSlug = slugTaken ? `city-care-clinic-demo-${randomUUID().slice(0, 4)}` : "city-care-clinic";

  const admin = await prisma.admin.create({
    data: {
      name: "Demo Admin",
      email: DEMO_EMAIL,
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
    },
  });

  const workspace = await prisma.workspace.create({
    data: {
      adminId: admin.id,
      name: "City Care Clinic",
      slug: workspaceSlug,
      category: "CLINIC",
      description: "Multi-specialty outpatient clinic · Open 8 AM – 8 PM",
    },
  });

  const opd = await prisma.queue.create({
    data: { workspaceId: workspace.id, name: "General OPD", slug: "general-opd", prefix: "A", avgServiceMins: 7 },
  });
  const pharmacy = await prisma.queue.create({
    data: { workspaceId: workspace.id, name: "Pharmacy Pickup", slug: "pharmacy-pickup", prefix: "P", avgServiceMins: 3 },
  });

  const makeCounter = (queueId: string, name: string, status: CounterStatus = "OPEN") =>
    prisma.counter.create({ data: { queueId, name, status } });

  const opdCounters = [await makeCounter(opd.id, "Counter 1 · Dr. Rao"), await makeCounter(opd.id, "Counter 2 · Dr. Mehta")];
  const pharmacyCounters = [await makeCounter(pharmacy.id, "Pharmacy Window")];

  const now = Date.now();
  const today = toServiceDate(new Date(now));

  // ---- Yesterday: a full day of history for the log, CSV export & charts ----
  const yesterdayPlan: PlanItem[] = Array.from({ length: 22 }, (_, i) => ({
    status: (i % 9 === 4 ? "CANCELED" : i % 11 === 7 ? "SKIPPED" : "SERVED") as TokenStatus,
    priority: i % 8 === 2,
  }));
  await seedTokens({
    queueId: opd.id,
    prefix: "A",
    counters: opdCounters,
    plan: yesterdayPlan,
    start: new Date(now - 24 * 60 * MIN - 8 * 60 * MIN),
    gapMins: [12, 30],
    avgServiceMins: 7,
  });
  await seedTokens({
    queueId: pharmacy.id,
    prefix: "P",
    counters: pharmacyCounters,
    plan: Array.from({ length: 10 }, (_, i) => ({ status: (i === 6 ? "CANCELED" : "SERVED") as TokenStatus })),
    start: new Date(now - 24 * 60 * MIN - 7 * 60 * MIN),
    gapMins: [25, 45],
    avgServiceMins: 3,
  });

  // ---- Today: a live queue in every state ----
  await seedTokens({
    queueId: opd.id,
    prefix: "A",
    counters: opdCounters,
    forceServiceDate: today,
    plan: [
      { status: "SERVED" },
      { status: "SERVED", counter: 1 },
      { status: "CANCELED" },
      { status: "SERVED", priority: true },
      { status: "SERVED", counter: 1 },
      { status: "SKIPPED" },
      { status: "SERVED" },
      { status: "SERVED", counter: 1 },
      { status: "SERVING", counter: 1 },
      { status: "CALLED", counter: 0 },
      { status: "WAITING" },
      { status: "WAITING", priority: true },
      { status: "WAITING" },
    ],
    start: new Date(now - 150 * MIN),
    gapMins: [8, 12],
    avgServiceMins: 7,
  });
  await seedTokens({
    queueId: pharmacy.id,
    prefix: "P",
    counters: pharmacyCounters,
    forceServiceDate: today,
    plan: [{ status: "SERVED" }, { status: "CANCELED" }, { status: "SERVED" }, { status: "CALLED" }, { status: "WAITING" }],
    start: new Date(now - 70 * MIN),
    gapMins: [8, 14],
    avgServiceMins: 3,
  });

  const counts = await prisma.token.groupBy({ by: ["status"], where: { serviceDate: today }, _count: { _all: true } });
  console.log(`✔ Seeded demo workspace "${workspace.name}" (/${workspace.slug})`);
  console.log(`  Today's tokens: ${counts.map((c) => `${c.status}=${c._count._all}`).join(", ")}`);
  console.log(`  Login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`  Join:  /q/${workspace.slug}/general-opd   TV: /tv/${workspace.slug}/general-opd`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
