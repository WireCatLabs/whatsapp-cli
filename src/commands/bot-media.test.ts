import { createHmac } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { captureStreams, memoryKeyring } from "@wirecat/cli-base"
import { BotTokenStore } from "@wirecat/cli-core"
import { expect, it, vi } from "vitest"
import { WA } from "../app.js"
import type { FetchLike } from "../bot/graph.js"
import { run } from "../program.js"

const APP_SECRET = "s3cret-app-made-up"
const PHONE_ID = "100000000000001"
const MEDIA_ID = "300000000000003"

const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once("error", reject)
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address()
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0))
    })
  })

const delivery = JSON.stringify({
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
            contacts: [{ profile: { name: "Ann" }, wa_id: "70000000001" }],
            messages: [
              { type: "image", image: { id: MEDIA_ID, mime_type: "image/jpeg" }, id: "wamid.photo" },
              { type: "text", text: { body: "and a word" }, id: "wamid.words" },
            ].map((message) => ({ ...message, from: "70000000001", timestamp: "1761000000" })),
          },
        },
      ],
    },
  ],
})

it("**saves a photo by the id `bot watch` printed**, as docs/bot.md says, and says when a message has no file", async () => {
  const keyring = memoryKeyring()
  const tokens = new BotTokenStore({ app: WA, profile: "shop", keyring })
  tokens.write("EAAtest0000made0up0token")
  tokens.writeSecret("app-secret", APP_SECRET)
  tokens.writeSecret("verify-token", "s3cret-verify-made-up")
  mkdirSync(join(tmpdir(), "config"), { recursive: true })
  const profiles = { shop: { phone_number_id: PHONE_ID } }
  writeFileSync(join(tmpdir(), "config", "config.json"), JSON.stringify({ bot: { profiles } }))
  const asked: string[] = []
  const graph: FetchLike = async (url) => {
    const { hostname, pathname } = new URL(url)
    asked.push(pathname)
    if (hostname !== "graph.facebook.com") return new Response("jpeg bytes")
    return Response.json(
      pathname.endsWith(MEDIA_ID) ? { url: "https://lookaside.example/media/abc" } : { id: PHONE_ID },
    )
  }
  const wa = (argv: string[], signal?: AbortSignal) => {
    const streams = captureStreams()
    const done = run(["shop", "bot", ...argv], {
      streams,
      tty: false,
      keyring,
      botFetch: graph,
      ...(signal ? { signal } : {}),
    } as Parameters<typeof run>[1])
    return { streams, done }
  }

  const port = await freePort()
  const stop = new AbortController()
  const watch = wa(
    ["watch", "--jsonl", "--public-url", "https://shop.example.ts.net", "--port", String(port)],
    stop.signal,
  )
  await vi.waitFor(() => expect(watch.streams.stderr.join("")).toContain("receiving at"), { interval: 5 })
  const signature = `sha256=${createHmac("sha256", APP_SECRET).update(delivery).digest("hex")}`
  await fetch(`http://127.0.0.1:${port}/`, {
    method: "POST",
    body: delivery,
    headers: { "x-hub-signature-256": signature },
  })
  stop.abort()
  await watch.done
  const [photo, words] = watch.streams.stdout.map((line) => String(JSON.parse(line).id))

  const output = join(tmpdir(), "from-watch.jpg")
  const saved = wa(["media", "download", String(photo), "--output", output])
  expect(await saved.done, saved.streams.stderr.join("")).toBe(0)
  expect(readFileSync(output, "utf8")).toBe("jpeg bytes")
  expect(asked.slice(-2)).toEqual([`/v23.0/${MEDIA_ID}`, "/media/abc"])

  const fileless = wa(["media", "download", String(words), "--output", join(tmpdir(), "none.jpg")])
  expect(await fileless.done).toBe(6)
  expect(fileless.streams.stderr.join("")).toContain("has no file")
})
