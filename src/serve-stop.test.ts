import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { captureStreams } from "@wirecat/cli-base"
import { openStore } from "@wirecat/cli-core"
import { contractSeed } from "@wirecat/cli-core/testing"
import { beforeEach, describe, expect, it } from "vitest"
import type { WaMessage } from "./engine/contract.js"
import { run } from "./program.js"
import { fakeEngine, whatsAppIds } from "./testing/fake-engine.js"

const seed = contractSeed({ ids: whatsAppIds })
const arriving = (id: string): WaMessage => ({
  id,
  chat: seed.dialog,
  sender: seed.person,
  senderName: "Ann Lee",
  fromMe: false,
  timestamp: "2026-09-02T08:00:00.000Z",
  editedAt: null,
  text: `synthetic ${id}`,
  replyTo: null,
  attachments: [],
})

let store = ""
let profiles = 0

const listening = async (command: "serve" | "watch") => {
  const engine = fakeEngine(seed)
  const ended = new AbortController()
  const streams = captureStreams()
  profiles += 1
  const running = run([`stopping-${profiles}`, command, command === "watch" ? "--jsonl" : "--json"], {
    streams,
    tty: false,
    env: { ...process.env, MESSAGING_STORE: store },
    signal: ended.signal,
    engine: () => engine,
  })
  await expect.poll(() => streams.stderr.join(""), { timeout: 5_000 }).toContain("listening")
  return {
    engine,
    stop: () => {
      ended.abort()
      return running
    },
  }
}

const storedIds = async () => {
  const opened = await openStore({ env: { ...process.env, MESSAGING_STORE: store }, command: "wa" })
  try {
    const account = { provider: "whatsapp" as const, account: String(seed.account?.id) }
    return (await opened.messages.messages(account, seed.dialog, { limit: 100 })).items.map(({ id }) => id)
  } finally {
    await opened.close()
  }
}

beforeEach(() => {
  store = join(mkdtempSync(join(tmpdir(), "wa-stop-")), "messages.db")
})

describe("what WhatsApp delivers around a stop or a busy store", () => {
  it.each(["serve", "watch"] as const)("%s saves a message that arrives while the engine closes", async (command) => {
    const { engine, stop } = await listening(command)
    const close = engine.close
    engine.close = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      engine.push({ event: "message", message: arriving("3EB0000000000000000G01"), kept: 1 })
      return close()
    }
    await stop()
    expect(await storedIds()).toContain("3EB0000000000000000G01")
    expect(engine.savedEvents).toEqual([{ kept: 1, saved: true }])
  })

  it("tells the engine a message was not saved while another process holds the store", async () => {
    const { engine, stop } = await listening("serve")
    engine.push({ event: "message", message: arriving("3EB0000000000000000L00"), kept: 1 })
    await expect.poll(() => engine.savedEvents, { timeout: 5_000 }).toEqual([{ kept: 1, saved: true }])
    const other = new DatabaseSync(store)
    other.exec("BEGIN IMMEDIATE")
    engine.push({ event: "message", message: arriving("3EB0000000000000000L01"), kept: 2 })
    await expect.poll(() => engine.savedEvents.at(-1), { timeout: 15_000 }).toEqual({ kept: 2, saved: false })
    other.exec("ROLLBACK")
    other.close()
    engine.push({ event: "message", message: arriving("3EB0000000000000000L01"), kept: 2 })
    await expect.poll(() => engine.savedEvents.at(-1), { timeout: 5_000 }).toEqual({ kept: 2, saved: true })
    await stop()
    expect(await storedIds()).toContain("3EB0000000000000000L01")
  }, 30_000)

  // The engine hands on the message again, and after it what was stored about it since (liveevents.go).
  it("a message saved late does not come back after its deletion", async () => {
    const { engine, stop } = await listening("serve")
    const id = "3EB0000000000000000D01"
    const message = { event: "message" as const, message: arriving(id), kept: 1 }
    const deletion = { event: "delete" as const, chat: seed.dialog, id, kept: 2 }
    for (const event of [deletion, message, deletion]) engine.push(event)
    await expect.poll(() => engine.savedEvents.length, { timeout: 5_000 }).toBe(3)
    await stop()
    expect(await storedIds()).not.toContain(id)
  })
})
