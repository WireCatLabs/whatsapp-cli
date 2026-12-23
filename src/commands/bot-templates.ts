import { existsSync, writeFileSync } from "node:fs"
import { CliError } from "@wirecat/cli-base"
import { annotate } from "@wirecat/cli-base/commands"
import { type QueryRegistry, queryFieldsOf } from "@wirecat/cli-base/query"
import {
  type BotContext,
  botContext,
  botTemplate,
  environmentOf,
  FETCH,
  guardedWrite,
  itemOf,
  listOf,
  newOperationId,
  parseApiJson,
  positiveCount,
  queryTerms,
  REMOTE_READ,
  REMOTE_WRITE,
  renderAnswer,
  typedQuery,
  withQuery,
} from "@wirecat/cli-core"
import { Command } from "commander"
import { required } from "../bot/adapter.js"
import { GraphTransport } from "../bot/graph.js"
import { addressOf, firstId, sentMessage } from "../bot/messaging.js"
import type { Environment } from "../messenger.js"
import { settingsOf, WHATSAPP_BOT } from "./bot.js"

/** The profile's Graph client, its settings and its bot context, for a command of wa's own under `bot`. */
const graphOf = (command: Command, context: BotContext) => {
  const settings = settingsOf(command)
  const stored = context.tokens.read()
  if (!stored)
    throw new CliError(
      "authentication_error",
      `no access token for profile "${context.profile}" — run \`${context.words} auth set\``,
    )
  const { botFetch } = environmentOf<Environment>(command)
  return {
    settings,
    graph: (events: Parameters<Parameters<BotContext["run"]>[0]>[0]) =>
      new GraphTransport({
        token: stored.token,
        version: settings.graphVersion,
        ...(botFetch ? { fetch: botFetch } : {}),
        events,
      }),
  }
}

const online = (command: Command) => {
  const context = botContext(command, WHATSAPP_BOT)
  if (context.settings.offline)
    throw new CliError("validation_error", `--offline reads the local copy; \`${command.name()}\` has to ask Meta`)
  return context
}

interface Template {
  name?: string
  status?: string
  language?: string
  category?: string
}

const TEMPLATES_PAGE = 100

const TEMPLATES_QUERY: QueryRegistry = {
  entity: "bot_template",
  backend: "native",
  fields: queryFieldsOf(botTemplate, { native: ["name"], examples: { name: "name:hello_world" } }).map((field) =>
    field.native
      ? { ...field, operators: field.operators.filter((operator) => operator === "term" || operator === "phrase") }
      : field,
  ),
}

/**
 * `bot templates`: the approved messages a business may send outside the 24 hours after a person last wrote. Only
 * WhatsApp has them; MAX and Telegram bots write freely.
 */
export const botTemplatesCommand = (): Command => {
  const command = new Command("templates").description(
    "approved messages: the only kind WhatsApp delivers 24 hours after a person wrote",
  )

  withQuery(
    annotate(command.command("list"), {
      effects: REMOTE_READ,
      examples: ["wa cloudtest bot templates list", "wa cloudtest bot templates list name:hello_world"],
    }),
    TEMPLATES_QUERY,
  )
    .description("the business account's templates, with status, language and category")
    .option(
      "--limit <n>",
      `how many, at most ${TEMPLATES_PAGE}; ${TEMPLATES_PAGE} if not given`,
      positiveCount("--limit"),
    )
    .option("--cursor <cursor>", "go on after the previous page: its page.next_cursor")
    .action(async function (this: Command, words: string[]) {
      const name = queryTerms(words, TEMPLATES_QUERY, "bot templates list").get("name")
      const typed = typedQuery(words)
      const { limit: asked, cursor } = this.opts<{ limit?: number; cursor?: string }>()
      const limit = Math.min(asked ?? TEMPLATES_PAGE, TEMPLATES_PAGE)
      const context = online(this)
      const { settings, graph } = graphOf(this, context)
      await context.run(async (events) => {
        const answer = (await graph(events).call({
          path: `/${required(settings.wabaId, "waba_id", context.profile)}/message_templates`,
          endpoint: "/:id/message_templates",
          method: "GET",
          query: {
            fields: "name,status,language,category",
            limit: String(limit),
            ...(name ? { name } : {}),
            ...(cursor ? { after: cursor } : {}),
          },
          reads: true,
          operation: "listTemplates",
        })) as { data?: Template[]; paging?: { next?: string; cursors?: { after?: string } } }
        const items = (answer.data ?? []).map(({ name, status, language, category }) => ({
          name: name ?? null,
          status: status ?? null,
          language: language ?? null,
          category: category ?? null,
        }))
        // The `next` address itself carries the access token, so only its cursor is ever shown.
        const after = answer.paging?.next ? answer.paging.cursors?.after : undefined
        renderAnswer(
          this,
          context,
          listOf("bot templates list", {
            items,
            limit,
            has_more: after !== undefined,
            paging: "cursor",
            ...(after === undefined ? {} : { cursor: after }),
            args: typed ? { query: typed } : {},
          }),
        )
      })
    })

  annotate(command.command("send"), {
    effects: REMOTE_WRITE,
    examples: [
      "wa cloudtest bot templates send 70000000001 hello_world",
      `wa cloudtest bot templates send 70000000001 order_ready es --payload '[{"type":"body","parameters":[{"type":"text","text":"42"}]}]'`,
    ],
  })
    .description("send an approved template; hello_world is pre-approved on the test number")
    .argument("<chat>", "a phone number in digits, or user:<id> as `bot watch` shows it")
    .argument("<name>", "the template's name, as `bot templates list` shows it")
    .argument("[language]", "the template's language code", "en_US")
    .option("--payload <json>", "the values for the template's placeholders, as Meta's components array")
    .action(async function (this: Command, chat: string, name: string, language: string) {
      const context = online(this)
      const { settings, graph } = graphOf(this, context)
      const { payload } = this.opts<{ payload?: string }>()
      const parts = payload === undefined ? undefined : parseApiJson(payload)
      if (parts !== undefined && !Array.isArray(parts))
        throw new CliError("validation_error", "--payload is a JSON array, as Meta's template components")
      const ref = context.chatRef(chat)
      const body = JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...addressOf(ref),
        type: "template",
        template: { name, language: { code: language }, ...(parts ? { components: parts } : {}) },
      })
      const sender = required(settings.phoneNumberId, "phone_number_id", context.profile)
      await context.run(async (events) => {
        const id = await guardedWrite(
          context.guard(),
          { operationId: newOperationId(), key: "bot.templates.send", kind: "message", chatId: ref },
          async () =>
            firstId(
              await graph(events).call({
                path: `/${sender}/messages`,
                endpoint: "/:id/messages",
                method: "POST",
                json: body,
                reads: false,
                operation: "sendMessage",
              }),
            ),
          (messageId) => ({ messageId }),
        )
        context.registry.rememberBot(sender)
        // Meta does not send the template's words back, so its name stands for them.
        const message = sentMessage({ id, chat: ref, sender, text: `[template] ${name}` })
        await context.copy.keep(sender, [message], "send", context.renderer.warn)
        renderAnswer(this, context, itemOf({ chat: ref, template: name, language, id }))
      })
    })

  return command
}

const taken = (path: string) =>
  new CliError("validation_error", `${path} already exists; give --output a new name, or remove the file first`)

const saveNew = (path: string, bytes: Uint8Array) => {
  try {
    writeFileSync(path, bytes, { mode: 0o600, flag: "wx" })
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "unknown"
    throw code === "EEXIST" ? taken(path) : new CliError("validation_error", `${path} cannot be written: ${code}`)
  }
}

/** The id Meta gave the file of a kept message; `providerRef` never leaves the process, so no command prints it. */
const mediaIdOf = async (context: BotContext, botId: string, messageId: string): Promise<string> => {
  const message = await context.copy.read((store) => store.messages.message(context.copy.accountOf(botId), messageId))
  if (!message) throw new CliError("not_found", `message ${messageId} is not in this bot's local copy`)
  const id = message.attachments.map((one) => one.providerRef?.mediaId).find((one) => typeof one === "string")
  if (id === undefined) throw new CliError("not_found", `message ${messageId} has no file`)
  return id
}

/** `bot media`: a file a person sent, by its message. */
export const botMediaCommand = (): Command => {
  const command = new Command("media").description("files people sent to the number")

  annotate(command.command("download"), {
    effects: FETCH,
    examples: ["wa cloudtest bot media download wamid.HBgLNzAwMDAwMDAwMDE --output photo.jpg"],
  })
    .description("save a file someone sent, by the id of its message")
    .argument("<id>", "the message's id, as `bot watch --jsonl` prints it, or Meta's media id in digits")
    .requiredOption("--output <file>", "where to write the file")
    .action(async function (this: Command, id: string) {
      const context = online(this)
      const { settings, graph } = graphOf(this, context)
      const { output } = this.opts<{ output: string }>()
      if (existsSync(output)) throw taken(output)
      await context.run(async (events) => {
        const mediaId = /^\d+$/.test(id)
          ? id
          : await mediaIdOf(context, required(settings.phoneNumberId, "phone_number_id", context.profile), id)
        const client = graph(events)
        const media = (await client.call({
          path: `/${mediaId}`,
          endpoint: "/:id",
          method: "GET",
          reads: true,
          operation: "getMedia",
        })) as { url?: string; mime_type?: string; file_size?: number }
        if (!media.url) throw new CliError("invalid_response", "Meta named no address for the file")
        const file = await client.download(media.url, "downloadMedia")
        saveNew(output, file.bytes)
        renderAnswer(
          this,
          context,
          itemOf({ id: mediaId, path: output, bytes: file.bytes.length, mime: media.mime_type ?? file.type }),
        )
      })
    })

  return command
}
