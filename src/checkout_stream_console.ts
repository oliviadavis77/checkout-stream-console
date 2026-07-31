import OpenAI from "openai";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

export function displayDelta(text: string): string {
  return text.replace(/\n/g, "\n    ");
}

async function askCheckoutAssistant(question: string): Promise<void> {
  const apiKey = process.env.INFRAI_API_KEY;
  if (!apiKey) {
    throw new Error("Set INFRAI_API_KEY before starting the checkout console.");
  }

  const infrai = new OpenAI({
    apiKey,
    baseURL: "https://api.infrai.cc/v1",
    maxRetries: 3,
  });

  const stream = await infrai.chat.completions.create({
    model: "auto",
    stream: true,
    messages: [
      {
        role: "system",
        content: "You help a storefront developer inspect checkout UI copy. Be concise and practical.",
      },
      { role: "user", content: question },
    ],
  });

  output.write("\nAssistant\n  ");
  for await (const event of stream) {
    const delta = event.choices[0]?.delta.content;
    if (delta) output.write(displayDelta(delta));
  }
  output.write("\n");
}

async function main(): Promise<void> {
  const terminal = createInterface({ input, output });
  try {
    const question = await terminal.question("Checkout question: ");
    if (question.trim()) await askCheckoutAssistant(question);
  } finally {
    terminal.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unable to start the checkout console.";
    console.error(message);
    process.exitCode = 1;
  });
}
