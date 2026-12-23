import * as v from "valibot"
import type { ChannelEngine } from "./channels.js"
import type { DiscoveryEngine } from "./discovery.js"
import type { GroupEngine } from "./groups.js"
import type { PrivacyEngine } from "./privacy.js"
import type { SettingsEngine } from "./settings.js"

/**
 * What the engine and the adapter say to each other, in WhatsApp's own terms. The Go engine speaks it as JSON
 * lines; `FakeEngine` speaks it in memory. Bump `PROTOCOL` on any change an older peer would misread — the
 * adapter refuses an engine whose hello names another version.
 *
 * Ids are JIDs as strings. A one-to-one chat is always in its LID form (`…@lid`) when WhatsApp has one for the
 * user, never in phone form: cli-core cannot merge two stored chats, so the engine picks the one id before it
 * emits a chat (cli-private plans/2026-10-16-whatsapp-foundation.md, decision 3). Names are what the address book or the
 * person set; a phone number is never a name.
 */
export const PROTOCOL = 48

/**
 * Every request the engine answers. A write changes something on WhatsApp or sends something: cut by a dropped
 * connection or the engine's end, it may have gone through, so it answers `outcome_unknown`, never a retryable error
 * (WC-LIFE-9). The engine's `writes` (engine/cmd/wa-engine/errors.go) must name the same writes; its tests check
 * that and that it dispatches exactly these ops.
 */
export const ENGINE_OPS = {
  send: "write",
  saveContact: "write",
  saveOwnContact: "write",
  sendMedia: "write",
  sendAlbum: "write",
  forward: "write",
  edit: "write",
  revoke: "write",
  react: "write",
  read: "write",
  createPoll: "write",
  vote: "write",
  pin: "write",
  unpin: "write",
  createGroup: "write",
  join: "write",
  leave: "write",
  updateGroup: "write",
  setGroupPhoto: "write",
  resetLink: "write",
  participants: "write",
  answerRequest: "write",
  block: "write",
  setPrivacy: "write",
  mute: "write",
  updateProfile: "write",
  deleteChat: "write",
  clearChat: "write",
  deleteForMe: "write",
  star: "write",
  archiveChat: "write",
  unarchiveChat: "write",
  pinChat: "write",
  unpinChat: "write",
  markChatRead: "write",
  markChatUnread: "write",
  followChannel: "write",
  unfollowChannel: "write",
  logout: "write",
  connect: "read",
  close: "read",
  // A cut pairing is abandoned: a retry asks WhatsApp for a new code, and nobody else sees either.
  link: "read",
  me: "read",
  ownNumber: "read",
  inspect: "read",
  devices: "read",
  folders: "read",
  commentGroup: "read",
  directory: "read",
  chat: "read",
  download: "read",
  // Asks the owner's own phone for older messages; asking twice only sends the same history again.
  older: "read",
  group: "read",
  requests: "read",
  profile: "read",
  lookup: "read",
  contacts: "read",
  privacy: "read",
  channel: "read",
  channelMessages: "read",
  // Records the store's phone-form chats in the engine's own table; nothing reaches WhatsApp.
  storedChats: "read",
  // Marks a kept history push stored, so the engine drops it and its file on WhatsApp's server.
  historySaved: "read",
  // Marks a kept live event stored, so the engine drops it.
  eventSaved: "read",
  // Reads whatsmeow's LID map for a typed phone-form chat; nothing reaches WhatsApp.
  canonicalChat: "read",
} as const

export type EngineOp = keyof typeof ENGINE_OPS

export const isWrite = (op: EngineOp): boolean => ENGINE_OPS[op] === "write"

const jid = v.pipe(v.string(), v.includes("@"))
const time = v.pipe(v.string(), v.isoTimestamp())

export const waChat = v.strictObject({
  jid,
  /**
   * `unread` and `lastMessageAt` are absent when the source does not say. Only a notice, such as a group leaving its
   * community or a chat archived, muted or read on the phone, leaves out `name` and `participants`: a pushed chat
   * keeps the stored value of whatever is absent.
   */
  name: v.optional(v.nullable(v.string())),
  kind: v.picklist(["dm", "self", "group", "newsletter", "broadcast"]),
  unread: v.optional(v.nullable(v.number())),
  lastMessageAt: v.optional(v.nullable(time)),
  participants: v.optional(v.nullable(v.number())),
  archived: v.optional(v.boolean()),
  muted: v.optional(v.boolean()),
  /** When the mute ends; only with `muted: true`, and absent for a mute for good. */
  mutedUntil: v.optional(time),
  /** The owner marked the chat unread on the phone, whatever its count. */
  markedUnread: v.optional(v.boolean()),
  /** The community a group is linked to; `null` when a live read says it is in none, absent when nothing said. */
  parent: v.optional(v.nullable(jid)),
  /** A community itself: a group that holds other groups. */
  community: v.optional(v.literal(true)),
  /**
   * `left` when WhatsApp said the owner left the group or was removed, `member` when it said the owner was added back;
   * never `null`, which clears `archived` too.
   */
  membershipState: v.optional(v.picklist(["left", "member"])),
})

export const waContact = v.strictObject({ jid, name: v.nullable(v.string()) })

/**
 * What whatsmeow needs to fetch and decrypt a file again, base64 where it is bytes. Stored as the attachment's opaque
 * `providerRef`, so a download or a forward needs only the store. A channel's files are not encrypted and have no keys.
 */
export const waMediaRef = v.strictObject({
  media: v.picklist(["image", "video", "audio", "document", "sticker"]),
  directPath: v.pipe(v.string(), v.nonEmpty()),
  mediaKey: v.optional(v.string()),
  fileSha256: v.optional(v.string()),
  fileEncSha256: v.optional(v.string()),
  /** The upload's URL: a phone does not show a photo or a video whose message lacks it. */
  url: v.optional(v.string()),
  mediaKeyTimestamp: v.optional(v.number()),
})

/**
 * A download's answer: the new path when the phone had to upload the file again, `null` when WhatsApp still kept it.
 * The key stays that of the stored ref; the checksums come too when the phone encrypted the file again.
 */
export const waDownloaded = v.nullable(
  v.strictObject({
    directPath: v.pipe(v.string(), v.nonEmpty()),
    fileSha256: v.optional(v.string()),
    fileEncSha256: v.optional(v.string()),
  }),
)

/** A place as its message carried it, kept so a forward sends it again; `geo:` in `url` rounds the coordinates. */
export const waPlaceRef = v.strictObject({
  place: v.strictObject({
    latitude: v.number(),
    longitude: v.number(),
    name: v.optional(v.string()),
    address: v.optional(v.string()),
    url: v.optional(v.string()),
  }),
})

/**
 * A contact card as its message carried it, kept so a forward sends it again. The vCard holds a phone number: it
 * stays in the opaque `providerRef`, which cli-core never prints, and never reaches a log or an error.
 */
export const waCardRef = v.strictObject({ card: v.strictObject({ name: v.string(), vcard: v.string() }) })

/**
 * cli-core's Attachment in WhatsApp's terms: `photo`, `video`, `voice`, `audio`, `document`, `sticker`, `location`
 * (`url` is a `geo:` link), `contact` (its name; the card itself only in `ref`). `ref` is a file's keys, or what a
 * place or a contact card needs to be sent again; a live location has none.
 */
export const waAttachment = v.strictObject({
  kind: v.picklist(["photo", "video", "voice", "audio", "document", "sticker", "location", "contact"]),
  url: v.optional(v.string()),
  width: v.optional(v.number()),
  height: v.optional(v.number()),
  title: v.optional(v.string()),
  name: v.optional(v.string()),
  size: v.optional(v.number()),
  mime: v.optional(v.string()),
  duration: v.optional(v.number()),
  ref: v.optional(v.union([waMediaRef, waPlaceRef, waCardRef])),
})

/**
 * A poll as its message carries it. An answer's `id` is the start of the SHA-256 of its text, which is what a vote
 * names on the wire. Votes arrive later, live as `vote` events or in a history push's `votes`; cli-core's store
 * counts them.
 */
export const waPoll = v.strictObject({
  question: v.string(),
  answers: v.array(v.strictObject({ id: v.pipe(v.string(), v.nonEmpty()), text: v.string() })),
  multiple: v.boolean(),
})

/**
 * A call, recorded as a message keyed by the call's id: once as it rings, and again when it ends in a one-to-one chat,
 * with `outcome` unless the end's reason is unknown. `duration` is in seconds, only when this connection saw both the
 * answer and the end; a call answered on the phone has none.
 */
export const waCall = v.strictObject({
  video: v.boolean(),
  group: v.optional(v.literal(true)),
  outcome: v.optional(v.picklist(["missed", "answered", "declined"])),
  duration: v.optional(v.number()),
})

const delivery = v.picklist(["delivered", "read"])

/**
 * The other person's phone got the owner's message, or they opened it (a played voice note counts). Only for a
 * one-to-one chat: a group's come one person at a time, and the engine sends none of them.
 */
export const waReceipt = v.strictObject({
  chat: jid,
  id: v.pipe(v.string(), v.nonEmpty()),
  delivery,
  at: time,
})

export const waMessage = v.strictObject({
  id: v.pipe(v.string(), v.nonEmpty()),
  chat: jid,
  sender: v.nullable(jid),
  senderName: v.nullable(v.string()),
  fromMe: v.boolean(),
  timestamp: time,
  editedAt: v.nullable(time),
  text: v.string(),
  replyTo: v.nullable(v.string()),
  thread: v.optional(v.string()),
  attachments: v.optional(v.array(waAttachment)),
  poll: v.optional(waPoll),
  /** Only ever `true`, on a pushed message the owner starred: a push may be older than a star taken off since. */
  starred: v.optional(v.literal(true)),
  /** A channel post's number on WhatsApp's servers: a channel's history is read back from it. */
  serverId: v.optional(v.number()),
  call: v.optional(waCall),
  /** The owner's own message in a one-to-one chat, as far as the phone knew it got. */
  delivery: v.optional(delivery),
})

/**
 * One person's newest choice in a poll: `selected` is the full SHA-256 of each chosen answer's text, and none takes
 * the vote back. `voter` is in LID form like a sender, and the account's own vote is under `self()`. A vote in a
 * history push carries its `poll`, since the push may not hold that poll; a live `vote` event has none. `votedAt` is
 * when the voter cast it, by WhatsApp's clock: the store keeps a voter's newest vote by it.
 */
export const waVote = v.strictObject({
  chat: jid,
  message: v.pipe(v.string(), v.nonEmpty()),
  voter: jid,
  voterName: v.nullable(v.string()),
  selected: v.array(v.string()),
  votedAt: time,
  poll: v.optional(waPoll),
})

/**
 * One person's reaction change to a message: WhatsApp sends each change on its own, never a message's totals.
 * `reaction` is the emoji, `null` when they took it back. `reactor` is in LID form like a sender, one id per person on
 * every path, and the account's own reaction is under `self()` with `own`. `reactedAt` is when the reactor sent it, by
 * WhatsApp's clock: the store keeps a person's newest reaction by it.
 */
export const waReaction = v.strictObject({
  chat: jid,
  message: v.pipe(v.string(), v.nonEmpty()),
  reactor: jid,
  reactorName: v.nullable(v.string()),
  own: v.boolean(),
  reaction: v.nullable(v.pipe(v.string(), v.nonEmpty())),
  reactedAt: time,
})

/**
 * A one-to-one chat the engine emitted before in phone form (`from`), now named by its person's LID (`to`). The store
 * moves the old chat to the new id before anything under the new id lands. The engine repeats a re-key for a while,
 * since the CLI may not have been listening; a repeat changes nothing.
 */
export const waRekey = v.strictObject({ from: jid, to: jid })

/**
 * Who joined, left, was added, removed, promoted or demoted in a group, or its new title, live or from the group's
 * service message in a history push. WhatsApp gives a live change no id, so `id` is derived from the chat, the time in
 * seconds, the action and the sorted people: both paths give one change the same id, and the store keeps it once.
 * `by` and `people` are in LID form like a sender; `by` is `null` where WhatsApp did not say who.
 */
export const waChatEvent = v.strictObject({
  chat: jid,
  id: v.pipe(v.string(), v.nonEmpty()),
  timestamp: time,
  event: v.picklist(["join", "leave", "add", "remove", "promote", "demote", "title"]),
  by: v.nullable(jid),
  byName: v.nullable(v.string()),
  people: v.array(waContact),
  title: v.optional(v.string()),
})

/**
 * One push from the phone. `kind` follows whatsmeow's sync types; the adapter treats them all alike. `votes` are the
 * votes in the pushed polls and `reactions` the reactions on the pushed messages, which the store saves with the push,
 * not as `vote` or `reaction` events. `events` are the groups'
 * service messages in the push, which come as no message. `rekeys` apply first.
 */
export const waHistory = v.strictObject({
  kind: v.picklist(["bootstrap", "recent", "full", "on_demand", "push_name", "other"]),
  chats: v.array(waChat),
  contacts: v.array(waContact),
  messages: v.array(waMessage),
  votes: v.array(waVote),
  reactions: v.optional(v.array(waReaction)),
  stars: v.optional(v.array(v.strictObject({ chat: jid, message: v.string(), starred: v.boolean() }))),
  deletions: v.optional(v.array(v.strictObject({ chat: jid, message: v.string() }))),
  rekeys: v.optional(v.array(waRekey)),
  events: v.optional(v.array(waChatEvent)),
  /** The phone's own sync progress, 0 to 100, as it sent it with this push; 100 on the last chunk of the link-time sync. */
  progress: v.optional(v.number()),
  /** The kept push this is: the CLI answers `historySaved` for it once it is stored, or not. */
  push: v.optional(v.string()),
})

/**
 * The phone's answer to `older`: the chat's messages sent before the anchor, as many as were asked or fewer. No
 * messages and `more: false` is the chat's start. The engine never answers no messages with `more: true`: a batch of
 * only messages the contract skips is asked past, since cli-core reads any empty page as the start.
 */
export const waOlder = v.strictObject({ messages: v.array(waMessage), more: v.boolean() })

/** `outdated`: WhatsApp refuses this engine's version. `stopped`: the engine process ended without being asked. */
export const connectionState = v.picklist([
  "connected",
  "disconnected",
  "logged_out",
  "replaced",
  "banned",
  "outdated",
  "stopped",
])

/** The kept live event this is: the CLI answers `eventSaved` for it once it is stored, or not. */
const kept = v.optional(v.number())

export const engineEvent = v.variant("event", [
  v.strictObject({ event: v.literal("history"), history: waHistory }),
  v.strictObject({ event: v.literal("message"), message: waMessage, kept }),
  v.strictObject({ event: v.literal("edit"), message: waMessage, kept }),
  v.strictObject({ event: v.literal("delete"), chat: jid, id: v.string(), kept }),
  v.strictObject({ event: v.literal("vote"), vote: waVote, kept }),
  v.strictObject({ event: v.literal("reaction"), reaction: waReaction, kept }),
  v.strictObject({ event: v.literal("chat_event"), change: waChatEvent, kept }),
  v.strictObject({ event: v.literal("receipt"), receipt: waReceipt, kept }),
  /** The owner starred a message or took the star off on another device. */
  v.strictObject({
    event: v.literal("star"),
    chat: jid,
    id: v.pipe(v.string(), v.nonEmpty()),
    starred: v.boolean(),
    kept,
  }),
  /** A re-key outside a history push, sent before the first message under the new id. */
  v.strictObject({ event: v.literal("rekey"), ...waRekey.entries }),
  /** `until`: when a temporary ban ends, if WhatsApp said. */
  v.strictObject({ event: v.literal("connection"), state: connectionState, until: v.optional(time) }),
])

export const engineErrorCode = v.picklist([
  "validation_error",
  "authentication_error",
  "permission_error",
  "not_found",
  "rate_limited",
  "timeout",
  "network_error",
  "provider_error",
  "provider_unavailable",
  "outcome_unknown",
])

/**
 * Why, for the refusals an agent recovers from differently than their code says: another process holds the device
 * (`device.in-use`), WhatsApp handed the login to another connection (`device.replaced`), logged the device out, refuses
 * this version (`client.outdated`), banned the account, or asked it to slow down (`account.rate-limited`, never the
 * engine's own lookup pace), or has not yet sent the keys a settings change is sealed with (`settings.keys-missing`).
 * A download WhatsApp no longer keeps the file for says how asking the phone to upload it again ended (`media.*`), or
 * that the engine stopped while it waited (`engine.stopped`). The CLI registers each one (`src/reasons.ts`).
 */
export const engineReason = v.picklist([
  "device.in-use",
  "device.replaced",
  "device.logged-out",
  "client.outdated",
  "account.banned",
  "account.rate-limited",
  "account.reachout-restricted",
  "message.rejected",
  "settings.keys-missing",
  "media.not-on-phone",
  "media.phone-cannot-decrypt",
  "media.phone-answer-unreadable",
  "media.phone-failed",
  "media.phone-timeout",
  "media.retry-failed",
  "engine.stopped",
])

export const engineError = v.strictObject({
  code: engineErrorCode,
  message: v.string(),
  reason: v.optional(engineReason),
  /** When a temporary ban ends, if WhatsApp said. */
  until: v.optional(time),
})

/** The engine's first line: its protocol and the linked account (`self()`), or `null` before a login. */
export const hello = v.strictObject({
  protocol: v.number(),
  engine: v.string(),
  version: v.string(),
  self: v.nullable(jid),
})

export const waAccount = v.strictObject({ jid, name: v.nullable(v.string()) })

export const waChatCard = v.strictObject({ chat: waChat, members: v.nullable(v.array(waContact)) })

/**
 * A code to show while linking: `qr` is the text of a QR code to draw, `pair` the eight characters to type on the
 * phone. Either one links the account for as long as it is valid, so it is shown and never stored or logged.
 * `expires` is when WhatsApp replaces a QR code (protocol 47); a pairing code has none.
 */
export const loginCode = v.strictObject({
  login: v.picklist(["qr", "pair"]),
  code: v.pipe(v.string(), v.nonEmpty()),
  expires: v.optional(time),
})

export type WaChat = v.InferOutput<typeof waChat>
export type WaContact = v.InferOutput<typeof waContact>
export type WaMessage = v.InferOutput<typeof waMessage>
export type WaPoll = v.InferOutput<typeof waPoll>
export type WaVote = v.InferOutput<typeof waVote>
export type WaReaction = v.InferOutput<typeof waReaction>
export type WaChatEvent = v.InferOutput<typeof waChatEvent>
export type WaMediaRef = v.InferOutput<typeof waMediaRef>
export type WaDownloaded = v.InferOutput<typeof waDownloaded>
export type WaPlaceRef = v.InferOutput<typeof waPlaceRef>
export type WaCardRef = v.InferOutput<typeof waCardRef>
export type WaAttachment = v.InferOutput<typeof waAttachment>
export type WaHistory = v.InferOutput<typeof waHistory>
export type WaRekey = v.InferOutput<typeof waRekey>
export type EngineEvent = v.InferOutput<typeof engineEvent>
export type ConnectionState = v.InferOutput<typeof connectionState>
export type EngineErrorCode = v.InferOutput<typeof engineErrorCode>
export type EngineReason = v.InferOutput<typeof engineReason>
/** The engine's reasons, and the client's own for an engine that ended, before a request or during a write. */
export type WaReason = EngineReason | "engine.stopped" | "engine.stopped-mid-write"
export type Hello = v.InferOutput<typeof hello>
export type WaAccount = v.InferOutput<typeof waAccount>
export type WaChatCard = v.InferOutput<typeof waChatCard>
export type LoginCode = v.InferOutput<typeof loginCode>
export type WaOlder = v.InferOutput<typeof waOlder>

export interface WaLink {
  method: "qr" | "phone"
  /** International format; the phone method only. Sent to the engine on stdin, never as an argument. */
  phone?: string
}

export interface WaSend {
  chat: string
  text: string
  /** The message id WhatsApp will carry; a resend with the same id is the same message. */
  id: string
  replyTo?: string
  /** The replied-to message as the store holds it; without it, phones show the quote as unavailable. */
  quoted?: WaQuote
}

export interface WaQuote {
  fromMe: boolean
  sender: string | null
  text: string
}

/** One file from this machine, sent with `text` as its caption. `kind` is decided as tg decides it; a sticker goes alone. */
export interface WaSendMedia extends WaSend {
  file: { kind: "photo" | "video" | "voice" | "document" | "sticker"; path: string; name: string }
}

/** Photos and videos sent as one album, `text` as the first one's caption. */
export interface WaSendAlbum extends WaSend {
  files: WaSendMedia["file"][]
}

/** A poll to send; `multiple` lets a voter pick any number of answers, else one. */
export interface WaNewPoll {
  chat: string
  id: string
  question: string
  answers: string[]
  multiple: boolean
}

/**
 * A stored message sent again, marked forwarded: its text and its one file by the keys the store holds, or its place
 * or contact card as the store kept it.
 */
export interface WaForward {
  chat: string
  id: string
  text: string
  attachment: WaAttachment | null
}

/**
 * A message the account already has, as WhatsApp addresses one: whatsmeow keeps no messages, so whether it is the
 * account's own and who sent it come from cli-core's store. A wrong key is not refused — WhatsApp drops the reaction
 * or the deletion silently — so the adapter sends one only for a message the store holds.
 */
export interface WaKey {
  chat: string
  id: string
  fromMe: boolean
  /** Who sent it; in a group, required for someone else's message. */
  sender: string | null
}

/** A message key as the engine reads it from a request. */
export const keyFields = ({ chat, id, fromMe, sender }: WaKey) => ({
  chat,
  message: id,
  fromMe,
  ...(sender === null ? {} : { sender }),
})

/** The most messages one `older` request asks the phone for, as WhatsApp's own clients ask. */
export const OLDER_MAX = 50

/** A stored message the phone counts back from: WhatsApp needs its id, whether it is the account's own, and its time. */
export interface WaAnchor extends WaKey {
  timestamp: string
}

/**
 * A refusal from the engine, already in the closed list of codes. Its message is fixed wording: it never repeats a
 * chat name, a JID or anything typed, since errors reach logs and run records.
 */
export class EngineError extends Error {
  constructor(
    readonly code: EngineErrorCode,
    message: string,
    readonly reason?: WaReason,
    /** When a temporary ban ends, if WhatsApp said. */
    readonly until?: string,
  ) {
    super(message)
  }
}

/**
 * The engine as the adapter sees it. `GoEngine` runs whatsmeow in a child process; `FakeEngine` serves tests.
 * An event nobody listens for yet is kept and handed to the first listener of its kind, so a history push that
 * comes right after connecting is not lost to a `feed` that started a moment after `watch`.
 */
export interface WhatsAppEngine extends GroupEngine, PrivacyEngine, SettingsEngine, ChannelEngine, DiscoveryEngine {
  /**
   * The linked account, from the engine's own store: no request. `null` before a login. Always the user JID in LID
   * form with no device part (`…@lid`, not `…:12@s.whatsapp.net`): the store keys the account by it, so a change of
   * form later would split the account, and the phone form would put a phone number in a stored key.
   */
  self(): string | null
  /** Resolves once the engine is connected and receiving. */
  ready(signal: AbortSignal): Promise<void>
  me(): Promise<WaAccount>
  /** Every chat the engine knows, for resolving a name. */
  directory(): Promise<WaChat[]>
  chat(jid: string): Promise<WaChatCard>
  send(request: WaSend): Promise<WaMessage>
  /** New text for one of the account's own messages; the answer carries the new text and when it changed. */
  edit(key: WaKey, text: string): Promise<WaMessage>
  /** Deletes a message for everyone: the account's own, or another's in a group the account administers. */
  revoke(key: WaKey): Promise<void>
  /** The account's reaction on a message; `null` takes it off. */
  react(key: WaKey, emoji: string | null): Promise<void>
  /** A read receipt for someone else's message; the sender sees it. Only a command that asked for it calls this. */
  markRead(key: WaKey): Promise<void>
  /** Uploads the file, then sends it; a failed upload sent nothing. */
  sendMedia(request: WaSendMedia): Promise<WaMessage>
  /**
   * Uploads every file, then sends the album and each file tied to it. The answer is the first file's message, under
   * the send id; the others carry ids derived from it, so a repeat sends the same ones.
   */
  sendAlbum(request: WaSendAlbum): Promise<WaMessage>
  /**
   * Writes a stored file to `path`, which must not exist yet; the engine creates it readable by this user alone. A
   * file WhatsApp no longer keeps is asked of the owner's phone again, for the message `key` names, and fetched from
   * its new upload, and the answer is that upload's path; a phone that does not answer in time is a `timeout`.
   */
  download(attachment: WaAttachment, path: string, key: WaKey): Promise<WaDownloaded>
  forward(request: WaForward): Promise<WaMessage>
  createPoll(request: WaNewPoll): Promise<WaMessage>
  /** The account's vote in a poll, by the answers' texts; none takes it back. Everyone in the chat sees it. */
  vote(key: WaKey, answers: string[]): Promise<void>
  /**
   * Pins the message for everyone in the chat: WhatsApp has no pin only the account sees. `duration` is 86400,
   * 604800 or 2592000 seconds. cli-core always sends one; the engine pins for 7 days without one,
   * which keeps a wa built on cli-core before 0.339.0 working.
   */
  pin(key: WaKey, duration?: number): Promise<void>
  unpin(key: WaKey): Promise<void>
  /**
   * Asks the phone for up to `count` of the chat's messages sent before `anchor`, and waits for its answer. WhatsApp
   * keeps no history on its servers: the phone answers only while it is online, and a phone that does not answer in
   * time is a `timeout`.
   */
  older(anchor: WaAnchor, count: number): Promise<WaOlder>
  /**
   * Links this device to the account, showing each code through `onCode` until the phone confirms. Answers the
   * account at once when the device is already linked.
   */
  link(request: WaLink, onCode: (code: LoginCode) => void): Promise<WaAccount>
  logout(): Promise<void>
  /**
   * The store's one-to-one chats in phone form, once as `serve` or `watch` starts. One stored so before the engine kept
   * its table of them is known to it no other way: it goes out as a `rekey` event if its LID is known, and waits for the
   * paced lookups if not. `recipients` are recipient-list ids the store holds no chat for: one in phone form whose LID
   * the device knows goes out as a `rekey` event too, and none is looked up or recorded. Never connects.
   */
  storedChats(chats: string[], recipients?: string[]): Promise<void>
  /**
   * Whether the kept history push `push` (a `history` event's `push`) reached the local store. Stored, the engine is
   * done with it; not stored, it hands it on again in the next listening run. Never connects.
   */
  historySaved(push: string, saved: boolean): Promise<void>
  /**
   * Whether the kept live event `kept` reached the local store. Stored, the engine drops it; not stored, it hands it on
   * again, in this run and in later ones. Never connects.
   */
  eventSaved(kept: number, saved: boolean): Promise<void>
  /**
   * The chat id the store keeps a typed one-to-one chat under: its LID when whatsmeow's map knows it, else the id as
   * typed. Reads the map only, never connects, and records nothing.
   */
  canonicalChat(jid: string): Promise<string>
  /** Events of the given kinds until the returned function is called. */
  listen(kinds: readonly EngineEvent["event"][], onEvent: (event: EngineEvent) => void): () => void
  close(): Promise<void>
}
