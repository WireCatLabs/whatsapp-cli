import type { Attachment } from "@wirecat/cli-core"
import type * as Meta from "./generated/types.js"

/** Every type of message Meta's file documents; one more there does not compile until it is read here. */
type MessageType = Meta.IncomingMessage["type"] | Meta.SystemMessage["type"]

interface ContactCard {
  name?: { formatted_name?: string; first_name?: string; last_name?: string }
  phones?: { phone?: string; wa_id?: string }[]
  emails?: { email?: string }[]
  org?: { company?: string }
}

/** One message of a delivery, by the parts that say what it holds. */
export interface IncomingContent {
  type?: string
  text?: { body?: string }
  button?: { text?: string }
  interactive?: {
    button_reply?: { title?: string }
    list_reply?: { title?: string }
    nfm_reply?: { name?: string; body?: string; response_json?: string }
  }
  location?: { name?: string; address?: string; latitude?: number | string; longitude?: number | string }
  contacts?: ContactCard[]
  order?: {
    text?: string
    product_items?: { product_retailer_id?: string; quantity?: number; item_price?: number; currency?: string }[]
  }
  system?: { body?: string }
}

const joined = (parts: readonly (string | number | undefined)[], separator: string) =>
  parts.filter((part) => part !== undefined && part !== "").join(separator)

const captionOf = (kind: string) => (message: IncomingContent) =>
  ((message as Record<string, unknown>)[kind] as { caption?: string } | undefined)?.caption

const nameOf = ({ name }: ContactCard) =>
  name?.formatted_name || joined([name?.first_name, name?.last_name], " ") || "a contact"

const phonesOf = ({ phones }: ContactCard) => (phones ?? []).flatMap(({ phone, wa_id }) => phone || wa_id || [])

const placeOf = ({ location }: IncomingContent) => joined([location?.name, location?.address], ", ")

const isPlace = ({ location }: IncomingContent) => location?.latitude !== undefined && location.longitude !== undefined

const TEXT: Record<MessageType, (message: IncomingContent) => string | undefined> = {
  text: ({ text }) => text?.body,
  button: ({ button }) => button?.text,
  interactive: ({ interactive }) =>
    interactive?.button_reply?.title ??
    interactive?.list_reply?.title ??
    joined([interactive?.nfm_reply?.body, interactive?.nfm_reply?.response_json], "\n"),
  image: captionOf("image"),
  video: captionOf("video"),
  audio: captionOf("audio"),
  document: captionOf("document"),
  sticker: captionOf("sticker"),
  location: placeOf,
  contacts: ({ contacts }) =>
    contacts
      ?.map((card) =>
        joined(
          [nameOf(card), card.org?.company, ...phonesOf(card), ...(card.emails ?? []).map((one) => one.email)],
          ", ",
        ),
      )
      .join("\n"),
  order: ({ order }) =>
    joined(
      [
        order?.text,
        ...(order?.product_items ?? []).map((item) =>
          joined([item.quantity, "×", item.product_retailer_id, item.item_price, item.currency], " "),
        ),
      ],
      "\n",
    ),
  system: ({ system }) => system?.body,
  // decodeDelivery takes a reaction before it asks for a text.
  reaction: () => undefined,
  unsupported: () => undefined,
  unknown: () => undefined,
}

const isDocumented = (type: string): type is MessageType => Object.hasOwn(TEXT, type)

/** What the message says. With no text and no attachment, its type in brackets: an empty message would hide a loss. */
export const incomingText = (message: IncomingContent, attached: boolean): string => {
  const type = message.type ?? "unknown"
  const text = isDocumented(type) ? TEXT[type](message) : undefined
  return text || (attached ? "" : `[${type}]`)
}

/** A place and the contact cards, as the personal account keeps them. */
export const sharedParts = (message: IncomingContent): Attachment[] => [
  ...(isPlace(message)
    ? [
        {
          kind: "location",
          url: `geo:${message.location?.latitude},${message.location?.longitude}`,
          ...(placeOf(message) ? { title: placeOf(message) } : {}),
        },
      ]
    : []),
  ...(message.contacts ?? []).map((card) => {
    const [phone] = phonesOf(card)
    return {
      kind: "contact",
      name: nameOf(card),
      contact: {
        name: nameOf(card),
        ...(card.name?.first_name ? { firstName: card.name.first_name } : {}),
        ...(card.name?.last_name ? { lastName: card.name.last_name } : {}),
        ...(phone ? { phone } : {}),
      },
    }
  }),
]
