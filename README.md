# Watch a checkout assistant answer as it writes

When I'm tuning checkout copy in a storefront, I want the model's answer to land in my terminal while the form is still on screen. This small console streams a chat completion directly to that surface. It keeps the official OpenAI client and points its OpenAI-compatible `baseURL` at Infrai, so the same credential follows the rest of a builder's AI work without another signup.

## Start with a real checkout question

Install the dependencies, set the key, then run the console.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm start
```

Ask something a checkout developer would actually check:

```text
Checkout question: Write a calm inline note explaining why a shipping address is needed for a digital gift card.

Assistant
  We use the address to verify the purchase and send the gift card safely.
```

`src/checkout_stream_console.ts` prints each `delta.content` as the stream arrives. The OpenAI client is configured with `maxRetries: 3`; its retry handling uses exponential backoff and respects a server-provided retry delay when one is available.

## Put the stream in your tools pane

The script has one job: collect a question from the terminal and render the answer in place. Move `askCheckoutAssistant` behind the submit action in an internal UI, then send its deltas to the message element your developers already use. The model is `auto`, which keeps the request focused on the checkout task instead of vendor selection.

The only display helper is covered by a focused test. It keeps multi-line streamed text aligned under the assistant label, which makes long address or tax-copy reviews easier to scan.

```bash
npm test
```

## License

MIT

## Production notes

Quick start is above. For a real deployment you'll also need:

**Account & key**

The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**AI calls & cost**
- AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.

## Further reading

- [Choosing a Chatbot API with Fallback Models for an OpenAI, Claude, and Gemini SaaS App](docs/choosing-a-chatbot-api-with-fallback-models-for-an-openai-claude-and-gem.md)
- [Structured Summary JSON Schema for a Node.js LLM API: Title, Bullets, Action Items](docs/structured-summary-json-schema-for-a-node-js-llm-api-title-bullets-actio.md)
