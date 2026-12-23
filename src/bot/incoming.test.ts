import { describe, expect, it } from "vitest"
import { decodeDelivery } from "./webhook.js"

const received = (content: Record<string, unknown>) => {
  const message = { from: "70000000001", id: "wamid.A", timestamp: "1761200000", ...content }
  const [event] = decodeDelivery(
    Buffer.from(
      JSON.stringify({
        object: "whatsapp_business_account",
        entry: [{ changes: [{ field: "messages", value: { messages: [message] } }] }],
      }),
    ),
  )
  if (event?.event !== "message") throw new Error("not a message")
  return event.message
}

describe("a message Meta delivers", () => {
  it.each([
    {
      kind: "a place without a name",
      content: { type: "location", location: { latitude: 39.47, longitude: -0.38 } },
      text: "",
      attachments: [{ kind: "location", url: "geo:39.47,-0.38" }],
    },
    {
      kind: "a contact card",
      content: {
        type: "contacts",
        contacts: [
          {
            name: { formatted_name: "Ann Lee", first_name: "Ann", last_name: "Lee" },
            phones: [{ phone: "+7 000 000-00-02" }, { phone: "+7 000 000-00-03" }],
          },
        ],
      },
      text: "Ann Lee, +7 000 000-00-02, +7 000 000-00-03",
      attachments: [
        {
          kind: "contact",
          name: "Ann Lee",
          contact: { name: "Ann Lee", firstName: "Ann", lastName: "Lee", phone: "+7 000 000-00-02" },
        },
      ],
    },
    {
      kind: "an order",
      content: {
        type: "order",
        order: {
          catalog_id: "1",
          text: "by Friday",
          product_items: [{ product_retailer_id: "mug-1", quantity: 2, item_price: 9.5, currency: "EUR" }],
        },
      },
      text: "by Friday\n2 × mug-1 9.5 EUR",
      attachments: [],
    },
    {
      kind: "a form's answer",
      content: {
        type: "interactive",
        interactive: {
          type: "nfm_reply",
          nfm_reply: { name: "flow", body: "Sent", response_json: '{"day":"Friday"}' },
        },
      },
      text: 'Sent\n{"day":"Friday"}',
      attachments: [],
    },
    {
      kind: "a changed number",
      content: { type: "system", system: { type: "user_changed_number", body: "Ann changed their number" } },
      text: "Ann changed their number",
      attachments: [],
    },
    { kind: "one Meta cannot pass on", content: { type: "unsupported" }, text: "[unsupported]", attachments: [] },
    { kind: "a type newer than wa", content: { type: "hologram", hologram: {} }, text: "[hologram]", attachments: [] },
  ])("is kept with what it holds: $kind", ({ content, text, attachments }) => {
    expect(received(content)).toMatchObject({ text, attachments })
  })

  it("is a voice note only when Meta says so; other audio is a file", () => {
    const kindOf = (audio: object) => received({ type: "audio", audio: { id: "3", ...audio } }).attachments[0]?.kind
    expect([kindOf({ voice: true }), kindOf({ voice: false }), kindOf({})]).toEqual(["voice", "audio", "audio"])
  })
})
