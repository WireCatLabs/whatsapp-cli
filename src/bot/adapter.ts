import { CliError, isCliError } from "@wirecat/cli-base"
import type { BotAdapter, BotChatRef, BotWebhook } from "@wirecat/cli-core"
import type { GraphTransport } from "./graph.js"
import { sendMessage } from "./messaging.js"
import { type PersonChats, type WebhookSecrets, webhookIntake } from "./webhook.js"

export interface BotIds {
  phoneNumberId: string | undefined
  wabaId: string | undefined
}

/** The setting a command needs, or a refusal that says how to set it. */
export const required = (
  value: string | undefined,
  setting: "phone_number_id" | "waba_id",
  profile: string,
): string => {
  if (value) return value
  throw new CliError(
    "configuration_error",
    `the bot profile has no ${setting} — set it with \`wa ${profile} config set --bot ${setting} <id>\`, from the app's WhatsApp → API setup page`,
  )
}

export interface AdapterSeams {
  secrets: () => WebhookSecrets
  /** Keeps the verify token `bot webhooks set --secret-stdin` was given, so the receiver can answer Meta with it. */
  keepVerifyToken: (token: string) => void
  lastInbound?: (chat: BotChatRef) => Promise<Date | undefined>
  chats?: PersonChats
}

/** A Cloud API business number as cli-core's bot port sees it. */
export const whatsappBotAdapter = (
  graph: GraphTransport,
  ids: BotIds,
  profile: string,
  seams: AdapterSeams,
): BotAdapter => {
  const phoneNumberId = () => required(ids.phoneNumberId, "phone_number_id", profile)
  const webhookUrl = async (): Promise<string | undefined> => {
    const answer = (await graph.call({
      path: `/${phoneNumberId()}`,
      endpoint: "/:id",
      method: "GET",
      query: { fields: "webhook_configuration" },
      reads: true,
      operation: "getPhoneNumber",
    })) as { webhook_configuration?: { phone_number?: string } }
    return answer.webhook_configuration?.phone_number || undefined
  }
  const configure = (configuration: Record<string, string>) =>
    graph.call({
      path: `/${phoneNumberId()}`,
      endpoint: "/:id",
      method: "POST",
      json: JSON.stringify({ webhook_configuration: configuration }),
      reads: false,
      operation: "updatePhoneNumber",
    })
  const intake = webhookIntake(
    {
      get appSecret() {
        return seams.secrets().appSecret
      },
      get verifyToken() {
        return seams.secrets().verifyToken
      },
    },
    seams.chats,
  )
  return {
    ...intake,
    me: async () => {
      const number = (await graph.call({
        path: `/${phoneNumberId()}`,
        endpoint: "/:id",
        method: "GET",
        query: { fields: "id,display_phone_number,verified_name" },
        reads: true,
        operation: "getPhoneNumber",
      })) as { id?: string; display_phone_number?: string; verified_name?: string }
      return {
        id: number.id ?? phoneNumberId(),
        name: number.verified_name ?? null,
        username: null,
        phone: number.display_phone_number ?? null,
      }
    },
    send: async (chat, text, options) => {
      const { chats, lastInbound } = seams
      // A store that cannot be read never stops a send.
      const kept = chats ? await chats.chatOf(chat).catch(() => chat) : chat
      const sent = await sendMessage(
        { graph, phoneNumberId: phoneNumberId(), ...(lastInbound ? { lastInbound: () => lastInbound(kept) } : {}) },
        chat,
        text,
        options,
      )
      return { ...sent, chatId: kept }
    },
    // The number's own override only: the app's callback is set in the App Dashboard and holds template and account events.
    webhooks: async (): Promise<BotWebhook[]> => {
      const url = await webhookUrl()
      return url ? [{ url, types: null }] : []
    },
    setWebhook: async (url, { types, secret }) => {
      if (types?.length)
        throw new CliError(
          "validation_error",
          "WhatsApp sends every subscribed field; pick fields in the App Dashboard, not with --types",
        )
      const token = secret ?? seams.secrets().verifyToken
      if (!token)
        throw new CliError(
          "configuration_error",
          `no verify token — give one with --secret-stdin, or keep it with \`wa ${profile} bot auth set --secret verify-token\``,
        )
      const before = seams.secrets().verifyToken
      // Kept first: Meta may check the address while it handles the request, and the receiver reads the kept token.
      if (secret) seams.keepVerifyToken(secret)
      try {
        await configure({ override_callback_uri: url, verify_token: token })
      } catch (error) {
        // After an unknown outcome Meta may hold the new token, so only a refusal puts the old one back.
        if (secret && before && !(isCliError(error) && error.code === "outcome_unknown")) seams.keepVerifyToken(before)
        throw error
      }
    },
    // Meta's request names no address: refuse one that is not the address set.
    deleteWebhook: async (url) => {
      if ((await webhookUrl()) !== url)
        throw new CliError("not_found", `this number's webhook is not ${url} — \`bot webhooks list\` shows it`)
      await configure({ override_callback_uri: "" })
    },
    close: async () => {},
  }
}
