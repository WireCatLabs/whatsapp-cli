// Stands in for the Go engine in tests of the JSON-lines client. `--mode` picks the behaviour; the engine's own
// flags (--store, --holder, --link) follow and are ignored, except that --holder is echoed in a refusal.
import { writeFileSync } from "node:fs"
import { createInterface } from "node:readline"

const args = process.argv.slice(2)
const mode = args[args.indexOf("--mode") + 1]
const holder = args[args.indexOf("--holder") + 1]
const say = (value) => process.stdout.write(`${JSON.stringify(value)}\n`)
const self = "100000000000001@lid"

if (mode === "unlinked-store") {
  say({ refused: { code: "authentication_error", message: "this profile is not linked to WhatsApp" } })
  process.exit(1)
}
if (mode === "refuse") {
  say({
    refused: {
      code: "provider_unavailable",
      message: `this WhatsApp login is in use by ${holder}`,
      reason: "device.in-use",
    },
  })
  process.exit(1)
}
say({
  hello: { protocol: mode === "old" ? 1 : 48, engine: "stub", version: "0", self: mode === "unlinked" ? null : self },
})
process.stderr.write("stub engine diagnostic\n")

createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, op, ...fields } = JSON.parse(line)
  switch (op) {
    case "connect":
      say({ event: "connection", state: "connected" })
      say({ id, ok: null })
      if (mode === "dies") setImmediate(() => process.exit(3))
      break
    case "inspect":
      if (fields.link !== "https://chat.whatsapp.com/TRANSPORT")
        say({ id, error: { code: "validation_error", message: "wrong synthetic invite" } })
      else
        say({
          id,
          ok:
            mode === "malformed-discovery"
              ? { kind: "group" }
              : {
                  jid: "120363000000000001@g.us",
                  kind: "group",
                  name: "Synthetic preview",
                  description: null,
                  participants: 42,
                  member: null,
                  approval: true,
                },
        })
      break
    case "devices":
      if (mode === "discovery-dies") process.exit(3)
      say({
        id,
        ok: [
          { id: mode === "malformed-discovery" ? "phone" : 0, current: false },
          { id: 7, current: true },
        ],
      })
      break
    case "folders":
      say({
        id,
        ok: [
          {
            id: "5",
            name: "Synthetic list",
            type: 5,
            chats: mode === "malformed-discovery" ? null : ["120363000000000001@g.us"],
          },
        ],
      })
      break
    case "commentGroup":
      if (fields.jid !== "120363000000000001@g.us")
        say({ id, error: { code: "validation_error", message: "not a synthetic announcement group" } })
      else say({ id, ok: mode === "malformed-discovery" ? "true" : true })
      break
    case "ownNumber":
      say({ id, ok: { matches: fields.phone === "70000000001", ends: "0001" } })
      break
    case "saveOwnContact":
      if (
        Object.keys(fields).join() === "key,contactName" &&
        ["pn", "lid", "lid_contact"].includes(fields.key) &&
        fields.contactName === "Synthetic Own"
      )
        say({ id, ok: { readBack: fields.key === "lid_contact" ? "unchecked" : "yes" } })
      else say({ id, error: { code: "validation_error", message: "wrong synthetic own contact fields" } })
      break
    case "saveContact":
      if (fields.contactName === "crash before the answer") process.exit(3)
      if (
        fields.jid === "70000000002@s.whatsapp.net" &&
        ((fields.contactName === "Synthetic Default" &&
          fields.firstName === undefined &&
          fields.phonebook === undefined) ||
          (fields.contactName === "Synthetic Person" && fields.firstName === "Synthetic" && fields.phonebook === false))
      )
        say({ id, ok: null })
      else say({ id, error: { code: "validation_error", message: "wrong synthetic contact fields" } })
      break
    case "me":
      say({ id, ok: { jid: self, name: "Owner" } })
      break
    case "send":
      if (fields.text === "crash before the answer") process.exit(3)
      if (fields.text === "garbled") say({ event: "message", message: { id: 1 } })
      say({
        id,
        ok: {
          id: fields.sendId,
          chat: fields.chat,
          sender: self,
          senderName: "Owner",
          fromMe: true,
          timestamp: "2026-09-01T10:00:00.000Z",
          editedAt: null,
          text: fields.text,
          replyTo: null,
        },
      })
      break
    case "edit":
      say({
        id,
        ok: {
          id: fields.message,
          chat: fields.chat,
          sender: self,
          senderName: "Owner",
          fromMe: fields.fromMe,
          timestamp: "2026-09-01T10:05:00.000Z",
          editedAt: "2026-09-01T10:05:00.000Z",
          text: fields.text,
          replyTo: null,
        },
      })
      break
    case "react":
      if (fields.emoji !== null) say({ id, error: { code: "validation_error", message: "the stub only removes" } })
      else say({ id, ok: null })
      break
    case "sendMedia":
    case "sendAlbum":
    case "forward":
      if (fields.text === "crash before the answer") process.exit(3)
      say({
        id,
        ok: {
          id: fields.sendId,
          chat: fields.chat,
          sender: self,
          senderName: "Owner",
          fromMe: true,
          timestamp: "2026-09-01T10:00:00.000Z",
          editedAt: null,
          text: fields.text,
          replyTo: null,
          attachments: [
            fields.attachment ?? {
              kind: (fields.file ?? fields.files[0]).kind,
              ref: { media: "image", directPath: "/v/stub", mediaKey: "AAAA" },
            },
          ],
        },
      })
      break
    case "pin":
      if (fields.duration !== undefined && ![86400, 604800, 2592000].includes(fields.duration))
        say({ id, error: { code: "validation_error", message: "a pin lasts 24 hours, 7 days or 30 days" } })
      else say({ id, ok: null })
      break
    case "unpin":
      say({ id, ok: null })
      break
    // The Go engine asks the phone about an expired file by the message's key, so the stub refuses a download without one.
    case "download":
      if (!fields.chat || !fields.message) {
        say({ id, error: { code: "validation_error", message: "a message id is needed" } })
        break
      }
      if (fields.chat === "expired@stub") {
        say({ id, error: { code: "timeout", message: "the phone did not answer", reason: "media.phone-timeout" } })
        break
      }
      writeFileSync(fields.path, `synthetic ${fields.attachment.kind} bytes`, { mode: 0o600, flag: "wx" })
      say({ id, ok: fields.chat === "reuploaded@stub" ? { directPath: "/v/stub-reuploaded" } : null })
      break
    case "link":
      if (fields.method === "qr") say({ login: "qr", code: "2@stub", expires: "2026-11-07T12:01:00.000Z" })
      else say({ login: "pair", code: "ABCD-EFGH" })
      say({ id, ok: { jid: self, name: "Owner" } })
      break
    case "chat":
      if (fields.jid === "crash@stub") process.exit(3)
      say({ id, error: { code: "not_found", message: "WhatsApp has no such chat" } })
      break
    // One message just before the anchor, written as the Go engine writes an `older` answer; an offline phone times out.
    case "older":
      if (fields.chat === "offline@stub") {
        say({ id, error: { code: "timeout", message: "the phone did not send older messages in time" } })
        break
      }
      process.stdout.write(
        `{"id":${id},"ok":{"messages":[{"id":"3EB0OLDER${fields.count}${fields.fromMe ? "M" : "T"}","chat":"${fields.chat}",` +
          `"sender":"100000000000002@lid","senderName":null,"fromMe":false,"timestamp":"2026-08-31T23:59:59.000Z",` +
          `"editedAt":null,"text":"synthetic older text","replyTo":null}],"more":true}}\n`,
      )
      break
    case "directory":
      say({ id, ok: [] })
      break
    case "canonicalChat":
      say({ id, ok: fields.jid === "70000000009@s.whatsapp.net" ? "100000000000002@lid" : fields.jid })
      break
    case "eventSaved":
    case "historySaved":
      say({ id, ok: null })
      break
    case "storedChats":
      for (const chat of [...fields.chats, ...(fields.recipients ?? [])])
        say({ event: "rekey", from: chat, to: "100000000000002@lid" })
      say({ id, ok: null })
      break
    // The same lines engine/cmd/wa-engine's wire-shape tests expect the Go engine to write.
    case "group":
      process.stdout.write(
        `{"id":${id},"ok":{"chat":{"jid":"120363000000000001@g.us","name":"Book club","kind":"group","unread":null,` +
          `"lastMessageAt":null,"participants":1},"description":"synthetic description",` +
          `"link":"https://chat.whatsapp.com/AAAAAAAAAAAAAAAAAAAAAA","addMode":"admin_add","approval":true,` +
          `"announce":true,"locked":false,"ephemeral":0,"members":[{"jid":"100000000000001@lid","name":null,"role":"owner"}]}}\n`,
      )
      break
    case "requests":
      process.stdout.write(
        `{"id":${id},"ok":[{"jid":"100000000000002@lid","name":"Ann Lee","requestedAt":"2026-09-01T10:00:00.000Z"},` +
          `{"jid":"100000000000003@lid","name":null,"requestedAt":null}]}\n`,
      )
      break
    case "profile":
      process.stdout.write(
        `{"id":${id},"ok":{"jid":"100000000000002@lid","name":"Ann Lee","about":"synthetic about","business":false,` +
          `"verified":false,"contact":true,"photo":null}}\n`,
      )
      break
    case "privacy":
    case "setPrivacy":
      if (fields.privacy?.some((change) => change.value === "crash@stub")) process.exit(3)
      if (op === "setPrivacy" && !fields.privacy?.every((change) => change.name && change.value)) {
        say({ id, error: { code: "validation_error", message: "no privacy setting to change" } })
        break
      }
      process.stdout.write(
        `{"id":${id},"ok":{"groupadd":"contacts","last":"none","online":"match_last_seen","calladd":"known",` +
          `"profile":"contact_blacklist","status":"","readreceipts":"none"}}\n`,
      )
      break
    case "mute":
      if (fields.jid === "nokeys@stub")
        say({
          id,
          error: {
            code: "provider_unavailable",
            message: "WhatsApp has not sent the settings keys yet; keep serve running a few minutes and try again",
            reason: "settings.keys-missing",
          },
        })
      else if (fields.until === undefined) say({ id, error: { code: "validation_error", message: "no until" } })
      else say({ id, ok: null })
      break
    case "updateProfile":
      say({ id, ok: { jid: self, name: fields.pushName ?? "Owner" } })
      break
    case "deleteChat":
    case "clearChat":
    case "deleteForMe":
    case "archiveChat":
    case "unarchiveChat":
    case "markChatRead":
    case "markChatUnread":
      if (fields.chat === "crash@stub") process.exit(3)
      if (!fields.chat || !fields.message || !fields.timestamp || typeof fields.fromMe !== "boolean")
        say({ id, error: { code: "validation_error", message: "no last message" } })
      else say({ id, ok: null })
      break
    case "star":
      if (fields.chat === "crash@stub") process.exit(3)
      if (!fields.chat || !fields.message || typeof fields.starred !== "boolean")
        say({ id, error: { code: "validation_error", message: "no message or no starred" } })
      else say({ id, ok: null })
      break
    case "pinChat":
    case "unpinChat":
      if (!fields.jid) say({ id, error: { code: "validation_error", message: "no chat" } })
      else say({ id, ok: null })
      break
    case "participants":
      process.stdout.write(`{"id":${id},"ok":{"notAdded":[]}}\n`)
      break
    case "channel":
    case "followChannel":
      if (fields.link === "crash@stub") process.exit(3)
      say({
        id,
        ok: {
          chat: {
            jid: "120363000000000001@newsletter",
            name: "Synthetic news",
            kind: "newsletter",
            unread: null,
            lastMessageAt: null,
            participants: 42,
          },
          description: null,
          link: "https://whatsapp.com/channel/FAKE0000000000000000AA",
          role: op === "followChannel" ? "subscriber" : "guest",
        },
      })
      break
    case "channelMessages":
      if (fields.before !== undefined) say({ id, ok: { messages: [], more: false } })
      else
        say({
          id,
          ok: {
            messages: [
              {
                id: "3EB00000000000000C0001",
                chat: fields.jid,
                sender: fields.jid,
                senderName: "Synthetic news",
                fromMe: false,
                timestamp: "2026-09-01T00:00:00.000Z",
                editedAt: null,
                text: "synthetic post",
                replyTo: null,
                serverId: fields.count,
              },
            ],
            more: true,
          },
        })
      break
    case "unfollowChannel":
      say({ id, ok: null })
      break
    case "close":
      say({ id, ok: null })
      process.exit(0)
      break
    default:
      say({ id, error: { code: "validation_error", message: "the engine has no such request" } })
  }
})
