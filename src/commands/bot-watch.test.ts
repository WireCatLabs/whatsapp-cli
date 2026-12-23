import { createHmac } from "node:crypto"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { captureStreams, memoryKeyring } from "@wirecat/cli-base"
import { BotTokenStore, botCopy } from "@wirecat/cli-core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { WA } from "../app.js"
import type { FetchLike } from "../bot/graph.js"
import { run } from "../program.js"

const TOKEN = "EAAtest0000made0up0token"
const APP_SECRET = "s3cret-app-made-up"
const PHONE_ID = "100000000000001"

let keyring: ReturnType<typeof memoryKeyring>
let posted: unknown[]
let replyId: string

const graph: FetchLike = async (url, init) => {
  if (init.method === "POST") posted.push(JSON.parse(String(init.body)))
  const at = new URL(url)
  const body =
    at.pathname === `/v23.0/${PHONE_ID}` && !at.searchParams.has("fields")
      ? { success: true }
      : at.pathname.endsWith("/messages")
        ? { messages: [{ id: replyId }] }
        : { id: PHONE_ID, verified_name: "Test Shop", webhook_configuration: {} }
  return new Response(JSON.stringify(body))
}

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once("error", reject)
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address()
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0))
    })
  })

const environment = (streams: ReturnType<typeof captureStreams>, signal?: AbortSignal) =>
  ({
    streams,
    tty: false,
    keyring,
    botFetch: graph,
    engine: () => {
      throw new Error("a bot profile must never start the engine")
    },
    ...(signal ? { signal } : {}),
  }) as Parameters<typeof run>[1]

const USER_ID = "US.13491208655302741918"

const delivery = (text: string, seconds: number, { phone = true, userId = USER_ID } = {}) =>
  JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "200000000000002",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "70000000009", phone_number_id: PHONE_ID },
              contacts: [{ profile: { name: "Ann" }, ...(phone ? { wa_id: "70000000001" } : {}), user_id: userId }],
              messages: [
                {
                  ...(phone ? { from: "70000000001" } : {}),
                  from_user_id: userId,
                  id: `wamid.${seconds}`,
                  timestamp: String(seconds),
                  type: "text",
                  text: { body: text },
                },
              ],
            },
          },
        ],
      },
    ],
  })

beforeEach(() => {
  keyring = memoryKeyring()
  posted = []
  replyId = "wamid.reply"
  const dir = join(tmpdir(), "config")
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, "config.json"),
    JSON.stringify({ bot: { profiles: { shop: { phone_number_id: PHONE_ID } } } }),
  )
  const tokens = new BotTokenStore({ app: WA, profile: "shop", keyring })
  tokens.write(TOKEN)
  tokens.writeSecret("app-secret", APP_SECRET)
  tokens.writeSecret("verify-token", "s3cret-verify-made-up")
})

describe("wa <profile> bot watch --public-url", () => {
  it("**keeps a signed delivery in the store**, prints it, and later refuses a free-form reply after 24 hours", async () => {
    const port = await freePort()
    const stop = new AbortController()
    const streams = captureStreams()
    const watching = run(
      ["shop", "bot", "watch", "--jsonl", "--public-url", "https://shop.example.ts.net", "--port", String(port)],
      environment(streams, stop.signal),
    )
    await vi.waitFor(() => expect(streams.stderr.join("")).toContain("receiving at"), { interval: 5 })
    const at = new URL(`http://127.0.0.1:${port}/`)
    const handshake = await fetch(
      new URL("/?hub.mode=subscribe&hub.verify_token=s3cret-verify-made-up&hub.challenge=7", at),
    )
    const body = delivery("hello shop", 1761000000)
    const sign = (secret: string) => `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`
    const forged = await fetch(at, { method: "POST", body, headers: { "x-hub-signature-256": sign("guess") } })
    const kept = await fetch(at, { method: "POST", body, headers: { "x-hub-signature-256": sign(APP_SECRET) } })
    stop.abort()

    expect(await watching).toBe(0)
    expect([handshake.status, await handshake.text(), forged.status, kept.status]).toEqual([200, "7", 401, 200])
    expect(streams.stdout.map((line) => JSON.parse(line))).toEqual([
      expect.objectContaining({ id: "wamid.1761000000", text: "hello shop", chatId: "70000000001" }),
    ])

    const late = captureStreams()
    const refused = await run(["shop", "bot", "messages", "send", "70000000001", "still there?"], environment(late))
    expect(refused).not.toBe(0)
    expect(late.stderr.join("")).toContain("only a template")
    expect(posted).toEqual([])
  })

  const watchOn = async () => {
    const port = await freePort()
    const stop = new AbortController()
    const streams = captureStreams()
    const watching = run(
      ["shop", "bot", "watch", "--jsonl", "--public-url", "https://shop.example.ts.net", "--port", String(port)],
      environment(streams, stop.signal),
    )
    await vi.waitFor(() => expect(streams.stderr.join("")).toContain("receiving at"), { interval: 5 })
    return {
      deliver: async (body: string) => {
        const signature = `sha256=${createHmac("sha256", APP_SECRET).update(body).digest("hex")}`
        const answer = await fetch(`http://127.0.0.1:${port}/`, {
          method: "POST",
          body,
          headers: { "x-hub-signature-256": signature },
        })
        return answer.status
      },
      end: async () => {
        stop.abort()
        return watching
      },
    }
  }

  const keptIn = (chat: string) => {
    const copy = botCopy("whatsapp-bot")
    return copy.read(async (store) => {
      const page = await store.messages.messages(copy.accountOf(PHONE_ID), chat, { limit: 10 })
      return page.items.map(({ text }) => text)
    })
  }

  it("**keeps one chat for a person** Meta names by user id alone, then with the number, then alone again", async () => {
    const userId = "US.20000000000000000001"
    const chat = `user:${userId}`
    const now = Math.floor(Date.now() / 1000)
    const { deliver, end } = await watchOn()
    expect(await deliver(delivery("no number", now - 30, { phone: false, userId }))).toBe(200)
    expect(await keptIn(chat)).toEqual(["no number"])

    const streams = captureStreams()
    expect(await run(["shop", "bot", "messages", "send", chat, "reply one"], environment(streams))).toBe(0)
    expect(posted).toMatchObject([{ recipient: userId, text: { body: "reply one" } }])
    expect(await keptIn(chat)).toEqual(["no number", "reply one"])

    expect(await deliver(delivery("with number", now - 20, { userId }))).toBe(200)
    expect(await deliver(delivery("no number again", now - 10, { phone: false, userId }))).toBe(200)
    expect(await end()).toBe(0)

    expect(await keptIn(chat)).toEqual([])
    const all = await keptIn("70000000001")
    expect(all).toEqual(expect.arrayContaining(["no number", "reply one", "with number", "no number again"]))

    replyId = "wamid.reply-two"
    expect(await run(["shop", "bot", "messages", "send", chat, "reply two"], environment(captureStreams()))).toBe(0)
    expect(await keptIn("70000000001")).toContain("reply two")
    expect(await keptIn(chat)).toEqual([])
  })

  it("**has Meta send a delivery again** while the store cannot say whose chat it is", async () => {
    const { deliver, end } = await watchOn()
    vi.stubEnv("MESSAGING_STORE", mkdtempSync(join(tmpdir(), "not-a-file-")))
    const body = delivery("later", 1761000100, { phone: false, userId: "US.3" })
    const refused = await deliver(body)
    vi.stubEnv("MESSAGING_STORE", undefined)
    const kept = await deliver(body)
    await end()

    expect([refused, kept]).toEqual([503, 200])
    expect(await keptIn("user:US.3")).toEqual(["later"])
  })

  it("**keeps a receipt and a reaction on the message the bot sent**", async () => {
    replyId = "wamid.sent"
    expect(await run(["shop", "bot", "messages", "send", "70000000005", "hi"], environment(captureStreams()))).toBe(0)
    const { deliver, end } = await watchOn()
    const body = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                metadata: { phone_number_id: PHONE_ID },
                contacts: [{ profile: { name: "Eve" }, wa_id: "70000000005", user_id: "US.5" }],
                statuses: [{ id: replyId, status: "read", timestamp: "1761000200", recipient_id: "70000000005" }],
                messages: [
                  {
                    from: "70000000005",
                    from_user_id: "US.5",
                    id: "wamid.reaction",
                    timestamp: "1761000201",
                    type: "reaction",
                    reaction: { message_id: replyId, emoji: "👍" },
                  },
                ],
              },
            },
          ],
        },
      ],
    })
    expect(await deliver(body)).toBe(200)
    await end()

    const copy = botCopy("whatsapp-bot")
    const account = copy.accountOf(PHONE_ID)
    const [held, reactors] = await copy.read(async (store) => [
      (await store.messages.messages(account, "70000000005", { limit: 5 })).items,
      await store.messages.reactors(account, "70000000005", replyId),
    ])
    expect(held).toMatchObject([{ id: replyId, delivery: "read" }])
    expect(reactors).toMatchObject([{ person: { id: "user:US.5" }, reaction: "👍" }])
  })
})
