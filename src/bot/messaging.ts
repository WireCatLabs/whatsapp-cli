import { CliError } from "@wirecat/cli-base"
import { type Attachment, type BotChatRef, type BotSendOptions, type Message, uploadBlob } from "@wirecat/cli-core"
import type { GraphTransport } from "./graph.js"
import { mimeOf } from "./mime.js"

/** 24 hours: after a person's last message, Meta takes only a template ([pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)). */
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000

/**
 * Who a chat is, as Meta addresses them. A person Meta names by business-scoped user id is the chat
 * `user:<id>` and goes as `recipient`; one named by phone number is the digits and goes as `to`.
 */
export const addressOf = (chat: BotChatRef): Record<string, string> => {
  const trimmed = chat.trim()
  if (trimmed.startsWith("user:")) return { recipient: trimmed.slice("user:".length) }
  if (/^\d{6,15}$/.test(trimmed)) return { to: trimmed }
  throw new CliError(
    "validation_error",
    "a WhatsApp chat is a phone number in digits, or user:<id> as `bot watch` shows it",
  )
}

type Kind = "image" | "video" | "audio" | "document"

/** What Meta shows the file as: by its type, unless `--as-file` asked for a file to download. */
const kindOf = (upload: { kind: string; asFile?: true }, mime: string): Kind => {
  if (upload.asFile) return "document"
  if (upload.kind === "voice" || mime.startsWith("audio/")) return "audio"
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("video/")) return "video"
  return "document"
}

/** A message the bot sent, for the local copy: Meta answers a send with its id alone. */
export const sentMessage = ({
  id,
  chat,
  sender,
  text,
  replyTo,
  attachments = [],
}: {
  id: string
  chat: BotChatRef
  sender: string
  text: string
  replyTo?: string | undefined
  attachments?: Attachment[]
}): Message => ({
  id,
  chatId: chat,
  senderId: sender,
  senderName: null,
  timestamp: new Date().toISOString(),
  editedAt: null,
  text,
  outgoing: true,
  attachments,
  replyTo: null,
  ...(replyTo ? { replyToId: replyTo } : {}),
  forwardedFrom: null,
  reactions: null,
})

export const firstId = (answer: unknown): string => {
  const id = (answer as { messages?: { id?: string }[] }).messages?.[0]?.id
  if (!id)
    throw new CliError(
      "outcome_unknown",
      "Meta took the message but named no id; look for it before sending it again",
      {
        operation: "sendMessage",
        retryable: false,
      },
    )
  return id
}

/** `POST /<phone-number-id>/media`: the file goes up once, and a message names it by the id Meta gives back. */
export const uploadMedia = async (
  graph: GraphTransport,
  phoneNumberId: string,
  file: { blob: Blob; name: string; type: string },
): Promise<string> => {
  const form = new FormData()
  form.append("messaging_product", "whatsapp")
  form.append("type", file.type)
  form.append("file", file.blob, file.name)
  const answer = (await graph.call({
    path: `/${phoneNumberId}/media`,
    endpoint: "/:id/media",
    method: "POST",
    form,
    // Nobody sees an upload: one that fails has sent no message, and may be repeated.
    reads: true,
    operation: "uploadMedia",
  })) as { id?: string }
  if (!answer.id) throw new CliError("invalid_response", "Meta took the file but named no media id")
  return answer.id
}

const PLAIN_TEXT = "WhatsApp formats with its own *bold* and _italic_ marks in the text; send it as plain text"

/** `true` is sent, a string is the refusal: an option left out of the message would look sent. */
const SEND_OPTIONS: Record<keyof BotSendOptions, true | string> = {
  replyTo: true,
  attachments: true,
  silent: "WhatsApp has no silent message; send it without --silent",
  markup: PLAIN_TEXT,
  formatting: PLAIN_TEXT,
  html: PLAIN_TEXT,
  buttons:
    "wa does not send buttons yet; send it without --button, or as an interactive message with `bot api send-message`",
}

const KEPT_AS: Record<Kind, string> = { image: "photo", video: "video", audio: "audio", document: "file" }

const refuseUnsendable = (options: BotSendOptions) => {
  for (const [name, answer] of Object.entries(SEND_OPTIONS)) {
    const value = options[name as keyof BotSendOptions]
    const given = Array.isArray(value) ? value.length > 0 : Boolean(value)
    if (given && answer !== true) throw new CliError("validation_error", answer)
  }
}

export interface SendContext {
  graph: GraphTransport
  phoneNumberId: string
  /** When the person last wrote, from the local copy; `undefined` when nothing of theirs was ever kept. */
  lastInbound?: (chat: BotChatRef) => Promise<Date | undefined>
  now?: () => Date
}

/**
 * Text or one file, as one message: a second one refused after the first went would read as nothing sent, and sending
 * again would double the first. A free-form send more than 24 hours after the person last wrote is refused here, before
 * it leaves — only a template may go then.
 */
export const sendMessage = async (
  context: SendContext,
  chat: BotChatRef,
  text: string,
  options: BotSendOptions,
): Promise<Message> => {
  refuseUnsendable(options)
  const [upload, another] = options.attachments ?? []
  if (another)
    throw new CliError("validation_error", "WhatsApp carries one file in a message; send each file on its own")
  if (!upload && !text.trim()) throw new CliError("validation_error", "nothing to send")
  if (upload && text.trim() && kindOf(upload, mimeOf(upload.name)) === "audio")
    throw new CliError("validation_error", "WhatsApp carries no text with audio; send the text as its own message")
  const address = addressOf(chat)
  const last = await context.lastInbound?.(chat)
  const now = (context.now ?? (() => new Date()))()
  if (last && now.getTime() - last.getTime() > SERVICE_WINDOW_MS)
    throw new CliError(
      "validation_error",
      "more than 24 hours since they last wrote: WhatsApp takes only a template now — `bot templates send`",
      { reason: "whatsapp.window_closed" },
    )
  const base = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    ...address,
    ...(options.replyTo ? { context: { message_id: options.replyTo } } : {}),
  }
  const send = async (body: Record<string, unknown>) =>
    firstId(
      await context.graph.call({
        path: `/${context.phoneNumberId}/messages`,
        endpoint: "/:id/messages",
        method: "POST",
        json: JSON.stringify({ ...base, ...body }),
        reads: false,
        operation: "sendMessage",
      }),
    )
  const sent = { chat, sender: context.phoneNumberId, text, replyTo: options.replyTo }
  if (!upload)
    return sentMessage({ ...sent, id: await send({ type: "text", text: { body: text, preview_url: false } }) })
  const type = mimeOf(upload.name)
  const kind = kindOf(upload, type)
  const blob = await uploadBlob(upload.source, type)
  const media = await uploadMedia(context.graph, context.phoneNumberId, { blob, name: upload.name, type })
  const caption = text.trim() ? { caption: text } : {}
  const named = kind === "document" ? { filename: upload.name } : {}
  return sentMessage({
    ...sent,
    id: await send({ type: kind, [kind]: { id: media, ...caption, ...named } }),
    attachments: [
      {
        kind: upload.kind === "voice" ? "voice" : KEPT_AS[kind],
        name: upload.name,
        mime: type,
        size: blob.size,
        providerRef: { mediaId: media },
      },
    ],
  })
}
