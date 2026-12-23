import { expect, it } from "vitest"
import { whatsappBotAdapter } from "./adapter.js"
import { GraphTransport } from "./graph.js"

const setting = async (kept: string | undefined, answer: () => Response) => {
  let verifyToken = kept
  let duringTheRequest: string | undefined
  const graph = new GraphTransport({
    token: "EAAtest0000made0up0token",
    version: "v23.0",
    // Meta checks the address before it answers, and the receiver reads the kept token for each request.
    fetch: async () => {
      duringTheRequest = verifyToken
      return answer()
    },
  })
  const adapter = whatsappBotAdapter(graph, { phoneNumberId: "100000000000001", wabaId: undefined }, "shop", {
    secrets: () => ({ appSecret: undefined, verifyToken }),
    keepVerifyToken: (token) => {
      verifyToken = token
    },
  })
  const code = await adapter.setWebhook?.("https://shop.example/hook", { secret: "new-token" }).then(
    () => "done",
    (error: { code: string }) => error.code,
  )
  return { code, duringTheRequest, after: verifyToken }
}

const refusal = () => Response.json({ error: { code: 100, message: "no" } }, { status: 400 })
const lost = () => {
  throw new TypeError("fetch failed")
}

it.each([
  { when: "Meta takes it", kept: "old-token", answer: () => Response.json({ success: true }), after: "new-token" },
  { when: "Meta refuses it", kept: "old-token", answer: refusal, after: "old-token" },
  { when: "no answer came", kept: "old-token", answer: lost, after: "new-token" },
  { when: "Meta refuses it and none was kept", kept: undefined, answer: refusal, after: "new-token" },
])(
  "has the new verify token ready before it asks Meta, and holds $after when $when",
  async ({ kept, answer, after }) => {
    expect(await setting(kept, answer)).toMatchObject({ duringTheRequest: "new-token", after })
  },
)
