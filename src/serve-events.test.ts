import { captureStreams } from "@wirecat/cli-base"
import type { MessageHit } from "@wirecat/cli-core"
import { type ServeEventOptions, serveEventCases } from "@wirecat/cli-core/testing"
import { describe, expect, it } from "vitest"
import type { WaMessage } from "./engine/contract.js"
import { run } from "./program.js"
import { fakeEngine, whatsAppIds } from "./testing/fake-engine.js"

const waOf = (message: MessageHit): WaMessage => ({
  id: message.id,
  chat: message.chatId,
  sender: message.senderId,
  senderName: message.senderName,
  fromMe: false,
  timestamp: message.timestamp,
  editedAt: message.editedAt,
  text: message.text,
  replyTo: null,
  attachments: [],
})

let profiles = 0

const start: ServeEventOptions["start"] = async ({ env, seed }) => {
  const engine = fakeEngine(seed)
  const ended = new AbortController()
  const streams = captureStreams()
  profiles += 1
  const running = run([`serve-events-${profiles}`, "serve", "--json"], {
    streams,
    tty: false,
    env,
    signal: ended.signal,
    engine: () => engine,
  })
  await expect.poll(() => streams.stderr.join(""), { timeout: 5_000 }).toContain("listening")
  return {
    account: { provider: "whatsapp", account: String(seed.account?.id) },
    deliver: (event) =>
      event.event === "delete"
        ? engine.push({ event: "delete", chat: String(event.chatId), id: event.messageId })
        : engine.push({ event: event.event, message: waOf(event.message) }),
    stop: async () => {
      ended.abort()
      await running
    },
  }
}

describe("wa serve keeps what WhatsApp pushes", () => {
  for (const { name, run: check } of serveEventCases({ start, ids: whatsAppIds })) it(name, check)
})
