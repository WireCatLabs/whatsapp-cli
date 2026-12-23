import { createHmac, timingSafeEqual } from "node:crypto"
import { CliError } from "@wirecat/cli-base"
import type { BotEvent, BotWebhookAnswer, BotWebhookIntake, BotWebhookRequest, Message } from "@wirecat/cli-core"

/** The two secrets the receiver checks Meta by, kept with `bot auth set --secret <name>`. */
export interface WebhookSecrets {
  /** App settings → Basic: the key of every delivery's `X-Hub-Signature-256`. */
  appSecret: string | undefined
  /** Any string the owner chose and typed in the App Dashboard too; Meta echoes it in the handshake. */
  verifyToken: string | undefined
}

/** One person named both ways in a delivery. */
export interface KnownPerson {
  userId: string
  phone: string
  name: string | null
}

/** Which chat a person already has, so one person named two ways stays one chat. */
export interface PersonChats {
  /** Remembers each pair, and moves a chat kept as `user:<id>` to the number. */
  learn(people: readonly KnownPerson[]): Promise<void>
  /** The number's chat for a `user:<id>` whose number is known; any other chat as given. */
  chatOf(chat: string): Promise<string>
}

const equal = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

interface Contact {
  wa_id?: string
  user_id?: string
  profile?: { name?: string }
}

interface Incoming {
  id?: string
  from?: string
  from_user_id?: string
  timestamp?: string
  type?: string
  context?: { id?: string }
  text?: { body?: string }
  reaction?: { emoji?: string; message_id?: string }
  button?: { text?: string }
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }
  location?: { name?: string; address?: string; latitude?: number; longitude?: number }
  [media: string]: unknown
}

interface Status {
  id?: string
  status?: string
  timestamp?: string
  recipient_id?: string
  recipient_user_id?: string
  recipient_type?: string
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[]
}

interface Value {
  metadata?: { phone_number_id?: string }
  contacts?: Contact[]
  messages?: Incoming[]
  statuses?: Status[]
}

const MEDIA = ["image", "video", "audio", "document", "sticker"] as const
const KIND: Record<(typeof MEDIA)[number], string> = {
  image: "photo",
  video: "video",
  audio: "voice",
  document: "file",
  sticker: "sticker",
}

const iso = (seconds: string | undefined) => new Date(Number(seconds ?? "0") * 1000).toISOString()

/**
 * The chat a person is: the phone number, and `user:<id>` only when Meta leaves the number out. Every delivery
 * carries the business-scoped user id, with or without the number
 * ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids)).
 */
const chatOf = (userId: string | undefined, phone: string | undefined): string | undefined =>
  phone || (userId ? `user:${userId}` : undefined)

const contactOf = (message: Incoming, contacts: readonly Contact[] | undefined): Contact | undefined =>
  message.from || message.from_user_id
    ? contacts?.find(
        (one) =>
          (one.user_id !== undefined && one.user_id === message.from_user_id) ||
          (one.wa_id !== undefined && one.wa_id === message.from),
      )
    : contacts?.[0]

const textOf = (message: Incoming): string => {
  if (message.text?.body !== undefined) return message.text.body
  if (message.button?.text !== undefined) return message.button.text
  const reply = message.interactive?.button_reply?.title ?? message.interactive?.list_reply?.title
  if (reply !== undefined) return reply
  for (const kind of MEDIA) {
    const media = message[kind] as { caption?: string } | undefined
    if (media?.caption !== undefined) return media.caption
  }
  if (message.location) return [message.location.name, message.location.address].filter(Boolean).join(", ")
  return ""
}

const messageOf = (message: Incoming, contact: Contact | undefined, phoneNumberId: string | undefined): Message => {
  const userId = message.from_user_id ?? contact?.user_id
  const chat = chatOf(userId, message.from ?? contact?.wa_id) ?? "unknown"
  const attachments = MEDIA.flatMap((kind) => {
    const media = message[kind] as { id?: string; mime_type?: string; filename?: string } | undefined
    if (!media?.id) return []
    return [
      {
        kind: KIND[kind],
        ...(media.mime_type ? { mime: media.mime_type } : {}),
        ...(media.filename ? { name: media.filename } : {}),
        providerRef: { mediaId: media.id, ...(phoneNumberId ? { phoneNumberId } : {}) },
      },
    ]
  })
  return {
    id: message.id ?? "",
    chatId: chat,
    senderId: userId ? `user:${userId}` : chat,
    senderName: contact?.profile?.name ?? null,
    timestamp: iso(message.timestamp),
    editedAt: null,
    text: textOf(message),
    outgoing: false,
    attachments,
    replyTo: null,
    ...(message.context?.id ? { replyToId: message.context.id } : {}),
    forwardedFrom: null,
    reactions: null,
  }
}

interface Payload {
  object?: string
  entry?: { changes?: { field?: string; value?: Value }[] }[]
}

const payloadOf = (body: Uint8Array): Payload => {
  let payload: Payload
  try {
    payload = JSON.parse(Buffer.from(body).toString("utf8"))
  } catch {
    throw new CliError("invalid_response", "the delivery is not JSON")
  }
  if (payload.object !== "whatsapp_business_account") throw new CliError("invalid_response", "not a WhatsApp delivery")
  return payload
}

/** Everyone the delivery names by number and user id together. */
export const peopleOf = (body: Uint8Array): KnownPerson[] => {
  const people = new Map<string, KnownPerson>()
  const add = (userId: string | undefined, phone: string | undefined, name: string | null = null) => {
    if (userId && phone) people.set(userId, { userId, phone, name: name ?? people.get(userId)?.name ?? null })
  }
  for (const { changes } of payloadOf(body).entry ?? [])
    for (const { field, value } of changes ?? []) {
      if (field !== "messages" || !value) continue
      for (const contact of value.contacts ?? []) add(contact.user_id, contact.wa_id, contact.profile?.name)
      // A `system` message is about a number that changed: its `from` is the old one.
      for (const message of value.messages ?? []) if (message.type !== "system") add(message.from_user_id, message.from)
      for (const status of value.statuses ?? [])
        if (status.recipient_type !== "group") add(status.recipient_user_id, status.recipient_id)
    }
  return [...people.values()]
}

/** One delivery's events; `statuses[]` become receipts (delivered, read, played) and `other` notices (sent, failed). */
export const decodeDelivery = (body: Uint8Array): BotEvent[] => {
  const events: BotEvent[] = []
  for (const entry of payloadOf(body).entry ?? [])
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {}
      if (change.field !== "messages") {
        events.push({ event: "other", type: change.field ?? "unknown", chatId: null })
        continue
      }
      const phoneNumberId = value.metadata?.phone_number_id
      for (const message of value.messages ?? []) {
        if (!message.id) continue
        const contact = contactOf(message, value.contacts)
        const update = { id: message.id, kind: message.type ?? "message" }
        if (message.type === "reaction") {
          const { chatId, senderId, senderName, timestamp } = messageOf(message, contact, phoneNumberId)
          const target = message.reaction?.message_id
          if (target && senderId)
            events.push({
              event: "person_reaction",
              chatId,
              chatTitle: null,
              messageId: target,
              reaction: {
                person: { id: senderId, name: senderName, username: null },
                own: false,
                // Meta leaves the emoji out when the person takes the reaction back.
                reaction: message.reaction?.emoji || null,
                reactedAt: timestamp,
              },
              update,
            })
          else events.push({ event: "other", type: "reaction", chatId, update })
          continue
        }
        events.push({
          event: "message",
          message: { ...messageOf(message, contact, phoneNumberId), chatTitle: null },
          update,
        })
      }
      for (const status of value.statuses ?? []) {
        if (!status.id || !status.status) continue
        const chat = chatOf(status.recipient_user_id, status.recipient_id) ?? ""
        const update = { id: `${status.id}:${status.status}`, kind: `status:${status.status}` }
        // `played` is a voice note listened to, which the store counts as read.
        const delivery = status.status === "played" ? "read" : status.status
        if (delivery === "delivered" || delivery === "read")
          events.push({
            event: "delivery",
            chatId: chat,
            chatTitle: null,
            messageId: status.id,
            delivery,
            at: iso(status.timestamp),
            update,
          })
        else
          events.push({
            event: "other",
            type: `status:${status.status}`,
            chatId: chat || null,
            messageId: status.id,
            ...(status.errors?.length
              ? {
                  errors: status.errors.map(({ code, title, message, error_data }) => ({
                    code: code ?? null,
                    title: title ?? message ?? null,
                    details: error_data?.details ?? null,
                  })),
                }
              : {}),
            update,
          })
      }
    }
  return events
}

const inKnownChat = async (event: BotEvent, chats: PersonChats): Promise<BotEvent> => {
  if (event.event === "message" || event.event === "edit")
    return { ...event, message: { ...event.message, chatId: await chats.chatOf(event.message.chatId) } }
  return event.chatId ? { ...event, chatId: await chats.chatOf(event.chatId) } : event
}

/** Meta's side of `bot watch --public-url`: the subscription handshake, the signature, the payload. */
export const webhookIntake = (secrets: WebhookSecrets, chats?: PersonChats): BotWebhookIntake => ({
  webhookHandshake: (request: BotWebhookRequest): BotWebhookAnswer | undefined => {
    const query = request.url.searchParams
    if (query.get("hub.mode") !== "subscribe") return undefined
    const given = query.get("hub.verify_token") ?? ""
    if (!secrets.verifyToken || !equal(given, secrets.verifyToken))
      return { status: 403, body: "verify token does not match" }
    return { status: 200, body: query.get("hub.challenge") ?? "" }
  },
  // Over the bytes as they came: JSON parsed and written again would not match Meta's HMAC.
  webhookAuthentic: (request: BotWebhookRequest): boolean => {
    if (!secrets.appSecret) return false
    const given = request.headers.get("x-hub-signature-256") ?? ""
    const wanted = `sha256=${createHmac("sha256", secrets.appSecret).update(request.body).digest("hex")}`
    return equal(given, wanted)
  },
  webhookEvents: async (request: BotWebhookRequest) => {
    const events = decodeDelivery(request.body)
    if (!chats) return events
    const people = peopleOf(request.body)
    if (people.length > 0) await chats.learn(people)
    return Promise.all(events.map((event) => inKnownChat(event, chats)))
  },
})
